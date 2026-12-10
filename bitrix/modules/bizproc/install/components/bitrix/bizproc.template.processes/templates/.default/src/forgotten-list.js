import { Dom, Event, Loc, Reflection, Tag, Text, Type } from 'main.core';

// The classes of these extensions are read off their globals when the list opens, not bound by a named
// import: a named import hands the bundle an external that is read as soon as the script runs, and a page
// that has not loaded the extension (the unit harness of the template does not) would fail on it at once.
// The bare imports keep the extensions among the dependencies of the template.
import 'main.popup';
import 'ui.buttons';
import 'ui.system.alert';
import 'ui.system.skeleton';
import 'ui.system.checkbox';
import 'ui.notification';

// the names of the confirmations are taken for the native dialogs by the linter, so they come aliased
import {
	confirmDelegate as askToDelegate,
	confirmStop as askToStop,
	pickEmployee,
	showLimit,
} from './forgotten-bulk-dialogs';
import {
	ForgottenBulkService,
	type BulkError,
	type BulkOperation,
	type BulkOutcome,
} from './forgotten-bulk-service';
import { ForgottenSelection } from './forgotten-selection';

const ACTION_NAME = 'getTemplateForgottenWorkflows';
const GRID_UPDATED_EVENT = 'Grid::updated';

const BLOCK = 'bizproc-template-processes-forgotten-list';

/** The cell of the column of the forgotten processes, drawn by the template. */
const FORGOTTEN_CELL_TEST_ID = 'bizproc-template-processes-forgotten';

/** The errors that come with no text of the server: the outcome of the action is unknown. */
const UNKNOWN_OUTCOME_CODES = new Set(['NETWORK', 'TIMEOUT']);

/** What a name becomes when nobody started the process or the name is unknown. */
const NO_NAME = '—';

/** The executors named in a row; the rest are told by their number. */
const SHOWN_EXECUTORS = 3;

const POPUP_WIDTH = 400;
const POPUP_MAX_HEIGHT = 440;

/** The rows the skeleton of the first page draws while it is loading. */
const SKELETON_ROWS = 3;

type Person = {
	id: number,
	name: string,
};

type ForgottenRow = {
	workflowId: string,
	startedBy: Person | null,
	executors: Person[],
	waitingTime: string,
	canManage: boolean,
	task?: ?Task,
};

/** The current task of a process and the user whose card of it opens. */
type Task = {
	id: number,
	userId: number,
};

/** Whether the user may run the bulk actions over the list and how many processes one action takes. */
type Bulk = {
	allowed: boolean,
	limit: number,
};

type ForgottenPage = {
	items: ForgottenRow[],
	hasNextPage: boolean,
	bulk: ?Bulk,
};

type ForgottenListOptions = {
	componentName: string,
	gridId: string,
	openWorkflow: (workflowId: string) => void,
	openTask?: (taskId: number, userId: number) => void,
	onBulkDone?: (templateId: number) => void,
	bulkService?: ForgottenBulkService,
};

type Layout = {
	root: HTMLElement,
	title: HTMLElement,
	panel: HTMLElement,
	rows: HTMLElement,
	status: HTMLElement,
	footer: HTMLElement,
};

type Panel = {
	root: HTMLElement,
	selectAll: Object,
	counter: HTMLElement,
	stop: Object,
	delegate: Object,
	status: HTMLElement,
};

type ReloadOptions = {
	keepChecked?: string[],
};

let instanceCount = 0;

/**
 * The list of the forgotten processes of one template, page by page, in a popup bound to the number of
 * the cell. One list is open at a time: opening another one closes the previous.
 */
export class ForgottenList
{
	#componentName: string;
	#gridId: string;
	#openWorkflow: (workflowId: string) => void;
	#openTask: ?(taskId: number, userId: number) => void;
	#onBulkDone: (templateId: number) => void;
	#bulkService: ForgottenBulkService;
	#titleId: string;
	#selectAllLabelId: string;

	#popup = null;
	#anchor: ?HTMLElement = null;
	#templateId: number = 0;
	#layout: ?Layout = null;
	#shownWorkflowIds: Set<string> = new Set();
	#requestNumber: number = 0;
	#loading: boolean = false;

	#selection: ForgottenSelection = new ForgottenSelection();
	#bulk: ?Bulk = null;
	#panel: ?Panel = null;
	#rowChecks: Map<string, Object> = new Map();
	#keepChecked: string[] = [];
	// a dialog of a bulk action is open or the action is running: the controls of the panel are locked
	#busy: boolean = false;

	constructor(options: ForgottenListOptions)
	{
		this.#componentName = options.componentName;
		this.#gridId = options.gridId;
		this.#openWorkflow = Type.isFunction(options.openWorkflow) ? options.openWorkflow : () => {};
		this.#openTask = Type.isFunction(options.openTask) ? options.openTask : null;

		this.#onBulkDone = Type.isFunction(options.onBulkDone) ? options.onBulkDone : () => {};
		this.#bulkService = options.bulkService ?? new ForgottenBulkService({ componentName: this.#componentName });

		instanceCount++;
		this.#titleId = `${BLOCK}-title-${instanceCount}`;
		this.#selectAllLabelId = `${BLOCK}-select-all-${instanceCount}`;

		this.#selection.subscribe(() => this.#redrawSelection());

		// The redrawing of the grid removes the number the list is bound to, so the list goes with it.
		// Grid::updated is global: the id of the grid is checked, and both payloads of it are read.
		Event.EventEmitter.subscribe(GRID_UPDATED_EVENT, (event) => {
			const payload = event.getCompatData() ?? event.getData();
			const grid = Type.isArray(payload) ? payload[0] : payload;

			if (grid?.getId?.() === this.#gridId)
			{
				this.close();
			}
		});
	}

	open(anchor: HTMLElement, templateId: number): void
	{
		this.close();

		this.#anchor = anchor;
		this.#templateId = templateId;
		this.#layout = this.#renderLayout();
		this.#shownWorkflowIds = new Set();
		this.#resetBulk();

		const { Popup } = Reflection.getClass('BX.Main');
		const popup = new Popup({
			bindElement: anchor,
			content: this.#layout.root,
			width: POPUP_WIDTH,
			maxHeight: POPUP_MAX_HEIGHT,
			autoHide: true,
			closeByEsc: true,
			cacheable: false,
			ariaLabelledBy: this.#titleId,
			events: {
				onClose: () => this.#handleClose(popup),
			},
		});

		this.#popup = popup;
		popup.show();
		this.#layout.title.focus();

		this.#showSkeleton();
		this.#loadPage(1);
	}

	close(): void
	{
		const popup = this.#popup;

		if (!popup)
		{
			return;
		}

		popup.close();
		// a popup that was not shown closes silently, so the list does not wait for its event
		this.#handleClose(popup);
	}

	/**
	 * Reads the open list again from its first page. The rows and their checks go, the panel of the bulk
	 * actions and its status stay, and the focus is left where it is. The given processes found on the new
	 * first page come checked.
	 */
	reload(options: ReloadOptions = {}): void
	{
		const layout = this.#layout;

		if (!this.#popup || !layout)
		{
			return;
		}

		this.#keepChecked = Type.isArray(options.keepChecked) ? [...options.keepChecked] : [];
		this.#rowChecks.clear();
		this.#selection.clear();
		this.#shownWorkflowIds = new Set();

		Dom.clean(layout.rows);
		Dom.clean(layout.footer);
		this.#showSkeleton();
		this.#loadPage(1);
	}

	/**
	 * Moves the open list of the template to the new number of its cell. With no number - no forgotten
	 * processes are left - the list closes, and the focus it held goes to the cell. The list of another
	 * template and a closed list are left alone.
	 */
	rebind(templateId: number, anchor: ?HTMLElement): void
	{
		const popup = this.#popup;

		if (!popup || this.#templateId !== templateId)
		{
			return;
		}

		if (anchor)
		{
			popup.setBindElement(anchor);
			popup.adjustPosition();
			this.#anchor = anchor;

			return;
		}

		const focusWasInside = this.#isFocusInside(this.#layout?.root);

		// the number the list was bound to is gone, so the focus does not go back to it
		this.#anchor = null;
		this.close();

		const cell = document.querySelector(
			`[data-testid="${FORGOTTEN_CELL_TEST_ID}"][data-template-id="${Number(templateId)}"]`,
		);

		if (focusWasInside && cell)
		{
			Dom.attr(cell, 'tabindex', '-1');
			cell.focus();
		}
	}

	#handleClose(popup): void
	{
		if (this.#popup !== popup)
		{
			return;
		}

		const anchor = this.#anchor;
		const container = this.#layout?.root;
		const focusWasInside = this.#isFocusInside(container);

		this.#popup = null;
		this.#anchor = null;
		this.#layout = null;
		this.#loading = false;
		this.#resetBulk();
		// an answer still on its way belongs to the list that has just gone
		this.#requestNumber++;

		// The focus goes back to the number, unless it has already left for another control of the page.
		if (focusWasInside && anchor?.isConnected)
		{
			anchor.focus();
		}
	}

	#isFocusInside(container: ?HTMLElement): boolean
	{
		const active = document.activeElement;

		return !active || active === document.body || Boolean(container?.contains(active));
	}

	#loadPage(page: number): Promise<void>
	{
		this.#requestNumber++;
		const requestNumber = this.#requestNumber;
		this.#loading = true;

		return BX.ajax.runComponentAction(this.#componentName, ACTION_NAME, {
			mode: 'class',
			data: { templateId: this.#templateId, page },
		})
			.then((response) => this.#readPage(response?.data), () => null)
			.then((result: ForgottenPage | null) => {
				if (requestNumber !== this.#requestNumber || !this.#layout)
				{
					return;
				}

				this.#loading = false;

				if (result === null)
				{
					this.#showError(page);
				}
				else
				{
					this.#showPage(page, result);
				}
			})
		;
	}

	/** An answer of another shape is read as a failed page. */
	#readPage(data): ForgottenPage | null
	{
		if (!Type.isPlainObject(data) || !Type.isArray(data.items))
		{
			return null;
		}

		return {
			items: data.items.filter((item) => Type.isPlainObject(item) && Type.isStringFilled(item.workflowId)),
			hasNextPage: data.hasNextPage === true,
			bulk: Type.isPlainObject(data.bulk) ? data.bulk : null,
		};
	}

	#renderLayout(): Layout
	{
		const layout = Tag.render`
			<div class="${BLOCK}" data-testid="${BLOCK}">
				<div ref="title" class="${BLOCK}__title" id="${this.#titleId}" tabindex="-1"></div>
				<div ref="panel" class="${BLOCK}__panel-slot"></div>
				<div ref="rows" class="${BLOCK}__rows" role="list"></div>
				<div ref="status" class="${BLOCK}__status"></div>
				<div ref="footer" class="${BLOCK}__footer"></div>
			</div>
		`;

		layout.title.textContent = Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_FORGOTTEN_TITLE');

		return layout;
	}

	#showSkeleton(): void
	{
		const { Line } = Reflection.getClass('BX.UI.System');
		const skeleton = Tag.render`<div class="${BLOCK}__skeleton" aria-hidden="true"></div>`;

		for (let i = 0; i < SKELETON_ROWS; i++)
		{
			Dom.append(Line(0, 14, 4), skeleton);
			Dom.append(Line(0, 12, 4), skeleton);
		}

		Dom.clean(this.#layout.status);
		Dom.append(skeleton, this.#layout.status);
		Dom.attr(this.#layout.root, 'aria-busy', 'true');
	}

	#showPage(page: number, result: ForgottenPage): void
	{
		const layout = this.#layout;

		Dom.clean(layout.status);
		Dom.clean(layout.footer);
		Dom.attr(layout.root, 'aria-busy', null);

		if (page === 1)
		{
			this.#applyBulk(result.bulk);
		}

		// The pages are cut by an offset: a process that leaves the list between two pages shifts the next
		// page back, and a row already shown comes again. A page left with no rows is a page with no new rows.
		const newItems = result.items.filter((item) => !this.#shownWorkflowIds.has(item.workflowId));
		newItems.forEach((item) => this.#shownWorkflowIds.add(item.workflowId));

		const rows = newItems.map((item) => this.#renderRow(item));
		rows.forEach((row) => Dom.append(row.item, layout.rows));

		if (this.#panel)
		{
			this.#selection.addRows(newItems.map((item) => item.workflowId));

			if (page === 1)
			{
				this.#selection.checkLoaded(this.#keepChecked);
			}
		}

		if (page === 1)
		{
			this.#keepChecked = [];
		}

		const showMore = result.hasNextPage ? this.#renderShowMore(page + 1) : null;

		if (showMore)
		{
			Dom.append(showMore, layout.footer);
		}

		this.#moveFocusAfter(page, rows.map((row) => row.row), showMore);
	}

	/**
	 * The first page takes the focus from the title, unless it has been moved elsewhere in the meantime.
	 * A next page hands it to its first row: the button that asked for it is gone or no longer next to it.
	 * A next page with no rows leaves it on the button, and when the button is gone as well, on the last row
	 * shown - the place in the list the reader has got to - or on the title of a list with no rows.
	 */
	#moveFocusAfter(page: number, newRows: HTMLElement[], showMore: ?HTMLElement): void
	{
		if (page === 1)
		{
			if (newRows.length > 0 && document.activeElement === this.#layout.title)
			{
				newRows[0].focus();
			}

			return;
		}

		if (newRows.length > 0)
		{
			newRows[0].focus();
		}
		else if (showMore)
		{
			showMore.focus();
		}
		else
		{
			(this.#layout.rows.lastElementChild?.querySelector(`.${BLOCK}__row`) ?? this.#layout.title).focus();
		}
	}

	#renderRow(item: ForgottenRow): { item: HTMLElement, row: HTMLElement }
	{
		const { root, row, startedBy, executors, waiting } = Tag.render`
			<div class="${BLOCK}__item" role="listitem">
				<div ref="row" class="${BLOCK}__row">
					<div ref="startedBy" class="${BLOCK}__started-by"></div>
					<div ref="executors" class="${BLOCK}__executors"></div>
					<div ref="waiting" class="${BLOCK}__waiting"></div>
				</div>
			</div>
		`;

		startedBy.textContent = Loc.getMessage(
			'BIZPROC_TEMPLATE_PROCESSES_FORGOTTEN_STARTED_BY',
			{ '#NAME#': this.#nameOf(item.startedBy) },
		);
		executors.textContent = this.#describeExecutors(item.executors);
		waiting.textContent = Loc.getMessage(
			'BIZPROC_TEMPLATE_PROCESSES_FORGOTTEN_WAITING',
			{ '#DURATION#': Type.isString(item.waitingTime) ? item.waitingTime : NO_NAME },
		);

		if (item.canManage === true)
		{
			this.#makeOpenable(row, item);
		}
		else
		{
			// not a control: the focus may only be put here by the list itself
			Dom.attr(row, 'tabindex', '-1');
		}

		if (this.#panel)
		{
			// beside the button of the row, not inside it: a check does not open the card
			Dom.prepend(this.#renderRowCheck(item), root);
			Dom.addClass(root, `${BLOCK}__item--selectable`);
		}

		return { item: root, row };
	}

	#makeOpenable(row: HTMLElement, item: ForgottenRow): void
	{
		Dom.attr(row, {
			role: 'button',
			tabindex: '0',
			'data-role': 'open-workflow',
		});
		Dom.addClass(row, `${BLOCK}__row--openable`);

		const { workflowId } = item;
		const task = this.#taskOf(item);

		const open = () => {
			if (task && this.#openTask)
			{
				this.#openTask(task.id, task.userId);
			}
			else
			{
				this.#openWorkflow(workflowId);
			}

			this.close();
		};

		Event.bind(row, 'click', open);
		Event.bind(row, 'keydown', (event: KeyboardEvent) => {
			if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar')
			{
				event.preventDefault();
				open();
			}
		});
	}

	/** A task of another shape is read as no task: the row opens the card of its process. */
	#taskOf(item: ForgottenRow): ?Task
	{
		const task = item.task;

		if (!Type.isPlainObject(task) || !this.#isPositiveInteger(task.id) || !this.#isPositiveInteger(task.userId))
		{
			return null;
		}

		return { id: task.id, userId: task.userId };
	}

	#isPositiveInteger(value: any): boolean
	{
		return Number.isInteger(value) && value > 0;
	}

	#nameOf(person: ?Person): string
	{
		return Type.isStringFilled(person?.name) ? person.name : NO_NAME;
	}

	#describeExecutors(executors: ?Person[]): string
	{
		if (!Type.isArrayFilled(executors))
		{
			return Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_FORGOTTEN_NO_EXECUTOR');
		}

		const names = executors.slice(0, SHOWN_EXECUTORS).map((person) => this.#nameOf(person)).join(', ');
		const rest = executors.length - SHOWN_EXECUTORS;

		if (rest <= 0)
		{
			return names;
		}

		const more = Loc.getMessagePlural(
			'BIZPROC_TEMPLATE_PROCESSES_FORGOTTEN_MORE_EXECUTORS',
			rest,
			{ '#COUNT#': String(rest) },
		);

		return `${names} ${more}`;
	}

	#renderRowCheck(item: ForgottenRow): HTMLElement
	{
		const { Checkbox } = Reflection.getClass('BX.UI.System.Checkbox');
		const { workflowId, startedBy, waitingTime } = item;

		const checkbox = new Checkbox({
			checked: this.#selection.has(workflowId),
			disabled: this.#busy,
			attributes: {
				'data-role': 'select-row',
				'aria-label': Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_BULK_SELECT_ROW_ARIA', {
					'#NAME#': this.#nameOf(startedBy),
					'#DURATION#': Type.isString(waitingTime) ? waitingTime : NO_NAME,
				}),
			},
			onChange: ({ checked }) => this.#selection.toggle(workflowId, checked),
		});
		this.#rowChecks.set(workflowId, checkbox);

		const wrapper = Tag.render`<div class="${BLOCK}__select"></div>`;
		Dom.append(checkbox.render(), wrapper);

		return wrapper;
	}

	/**
	 * The field bulk of the first page decides on the panel: it is drawn once for the open list and stays
	 * over its reloads, and it goes, with the checks of the rows, when a reload forbids the bulk actions.
	 */
	#applyBulk(bulk: ?Bulk): void
	{
		if (bulk?.allowed === true)
		{
			const limit = Number(bulk.limit);
			this.#bulk = { allowed: true, limit: Number.isInteger(limit) && limit > 0 ? limit : 0 };

			if (!this.#panel)
			{
				this.#panel = this.#renderPanel();
				Dom.append(this.#panel.root, this.#layout.panel);
				this.#redrawSelection();
			}

			return;
		}

		this.#bulk = null;

		if (this.#panel)
		{
			const focusWasInPanel = this.#panel.root.contains(document.activeElement);

			Dom.remove(this.#panel.root);
			this.#panel = null;
			this.#rowChecks.clear();
			this.#selection.clear();

			if (focusWasInPanel)
			{
				this.#layout.title.focus();
			}
		}
	}

	#renderPanel(): Panel
	{
		const { Checkbox } = Reflection.getClass('BX.UI.System.Checkbox');

		const selectAll = new Checkbox({
			attributes: {
				'data-role': 'select-all',
				'aria-labelledby': this.#selectAllLabelId,
			},
			onChange: ({ checked }) => this.#selection.setAll(checked),
		});

		const stop = this.#createButton(
			Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_BULK_STOP'),
			'bulk-stop',
			() => this.#runBulk('stop'),
		);
		const delegate = this.#createButton(
			Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_BULK_DELEGATE'),
			'bulk-delegate',
			() => this.#runBulk('delegate'),
		);

		const { root, selectAllSlot, label, counter, actions, status } = Tag.render`
			<div class="${BLOCK}__panel" data-role="bulk-panel">
				<div class="${BLOCK}__select-all">
					<span ref="selectAllSlot"></span>
					<span ref="label" class="${BLOCK}__select-all-label" id="${this.#selectAllLabelId}"></span>
				</div>
				<div ref="counter" class="${BLOCK}__selected" aria-live="polite"></div>
				<div ref="actions" class="${BLOCK}__actions"></div>
				<div ref="status" class="${BLOCK}__bulk-status" data-role="bulk-status" role="status" tabindex="-1"></div>
			</div>
		`;

		label.textContent = Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_BULK_SELECT_ALL');
		// the visible text is not a label element of the box, so it toggles the box itself
		Event.bind(label, 'click', () => {
			if (!this.#busy)
			{
				this.#selection.setAll(this.#selection.getAllState() !== 'all');
			}
		});

		Dom.append(selectAll.render(), selectAllSlot);
		Dom.append(stop.render(), actions);
		Dom.append(delegate.render(), actions);

		return { root, selectAll, counter, stop, delegate, status };
	}

	/** The checks, the box of all the rows, the counter and the buttons follow the model of the selection. */
	#redrawSelection(): void
	{
		const panel = this.#panel;

		if (!panel)
		{
			return;
		}

		this.#rowChecks.forEach((checkbox, workflowId) => {
			checkbox.setChecked(this.#selection.has(workflowId));
			checkbox.setDisabled(this.#busy);
		});

		const allState = this.#selection.getAllState();
		panel.selectAll.setChecked(allState === 'all');
		panel.selectAll.setIndeterminate(allState === 'some');
		panel.selectAll.setDisabled(this.#busy);

		const count = this.#selection.getCount();
		panel.counter.textContent = Loc.getMessage(
			'BIZPROC_TEMPLATE_PROCESSES_BULK_SELECTED',
			{ '#COUNT#': String(count) },
		);

		// the look of the disabled state without setDisabled(): that one drops the button out of the focus order
		const { ButtonState } = Reflection.getClass('BX.UI');
		const inactive = count === 0 || this.#busy;
		[panel.stop, panel.delegate].forEach((button) => {
			button.setState(inactive ? ButtonState.DISABLED : null);
			button.setProps({ 'aria-disabled': inactive ? 'true' : null });
		});
	}

	#resetBulk(): void
	{
		this.#bulk = null;
		this.#panel = null;
		this.#rowChecks.clear();
		this.#keepChecked = [];
		this.#selection.clear();
	}

	/**
	 * The scenario of a button of the panel: the limit, the dialogs, one start and the wait for the outcome.
	 * While a dialog is open or the action is running, the list stays open and its panel is locked.
	 */
	async #runBulk(operation: BulkOperation): Promise<void>
	{
		const panel = this.#panel;
		const popup = this.#popup;
		const count = this.#selection.getCount();

		if (this.#busy || !panel || !popup || count === 0)
		{
			return;
		}

		const templateId = this.#templateId;
		const limit = this.#bulk?.limit ?? 0;
		const button = operation === 'stop' ? panel.stop : panel.delegate;

		this.#setBusy(true, popup);

		let request = null;

		try
		{
			request = await this.#askForBulk(operation, count, limit, button.getContainer());
		}
		catch
		{
			request = null;
		}

		if (request === null)
		{
			this.#setBusy(false, popup);

			return;
		}

		panel.status.textContent = Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_BULK_RUNNING');

		let outcome: ?BulkOutcome = null;
		let error: ?BulkError = null;

		try
		{
			const jobId = await this.#bulkService.start({
				templateId,
				workflowIds: this.#selection.getIds(),
				...request,
			});
			outcome = await this.#bulkService.waitResult(jobId);
		}
		catch (reason)
		{
			error = Type.isPlainObject(reason) ? reason : { code: 'NETWORK', message: '' };
		}

		this.#setBusy(false, popup);

		if (outcome)
		{
			this.#finishBulk(templateId, Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_BULK_RESULT', {
				'#PROCESSED#': String(outcome.processed),
				'#FAILED#': String(outcome.failed),
			}), false);
		}
		else
		{
			const message = UNKNOWN_OUTCOME_CODES.has(error.code) || !Type.isStringFilled(error.message)
				? Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_BULK_ERROR')
				: error.message
			;
			this.#finishBulk(templateId, message, true);
		}
	}

	/** Resolves the operation and its employee, or null when the action is not to run. */
	async #askForBulk(
		operation: BulkOperation,
		count: number,
		limit: number,
		button: HTMLElement,
	): Promise<{ operation: BulkOperation, toUserId?: number } | null>
	{
		if (count > limit)
		{
			await showLimit(limit);

			return null;
		}

		if (operation === 'stop')
		{
			return (await askToStop(count)) ? { operation } : null;
		}

		const employee = await pickEmployee(button);

		if (!employee || !(await askToDelegate(count, employee.name)))
		{
			return null;
		}

		return { operation, toUserId: employee.id };
	}

	/**
	 * The outcome or the failure is told by a notification. The list still open for the template of the
	 * action tells it in its status, which takes the focus held in the list, and is read again from the first
	 * page: after a failure the checks stay on the processes still listed there.
	 */
	#finishBulk(templateId: number, message: string, failed: boolean): void
	{
		const { Center } = Reflection.getClass('BX.UI.Notification');
		// the notification writes its content as markup
		Center.notify({ content: Text.encode(message) });

		const panel = this.#panel;

		if (this.#popup && this.#templateId === templateId && panel)
		{
			const focusWasInside = this.#isFocusInside(this.#layout.root);
			const keepChecked = failed ? this.#selection.getIds() : [];

			panel.status.textContent = message;

			if (focusWasInside)
			{
				panel.status.focus();
			}

			this.reload({ keepChecked });
		}

		this.#onBulkDone(templateId);
	}

	/** Locks the panel and keeps the given window open; the unlock gives the window back its closing. */
	#setBusy(busy: boolean, popup): void
	{
		this.#busy = busy;

		if (busy || this.#popup === popup)
		{
			popup.setAutoHide(!busy);
			popup.setClosingByEsc(!busy);
		}

		this.#redrawSelection();
	}

	#renderShowMore(nextPage: number): HTMLElement
	{
		const button = this.#createButton(
			Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_FORGOTTEN_SHOW_MORE'),
			'show-more',
			() => {
				if (this.#loading)
				{
					return;
				}

				this.#setWaiting(button);
				this.#loadPage(nextPage);
			},
		);

		return button.render();
	}

	/**
	 * A failed first page leaves nothing to show but the error; a failed next page keeps the rows shown
	 * and puts the error under them. Either way the retry asks the same page again.
	 */
	#showError(page: number): void
	{
		const layout = this.#layout;
		const { Alert, AlertDesign } = Reflection.getClass('BX.UI.System.Alert');

		const alert = new Alert({
			design: AlertDesign.tintedAlert,
			content: Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_FORGOTTEN_ERROR'),
		});

		const retry = this.#createButton(
			Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_FORGOTTEN_RETRY'),
			'retry',
			() => {
				if (this.#loading)
				{
					return;
				}

				if (page === 1)
				{
					// the skeleton takes the place of the retry, so the focus waits on the title for the rows
					this.#layout.title.focus();
					this.#showSkeleton();
				}
				else
				{
					this.#setWaiting(retry);
				}

				this.#loadPage(page);
			},
		);

		const error = Tag.render`<div class="${BLOCK}__error" role="alert"></div>`;
		Dom.append(alert.render(), error);
		Dom.append(retry.render(), error);

		// the show more that asked for a next page goes, and the focus it held passes to the retry
		const focusWasInside = this.#isFocusInside(layout.root);

		Dom.clean(layout.footer);
		Dom.clean(layout.status);
		Dom.append(error, layout.status);
		Dom.attr(layout.root, 'aria-busy', null);

		if (page > 1 && focusWasInside)
		{
			retry.getContainer().focus();
		}
	}

	/**
	 * The waiting state without setWaiting(): that one disables the button, and a disabled button drops the
	 * focus while the page is loading. A second request is held off by the loading flag of the list instead.
	 */
	#setWaiting(button): void
	{
		const { ButtonState } = Reflection.getClass('BX.UI');

		button.setState(ButtonState.WAITING);
		button.setProps({ 'aria-disabled': 'true' });
	}

	#createButton(text: string, role: string, onclick: () => void)
	{
		const { Button, AirButtonStyle, ButtonSize } = Reflection.getClass('BX.UI');

		return new Button({
			text,
			useAirDesign: true,
			style: AirButtonStyle.OUTLINE_NO_ACCENT,
			size: ButtonSize.SMALL,
			noCaps: true,
			dataset: { role },
			onclick,
		});
	}
}
