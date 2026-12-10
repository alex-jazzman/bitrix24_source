import {
	ajax,
	Type,
	Dom,
	Tag,
	Text,
	Loc,
	Event,
	Runtime,
	Page,
	addCustomEvent,
	removeCustomEvent,
} from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';
import { Alert, AlertColor } from 'ui.alerts';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { TagSelector } from 'ui.entity-selector';
import { Menu } from 'main.popup';
import { announce, enhanceGrid, makeActivatable, subscribeGridUpdated } from 'bizproc.a11y';
import { Router } from 'bizproc.router';
import {
	type PerformerResult,
	type PerformerTask,
} from 'bizproc.task.performer';
import type { WorkflowData } from './workflow-loader';
import { WorkflowLoader } from './workflow-loader';
import { WorkflowRenderer } from './workflow-renderer';
import { getWorkflowViews } from './workflow-views';
import { WorkflowRows } from './workflow-rows';
import { CounterPanel } from './counter-panel.js';
import { isActualWorkflow, rememberRowCounters, reloadRowsWithUnreadComments } from './comments-viewed';
import {
	ACTION_DECISION_PREFIX,
	ACTION_PERFORM_GROUP,
	ACTION_SET_STATUS_PREFIX,
	buildGroupOffer,
	findKeptItem,
	isSingleDecisionSelection,
	type PanelItem,
	readOfferedDecision,
	readSingleDecision,
	readStatusDecision,
} from './decision-control';
import { GROUP_SELECTION_EVENT, loadPerformer, TASK_DECISION_EVENT, TaskPassSession } from './task-pass-session';
import { SuggestionSession } from './suggestion-session';
import { notifyPass } from './notify-pass';
import { ApprovalRulesEntry } from './approval-rules-entry';
import { RefreshPlanner } from './refresh-planner';
import { RefreshHold } from './refresh-hold';
import { watchRefreshReasons } from './refresh-reasons';
import { reloadGridPage } from './grid-reload';
import { applyWorkflowPush } from './workflow-push';
import { UI } from 'ui.notification';

import './style.css';
import './air.css';

import 'ui.design-tokens';
import 'ui.design-tokens.air';

type WorkflowId = string;
type TaskId = number;

// The work of the person a reason to read the list anew waits for, as the planner of rereading names it.
const REFRESH_BLOCKER = {
	slider: 'slider',
	markedRows: 'marked-rows',
	decision: 'decision',
	pass: 'pass',
	suggestion: 'suggestion',
};

// The side panels open and close in the window that holds them - the topmost one of the page.
const SIDE_PANEL_EVENTS = [
	'SidePanel.Slider:onOpenStart',
	'SidePanel.Slider:onCloseComplete',
	'SidePanel.Slider:onDestroy',
];

// A reload that never comes back is given up on after this long: a reason waiting behind it must not
// wait forever.
const RELOAD_ANSWER_TIMEOUT_MS = 60000;

// The dialog of the offer of similar tasks belongs to `bizproc.task.performer` and is told apart from the
// other dialogs of the offer - the confirmation of leaving it - by the class of its content. Once it is
// off the screen the offer no longer stands over the list, whatever the person answers next.
const SIMILAR_OFFER_CLASS = 'bizproc-task-performer-similar-informer';
const POPUP_SHOW_EVENT = 'BX.Main.Popup:onShow';
const POPUP_CLOSE_EVENT = 'BX.Main.Popup:onClose';

// The mark of the whole list in the head of the grid. It belongs to `main.ui.grid` and is reached by its
// class: the grid gives no accessor for it, and marking through the model alone does not move its panel.
const GRID_CHECK_ALL_CLASS = 'main-grid-check-all';

// The button of the panel of the grid. `main.ui.grid` draws it and gives no accessor for it, so it is
// reached by the identifier it draws it with.
const GRID_APPLY_BUTTON_SELECTOR = '#apply_button_control';

// The mark `makeActivatable` of `bizproc.a11y` leaves on what it has already made reachable from the
// keyboard. The extension keeps the name to itself, so this is a copy of it and is read as a hint and
// never as a guard: it says that the button was made activatable by somebody else, while what keeps
// this list from binding twice is the mark of its own (`#keyboardReadyButtons`). A renaming there
// leaves this list binding once all the same.
const A11Y_FOCUSABLE_CLASS = 'bizproc-a11y-focusable';

// The test markers of the controls the grid draws for this list: the grid renders them anew on every
// redraw and knows nothing about markers, so they are put on from here.
const TEST_ID = {
	apply: 'bizproc-user-processes-apply',
	checkAll: 'bizproc-user-processes-check-all',
	rowMark: 'bizproc-user-processes-row-mark',
	suggestionEnable: 'bizproc-user-processes-suggestion-enable',
};

/** Takes the way back to the offers off the screen while the person has nothing silenced. */
const SUGGESTION_ENABLE_HIDDEN_CLASS = '--hidden';

/** The attribute a row of the grid carries the fields of its task nothing but a pass reads in. */
const ROW_TASK_ATTRIBUTE = 'data-bp-task';

/** The cells of the list the client draws itself (`$wrapJsRender` of the template). */
const RENDER_CELL_SELECTOR = '[data-role="bp-render-cell"]';

// Which rows are checked is not part of the value of the panel, so the offer of decisions follows the
// selection events of the grid.
const GRID_SELECTION_EVENTS = [
	'Grid::selectRow',
	'Grid::unselectRow',
	'Grid::selectRows',
	'Grid::unselectRows',
	'Grid::allRowsSelected',
	'Grid::allRowsUnselected',
];

/**
 * The grid a selection event is about. Every grid of the page shares these events and each of them
 * names its own grid last (`[row, this]`, `[rows, this]`, `[this]`); the confirmation of "select all"
 * names none at all, and an event naming no grid says nothing to sort it by.
 */
function readEventGrid(args: Array<mixed>): ?Object
{
	const grid = [...args].reverse().find((argument) => Type.isFunction(argument?.getRows));

	return Type.isNil(grid) ? null : grid;
}

/**
 * The fields of the task each drawn cell of the list gets, by the cell. The row carries one copy of
 * them for all its cells (`$rowTaskFields` of the template), so the attribute is read once per row and
 * not once per cell - five columns of the list go through this, and a page of a hundred rows would
 * otherwise read the same hundred attributes five times over.
 */
function readRowTaskFields(): Map<HTMLElement, Object>
{
	const fieldsByCell = new Map();

	document.querySelectorAll(`[${ROW_TASK_ATTRIBUTE}]`).forEach((rowNode) => {
		const fields = readTaskFields(rowNode);

		if (fields === null)
		{
			return;
		}

		rowNode.querySelectorAll(RENDER_CELL_SELECTOR).forEach((cell) => fieldsByCell.set(cell, fields));
	});

	return fieldsByCell;
}

/**
 * The fields of the task out of the attribute of the row. The server encodes the attribute once and
 * the browser gives its value back decoded, so the value is parsed as it stands: `Dom.attr` would
 * decode it a second time, and then a decision whose label carries an HTML entity as text (`&quot;`)
 * would stop parsing - the row would silently lose its hash, its activity and its decisions.
 */
function readTaskFields(rowNode: HTMLElement): ?Object
{
	try
	{
		const fields = JSON.parse(rowNode.getAttribute(ROW_TASK_ATTRIBUTE) ?? '');

		return Type.isPlainObject(fields) ? fields : null;
	}
	catch
	{
		return null;
	}
}

/** What the dropdown of the panel says when the person picks an item of it (`main.ui.grid`). */
const DROPDOWN_CHANGE_EVENT = 'Dropdown::change';

/** The items of a dropdown of the panel, as they are written on it. */
function readDropdownItems(dropdown: HTMLElement): Array<PanelItem>
{
	try
	{
		const items = JSON.parse(dropdown.dataset.items ?? '[]');

		return Type.isArray(items) ? items.map((item) => ({ ...item, VALUE: String(item?.VALUE) })) : [];
	}
	catch
	{
		return [];
	}
}

/**
 * Puts other items on a dropdown of the panel. The dropdown reads its items once, when it is first
 * opened, and keeps them - so a dropdown already opened is told about them as well.
 */
function writeDropdownItems(dropdown: HTMLElement, items: Array<PanelItem>): void
{
	Dom.attr(dropdown, 'data-items', JSON.stringify(items));

	// eslint-disable-next-line @bitrix24/bitrix24-rules/no-bx -- the manager of the grid has no import
	const instance = BX.Main?.dropdownManager?.getById(dropdown.id);
	if (instance?.dropdown === dropdown)
	{
		instance.items = instance.getItems();
	}
}

/**
 * The action chosen in the panel of the grid. An item the person picked writes its value as it is,
 * while an item nobody touched keeps the value the grid rendered it with - the same value as JSON,
 * quotes and all. A list opened with a ready action is never touched, so the quotes are taken off
 * here: otherwise "apply" would answer silence to the action the list came with.
 */
function readPanelAction(actionsPanel: Object, name: string): ?string
{
	const value = actionsPanel.getValues()[name];
	if (!Type.isString(value) || !value.startsWith('"'))
	{
		return Type.isString(value) ? value : null;
	}

	try
	{
		const parsed = JSON.parse(value);

		return Type.isString(parsed) ? parsed : value;
	}
	catch
	{
		return value;
	}
}

/**
 * Puts back the fields of the task the row carries once: the description of a cell comes without them.
 * A row drawn by the list itself - one added on a push - has the whole description of its task to
 * begin with and no attribute, and nothing is taken away from it here.
 */
function withRowTaskFields(workflow: ?Object, cell: HTMLElement, fieldsByCell: Map<HTMLElement, Object>): ?Object
{
	if (!Type.isPlainObject(workflow) || !Type.isPlainObject(workflow.task))
	{
		return workflow;
	}

	const fields = fieldsByCell.get(cell) ?? null;

	return Type.isPlainObject(fields)
		? { ...workflow, task: { ...workflow.task, ...fields } }
		: workflow
	;
}

/**
 * The kinds of task a set has just been performed by, each named once. A set performed in one go
 * carries one and the same key by the very condition it was put together by; a pass walked task by
 * task may well have covered several, and each of them is a kind the person has now finished with.
 */
function similarityKeysOf(tasks: Array<PerformerTask>): Array<string>
{
	return [...new Set(
		tasks
			.map((task) => task?.hash)
			.filter((hash) => Type.isStringFilled(hash)),
	)];
}

export class UserProcesses
{
	gridId: string;
	delegateToSelector: TagSelector;
	delegateToUserId: number = 0;
	actionPanel: {
		wrapperElementId: string,
		actionButtonName: string,
		userWrapperElement: ?HTMLElement,
	};

	// A row of the list is a process, and the task of the row is what a group action is done to, so
	// the row keeps the whole description of its task (DTO-02) and not just its identifier.
	#workflowTasks: Map<WorkflowId, PerformerTask> = new Map();
	// The dropdown of the panel the person picked an action in by hand: the panel follows the checked rows
	// only until then. The panel is rebuilt with the grid, and a new dropdown is picked in anew.
	#dropdownChosenByPerson: ?HTMLElement = null;
	// The items the server built each dropdown of the panel with: what the checked rows offer is built
	// from them anew every time, and never from what the previous selection left on the dropdown.
	#serverDropdownItems: WeakMap<HTMLElement, Array<PanelItem>> = new WeakMap();
	#passSession: ?TaskPassSession = null;

	// The owner of the offer to finish the tasks the queue holds beside the one just performed. It is
	// asked about every single task performed from this list, and it is the one deciding whether the
	// person is offered anything at all.
	#suggestionSession: SuggestionSession;

	// A pass asked for, while the mechanics of it are on their way: there is no session to look at yet.
	#isPassStarting: boolean = false;

	// The buttons of the panel this list has already made reachable from the keyboard. Held by the node
	// itself and not by a mark written into the markup: the panel draws its button anew with every
	// rebuild, and a mark of the markup could outlive the handler it stands for.
	#keyboardReadyButtons: WeakSet<HTMLElement> = new WeakSet();

	// The list opened for a group starts with every row of it marked. The grid reports itself on every
	// redraw, and the marks are put once: a person who unmarked a row must not get it back under them.
	#preselectAll: boolean = false;
	#isPreselected: boolean = false;
	#returnsSelection: boolean = false;
	#counterPanel: ?CounterPanel = null;

	// DTO-02 - the offer as the page was drawn: whether the portal serves it at all, and whether the
	// person has types with the offers silenced. The second one moves with every refusal, reset and
	// return, so the answers of those actions keep it up rather than a reload of the list.
	#isSuggestionFeatureEnabled: boolean = false;
	#hasDisabledSuggestionTypes: boolean = false;
	#suggestionEnableButton: ?Button = null;

	// Whether the way back held the focus when it was pressed - what says the focus has to be handed
	// over once the button leaves the screen. Kept from the press because the waiting state turns the
	// button off and the focus is gone before the server has answered.
	#wasSuggestionEntryPointFocused: boolean = false;

	#rowCounters: Map<WorkflowId, { taskCnt: number, commentCnt: number }> = new Map();

	// How long a step of a pass waits for the form of its task. How long an honest open of it takes is
	// a property of the portal and not of this code, so the list is told (`TASK_FORM_OPEN_TIMEOUT` of
	// the component); nothing named leaves the pass with a default of its own.
	#taskFormOpenTimeout: number = 0;

	// The largest group the list is opened for. The ceiling belongs to the grid of this list - it is the
	// largest page it offers - so the server names it and the client does not keep a number of its own.
	#maxGroupSize: number = 0;
	#workflowRows: WorkflowRows;

	// The way into the editor of the rules of automatic approval. Whether there is one at all is the
	// server's answer (`approvalRulesEnabled`), so a portal without the feature draws no button and the
	// extension of the editor is never asked for.
	#approvalRulesEntry: ?ApprovalRulesEntry = null;
	currentUserId: number;
	#targetUserId: number;
	#shownMobilePopup: boolean;
	#appLink: string;

	// The view the rows are drawn in: the server decides it once for the page (the Air site template),
	// and every row is drawn in it, the rows of the first draw and the rows that come by a push alike.
	#useAirDesign: boolean = false;

	loader: WorkflowLoader;

	#gridSubscription = null;

	#unsubscribeFromRefreshReasons: ?() => void = null;

	// The one way the list asks its grid for the current page anew - for a reason or for itself.
	#refreshPlanner: RefreshPlanner = new RefreshPlanner({ reload: () => this.#reloadCurrentPage() });

	constructor(options: {
		gridId: string,
		actionPanelUserWrapperId: string,
		errors: Array<{ message: string }>,
		currentUserId: number,
		targetUserId: number;
		mustSubscribeToPushes: boolean,
		shownMobilePopup: boolean,
		appLink: string,
		taskFormOpenTimeout: number,
		maxGroupSize: number,
		isSuggestionFeatureEnabled: boolean,
		hasDisabledSuggestionTypes: boolean,
		approvalRulesEnabled: boolean,
		useAirDesign: boolean,
	})
	{
		let mustSubscribeToPushes = false;

		if (Type.isPlainObject(options))
		{
			this.gridId = options.gridId;

			if (Type.isArray(options.errors))
			{
				this.showErrors(options.errors);
			}
			this.actionPanel = {
				wrapperElementId: options.actionPanelUserWrapperId,
				actionButtonName: `${this.gridId}_action_button`,
			};

			this.currentUserId = options.currentUserId;
			this.#targetUserId = options.targetUserId;
			this.#shownMobilePopup = options.shownMobilePopup;
			this.#appLink = options.appLink;
			this.#taskFormOpenTimeout = Text.toInteger(options.taskFormOpenTimeout);
			this.#maxGroupSize = Text.toInteger(options.maxGroupSize);
			this.#preselectAll = options.preselectAll === true;
			this.#returnsSelection = options.returnsSelection === true;
			this.#isSuggestionFeatureEnabled = options.isSuggestionFeatureEnabled === true;
			this.#hasDisabledSuggestionTypes = options.hasDisabledSuggestionTypes === true;
			this.#useAirDesign = options.useAirDesign === true;

			// a list opened for somebody else settles the rules of that person, not of its reader, so
			// the way into the editor belongs to the list of the person alone
			this.#approvalRulesEntry = new ApprovalRulesEntry({
				isEnabled: options.approvalRulesEnabled === true && this.#targetUserId === this.currentUserId,
			});

			mustSubscribeToPushes = options.mustSubscribeToPushes === true;
		}

		this.loader = new WorkflowLoader();
		this.#workflowRows = new WorkflowRows({
			userProcesses: this,
			currentUserId: this.currentUserId,
			useAirDesign: this.#useAirDesign,
			getViews: getWorkflowViews,
			loader: this.loader,
			grid: {
				hasRealtime: () => Boolean(this.getGrid()?.getRealtime()),
				isRowSelected: (id) => this.#isDrawnRowSelected(id),
				selectRow: (id) => this.#selectDrawnRow(id),
				removeRow: (id) => this.#hideRow(id, true),
				appendRow: (row) => this.#appendWorkflow(row),
			},
		});
		this.#suggestionSession = new SuggestionSession({
			isSuggestionFeatureEnabled: this.#isSuggestionFeatureEnabled,
			isGroupSurface: this.#returnsSelection,
			workflowTasks: this.#workflowTasks,
			passSession: () => this.#passSession,
			isPassStarting: () => this.#isPassStarting,
			startPass: (tasks, decision, passOptions) => this.#startPass(tasks, decision, passOptions),
			onDisabledTypesChanged: (hasDisabled) => this.#applyDisabledSuggestionTypes(hasDisabled),
			notify: notifyPass,
			loadMechanics: loadPerformer,
			// what the list of the set is opened with, when the person asks to look at it: the surface of
			// a group belongs to this list, and so do the bounds it is shown within
			groupAction: ACTION_PERFORM_GROUP,
			maxGroupSize: this.#maxGroupSize,
			formOpenTimeout: this.#taskFormOpenTimeout,
		});

		if (mustSubscribeToPushes)
		{
			this.#subscribeToPushes();
		}
		this.#subscribeToTaskDo();
		this.#subscribeToSelectionChanged();
		this.subscribeGridEvents();
		this.#subscribeToRefreshReasons();

		this.init();
		this.initCounterPanel(options.counters, options.filterId);
	}

	/**
	 * Opens the editor of the rules of automatic approval. The editor is an extension of its own and
	 * arrives on the first open; a list without the feature opens nothing and asks for nothing.
	 */
	openApprovalRules(): Promise<void>
	{
		return this.#approvalRulesEntry?.open() ?? Promise.resolve();
	}

	#subscribeToPushes()
	{
		BX.PULL.subscribe({
			moduleId: 'bizproc',
			command: 'workflow',
			callback: (params) => applyWorkflowPush(
				{ eventName: params.eventName, items: this.#pushedWorkflowsToApply(params.items) },
				{
					hasRow: (id) => Boolean(this.getGrid().getRows().getById(id)),
					isMarked: (id) => this.#isDrawnRowSelected(id),
					remove: (id) => this.removeWorkflow(id),
					redraw: (ids, markedIds) => this.#workflowRows
						.reload(ids, this.getRowTaskIds(ids), markedIds)
						.then(() => this.#refreshGroupCounters())
						.catch((response) => this.showErrors(response)),
					onSettled: () => this.#syncMarkedRowsBlocker(),
				},
			),
		});

		BX.PULL.subscribe({
			moduleId: 'bizproc',
			command: 'commentsViewed',
			callback: () => this.#reloadRowsWithUnreadComments(),
		});
	}

	/**
	 * The discussions of the person were read wholesale - every chat, or a folder of them. The push names
	 * no process, so the list rereads the rows of its page that still show unread comments.
	 */
	#reloadRowsWithUnreadComments(): void
	{
		const rows: ?BX.Grid.Rows = this.getGrid()?.getRows();

		reloadRowsWithUnreadComments({
			rowCounters: this.#rowCounters,
			isGroupSurface: this.#returnsSelection,
			hasRow: (id) => Boolean(rows?.getById(id)),
			load: (ids) => this.loader.loadWorkflows(ids, this.getRowTaskIds(ids)),
			isActual: (workflow) => isActualWorkflow(workflow, this.currentUserId),
			remove: (id) => this.removeWorkflow(id),
			redraw: (response) => {
				this.#workflowRows.updateWorkflows(response);
				this.#refreshGroupCounters();
			},
		}).catch((response) => this.showErrors(response));
	}

	/**
	 * Reads the current page anew after the desktop wakes up, pull comes back and the tab returns from a
	 * long absence - whatever page the list is on, so not only where it follows the pushes. The surface of
	 * a group is never read anew: it shows the group it was opened for, marked by the person.
	 */
	#subscribeToRefreshReasons(): void
	{
		if (this.#returnsSelection)
		{
			return;
		}

		const stopWatching = watchRefreshReasons(() => {
			this.#syncSliderBlocker();
			this.#syncMarkedRowsBlocker();
			this.#refreshPlanner.requestRefresh();
		});

		const rootBX = Page.getRootWindow()?.BX ?? BX;
		// the stack of the open panels is brought up to date by handlers of the same events
		const handleSidePanelEvent = () => Promise.resolve().then(() => this.#syncSliderBlocker());
		SIDE_PANEL_EVENTS.forEach((eventName) => rootBX.addCustomEvent(eventName, handleSidePanelEvent));

		const handlePageHide = (event: PageTransitionEvent): void => {
			if (!event.persisted)
			{
				this.#unsubscribeFromRefreshReasons?.();
			}
		};

		this.#unsubscribeFromRefreshReasons = () => {
			this.#unsubscribeFromRefreshReasons = null;
			stopWatching();
			// the root window outlives the list opened in a side panel, and its handlers would keep the
			// closed frame alive
			SIDE_PANEL_EVENTS.forEach((eventName) => rootBX.removeCustomEvent(eventName, handleSidePanelEvent));
			Event.unbind(window, 'pagehide', handlePageHide);
		};
		Event.bind(window, 'pagehide', handlePageHide);

		this.#syncSliderBlocker();
	}

	/**
	 * Side panels open over the list hold its rereading back. The list opened in a side panel itself is
	 * not under that panel, only under the ones opened above it.
	 */
	#syncSliderBlocker(): void
	{
		const manager = BX.SidePanel?.Instance;
		const openSliders = manager?.getOpenSliders?.() ?? [];
		const ownSlider = manager?.getSliderByWindow?.(window) ?? null;
		const ownIndex = ownSlider === null ? -1 : openSliders.indexOf(ownSlider);

		this.#setRefreshBlocker(REFRESH_BLOCKER.slider, openSliders.length - ownIndex - 1 > 0);
	}

	/** Marked rows are a choice the person is in the middle of, and a reload would take it away. */
	#syncMarkedRowsBlocker(): void
	{
		const selectedIds = this.getGrid()?.getRows()?.getSelectedIds() ?? [];

		this.#setRefreshBlocker(REFRESH_BLOCKER.markedRows, selectedIds.length > 0);
	}

	#setRefreshBlocker(name: string, isBlocking: boolean): void
	{
		if (isBlocking)
		{
			this.#refreshPlanner.block(name);
		}
		else
		{
			this.#refreshPlanner.unblock(name);
		}
	}

	/** Asks the grid for the page it shows, and is settled once the grid has answered or given up. */
	#reloadCurrentPage(): Promise<void>
	{
		const grid = this.getGrid();
		if (!grid)
		{
			return Promise.resolve();
		}

		return reloadGridPage(grid, RELOAD_ANSWER_TIMEOUT_MS);
	}

	/**
	 * The processes of a push this list answers. The surface of a group is one step of a group action:
	 * it shows the group it was opened for and nothing else, so a process outside the group is not a row
	 * it may grow - a person could mark such a row, and the pass, applying the decision to its own group,
	 * would silently leave the mark alone.
	 */
	#pushedWorkflowsToApply(workflows: Array<{ id: WorkflowId }>): Array<{ id: WorkflowId }>
	{
		if (!this.#returnsSelection)
		{
			return workflows;
		}

		const rowsCollectionWrapper: BX.Grid.Rows = this.getGrid().getRows();

		return workflows.filter((workflow) => Boolean(rowsCollectionWrapper.getById(workflow.id)));
	}

	#subscribeToTaskDo()
	{
		BX.addCustomEvent(
			'SidePanel.Slider:onMessage',
			(event) => {
				if (event.getEventId() === 'try-do-bp-task-event')
				{
					this.#hideRow(event.data.workflowId);
					this.#syncMarkedRowsBlocker();
				}
				else if (event.getEventId() === 'error-do-bp-task-event')
				{
					this.#showRow(event.data.workflowId);
					this.#syncMarkedRowsBlocker();
				}
				else if (event.getEventId() === 'success-do-bp-task-event')
				{
					UI.Notification.Center.notify({
						content: Loc.getMessage(
							'BIZPROC_USER_PROCESSES_TEMPLATE_TASK_TOUCHED',
							{ '#TASK_NAME#': Text.encode(event.data.taskName) },
						),
					});
				}
				else if (event.getEventId() === TASK_DECISION_EVENT)
				{
					// EVENT-02: the form of a task publishes a decision past a successful call, and it
					// names the task alone - the process it belongs to is the affair of this list
					this.#holdRefreshForSuggestion(
						this.#suggestionSession.onDecisionFromSlider(event.data?.taskId, event.data),
					);
				}
			},
		);
	}

	/**
	 * The panel reports its own value only, and which decisions it offers follows the checked rows -
	 * so the offer is rebuilt whenever the selection of the grid changes.
	 */
	#subscribeToSelectionChanged()
	{
		GRID_SELECTION_EVENTS.forEach(
			(eventName) => addCustomEvent(eventName, this.#handleSelectionChanged),
		);
		addCustomEvent(DROPDOWN_CHANGE_EVENT, this.#handleDropdownChanged);
	}

	#unsubscribeFromSelectionChanged()
	{
		GRID_SELECTION_EVENTS.forEach(
			(eventName) => removeCustomEvent(eventName, this.#handleSelectionChanged),
		);
		removeCustomEvent(DROPDOWN_CHANGE_EVENT, this.#handleDropdownChanged);
	}

	/**
	 * The selection of another grid of the page says nothing about the rows this list offers. An event
	 * that named no grid is still answered: the offer of decisions must not stop following the checked
	 * rows just because a payload came empty.
	 */
	#handleSelectionChanged = (...args): void => {
		const grid = readEventGrid(args);
		if (grid !== null && grid !== this.getGrid())
		{
			return;
		}

		this.#preselectAction();
		this.onActionPanelChanged();
		this.#syncMarkedRowsBlocker();
	};

	/** An action picked in the dropdown by the person stays: the checked rows no longer choose it. */
	#handleDropdownChanged = (dropdownId: string): void => {
		const dropdown = this.#getActionDropdown();
		if (dropdown !== null && document.getElementById(dropdownId) === dropdown)
		{
			this.#dropdownChosenByPerson = dropdown;
		}
	};

	subscribeGridEvents()
	{
		this.unsubscribeGridEvents();
		this.#gridSubscription = subscribeGridUpdated(
			this.gridId,
			() => announce(Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_GRID_UPDATED')),
		);
	}

	unsubscribeGridEvents()
	{
		this.#gridSubscription?.destroy();
		this.#gridSubscription = null;
	}

	destroy()
	{
		this.unsubscribeGridEvents();
		this.#unsubscribeFromSelectionChanged();
		this.#unsubscribeFromRefreshReasons?.();
	}

	#appendWorkflow({ workflow, renderer, insertAfter }): void
	{
		this.#rememberWorkflowTask(workflow);
		rememberRowCounters(this.#rowCounters, workflow);

		const gridRealtime = this.getGrid()?.getRealtime();
		if (!gridRealtime)
		{
			return;
		}

		const addRowOptions = this.getDefaultAddRowOptions(workflow, renderer);

		if (Type.isStringFilled(insertAfter))
		{
			addRowOptions.insertAfter = insertAfter;
		}
		else
		{
			addRowOptions.prepend = true;
		}

		gridRealtime.addRow(addRowOptions);

		// temporary crutches for the GRID :-)
		const row: BX.Grid.Row = this.getGrid()?.getRows().getById(workflow.workflowId);
		if (row)
		{
			if (addRowOptions.columnClasses)
			{
				for (const [columnId, columnClass] of Object.entries(addRowOptions.columnClasses))
				{
					if (columnClass)
					{
						Dom.addClass(row.getCellById(columnId), columnClass);
					}
				}
			}
			Dom.addClass(row.getNode(), 'main-ui-grid-show-new-row');
			Event.bind(row.getNode(), 'animationend', (event: AnimationEvent) => {
				if (event.animationName === 'showNewRow')
				{
					Dom.removeClass(row.getNode(), 'main-ui-grid-show-new-row');
				}
			});
		}
	}

	getDefaultAddRowOptions(workflow: WorkflowData, renderer: WorkflowRenderer): Object
	{
		const actions = [
			{
				text: Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_ROW_ACTION_DOCUMENT'),
				href: workflow.document.url || '#',
			},
		];

		if (workflow.task)
		{
			actions.push({
				text: Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_ROW_ACTION_TASK'),
				href: workflow.task.url,
			});
		}

		return {
			id: workflow.workflowId,
			animation: false,
			columns: {
				ID: workflow.workflowId,
				PROCESS: renderer.renderProcess(),
				TASK_PROGRESS: renderer.renderWorkflowFaces(),
				TASK: renderer.renderTask(),
				WORKFLOW_STATE: Text.encode(workflow.statusText),
				DOCUMENT_NAME: renderer.renderDocumentName(),
				WORKFLOW_TEMPLATE_NAME: Text.encode(workflow.templateName),
				TASK_DESCRIPTION: Dom.create('span', { html: workflow.description || '' }),
				MODIFIED: Text.encode(workflow.modified),
				WORKFLOW_STARTED: Text.encode(workflow.workflowStarted),
				WORKFLOW_STARTED_BY: Text.encode(workflow.startedBy),
				OVERDUE_DATE: Text.encode(workflow.overdueDate),
				SUMMARY: renderer.renderSummary(),
			},
			actions,
			columnClasses: {
				TASK_PROGRESS: 'bp-task-progress-cell',
				SUMMARY: 'bp-summary-cell',
				TASK: workflow.isCompleted ? 'bp-status-completed-cell' : '',
				TASK_DESCRIPTION: 'bp-description-cell',
			},
			counters: this.#getCountersOption(workflow),
			editable: Boolean(workflow.task),
		};
	}

	#getCountersOption(workflow: WorkflowData): Object
	{
		const counters = {};
		if (this.#targetUserId === this.currentUserId && (workflow.taskCnt > 0 || workflow.commentCnt > 0))
		{
			const primaryColor = workflow.taskCnt === 0 && workflow.commentCnt > 0
				? BX.Grid.Counters.Color.SUCCESS
				: BX.Grid.Counters.Color.DANGER
			;

			counters.MODIFIED = {
				type: BX.Grid.Counters.Type.LEFT,
				color: primaryColor,
				secondaryColor: BX.Grid.Counters.Color.SUCCESS,
				value: (workflow.taskCnt || 0) + (workflow.commentCnt || 0),
				isDouble: workflow.taskCnt > 0 && workflow.commentCnt > 0,
			};
		}

		return counters;
	}

	init(): void
	{
		this.actionPanel.userWrapperElement = document.getElementById(this.actionPanel.wrapperElementId);
		this.initUserSelector();
		this.renderCells();
		this.#applyGridA11y();
		this.#markGridControls();
		this.#preselectRows();

		this.#preselectAction();
		this.onActionPanelChanged();
		this.#refreshGroupCounters();
		this.#syncMarkedRowsBlocker();
	}

	/**
	 * Marks every row of a list opened for a group. The group is what the person was asked about, and the
	 * list shows that group alone - so the marks are the answer they came with, not a choice to repeat.
	 *
	 * Done once for the life of the list: the grid reports itself on every redraw, and marks restored
	 * under the hand of a person who took them off would be a list arguing with them.
	 */
	#preselectRows(): void
	{
		if (!this.#preselectAll || this.#isPreselected)
		{
			return;
		}

		const grid = this.getGrid();
		const rows = grid?.getRows();
		if (!rows)
		{
			return;
		}

		// the mark of the whole list, pressed the way a person presses it: marking the rows through the
		// model alone leaves the panel of the grid behind - it keeps saying that nothing is marked, and
		// the button of the action stays dead. The counter is the grid's own, and this is what moves it.
		const checkAll = grid.getContainer()?.querySelector(`.${GRID_CHECK_ALL_CLASS}`);
		if (checkAll)
		{
			checkAll.click();
		}
		else
		{
			rows.selectAll();
		}

		this.#isPreselected = true;
	}

	/**
	 * Names the marks of the grid for the tests. The grid draws its rows anew on every redraw, so the
	 * markers are put on again with them.
	 */
	#markGridControls(): void
	{
		const grid = this.getGrid();
		const container = grid?.getContainer();
		if (!Type.isDomNode(container))
		{
			return;
		}

		const checkAll = container.querySelector(`.${GRID_CHECK_ALL_CLASS}`);
		if (checkAll)
		{
			Dom.attr(checkAll, 'data-testid', TEST_ID.checkAll);
		}

		// the rows are asked of the grid and not searched for in its container: the blank row the grid
		// clones new ones from is drawn by the same template, and a marker reached by a selector would
		// land on it as well
		grid.getRows()?.getBodyChild().forEach((row) => {
			const mark = row.getCheckbox();
			if (mark)
			{
				Dom.attr(mark, 'data-testid', TEST_ID.rowMark);
			}
		});
	}

	#applyGridA11y(): void
	{
		const container = this.getGrid()?.getContainer();
		if (!Type.isDomNode(container))
		{
			return;
		}

		enhanceGrid(container, {
			gridId: this.gridId,
			rowActionsLabel: Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_ROW_ACTIONS_LABEL'),
			checkboxesFromTitle: true,
		});
	}

	initCounterPanel(counters, filterId): void
	{
		// the panel outlives the grid: `init` runs again on every rebuild of the grid, and a panel drawn
		// anew each time would lose the values it has just been given
		if (this.#counterPanel !== null)
		{
			return;
		}

		const panelWrapperNode = document.querySelector('[data-role="bizproc-counterpanel"]');
		if (!panelWrapperNode)
		{
			return;
		}

		this.#counterPanel = new CounterPanel({ counters, filterId, isGroupSurface: this.#returnsSelection });
		this.#counterPanel.renderTo(panelWrapperNode);

		this.#initSuggestionEntryPoint(panelWrapperNode);
	}

	/**
	 * The way back to the offers, beside the counters of the list. It lives on the surface the person
	 * already looks at - no screen of settings of its own - and it is drawn only where it means
	 * something: the offers have to be served by the portal, and the person has to have silenced some
	 * of them. A list opened for a group never draws it: that surface is narrowed on purpose to the one
	 * action it was opened with.
	 */
	#initSuggestionEntryPoint(panelWrapperNode: HTMLElement): void
	{
		if (!this.#isSuggestionFeatureEnabled || this.#returnsSelection)
		{
			return;
		}

		this.#suggestionEnableButton = new Button({
			text: Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_SUGGESTION_ENABLE'),
			useAirDesign: true,
			size: ButtonSize.EXTRA_SMALL,
			style: AirButtonStyle.PLAIN,
			className: 'bp-user-processes-suggestion-enable',
			dataset: { testid: TEST_ID.suggestionEnable },
			onclick: () => this.#enableSuggestions(),
		});

		this.#suggestionEnableButton.renderTo(panelWrapperNode);
		this.#applyDisabledSuggestionTypes(this.#hasDisabledSuggestionTypes);
	}

	/**
	 * Brings the way back to the offers in step with what the server last answered about the person.
	 *
	 * Taken off the screen by a class of the template and not by `Dom.hide`: a button carries the
	 * display of its own stylesheet (`.ui-btn { display: inline-flex }`), which outweighs the rule the
	 * browser gives the `hidden` attribute - so a button hidden that way stays on the screen. The class
	 * of the template speaks the same language and names the button as well, so it outweighs it back.
	 */
	#applyDisabledSuggestionTypes(hasDisabledSuggestionTypes: boolean): void
	{
		this.#hasDisabledSuggestionTypes = hasDisabledSuggestionTypes === true;

		const button = this.#suggestionEnableButton;
		if (button === null)
		{
			return;
		}

		if (this.#hasDisabledSuggestionTypes)
		{
			Dom.removeClass(button.getContainer(), SUGGESTION_ENABLE_HIDDEN_CLASS);

			return;
		}

		this.#passFocusOffTheSuggestionEntryPoint();
		Dom.addClass(button.getContainer(), SUGGESTION_ENABLE_HIDDEN_CLASS);
	}

	/**
	 * Leaves the person where they were when the way back goes off the screen. It goes right under the
	 * focus - the press that takes it away is the press that brings the offers back - and a control
	 * that disappears with the focus on it drops that focus on the document: somebody walking the list
	 * by keyboard loses their place in it, and a screen reader loses what it was reading. So the focus
	 * is handed over to the counters standing beside the button - the neighbour of it in the order of
	 * the walk, and the same place of the list.
	 *
	 * Whether the button held the focus is remembered from the press and not read here: the waiting
	 * state of a button turns it off, and a control turned off drops the focus at once - by the time
	 * the server has answered there is nothing left to read.
	 */
	#passFocusOffTheSuggestionEntryPoint(): void
	{
		if (!this.#wasSuggestionEntryPointFocused)
		{
			return;
		}

		this.#wasSuggestionEntryPointFocused = false;
		this.#counterPanel?.focusItem();
	}

	/**
	 * Brings every silenced type of offer back (API-04). This one the person asked for, so both ends of
	 * it are said out loud - unlike the offer itself, which is proactive and stays silent.
	 */
	#enableSuggestions(): void
	{
		// read before the waiting state turns the button off and takes the focus off it with itself
		const container = this.#suggestionEnableButton?.getContainer();
		this.#wasSuggestionEntryPointFocused = container?.contains(document.activeElement) === true;

		this.#suggestionEnableButton?.setWaiting(true);

		this.#suggestionSession
			.enableSuggestions()
			.then((isEnabled: boolean) => {
				notifyPass(
					isEnabled
						? 'BIZPROC_USER_PROCESSES_TEMPLATE_SUGGESTION_ENABLED'
						: 'BIZPROC_USER_PROCESSES_TEMPLATE_SUGGESTION_ENABLE_FAILED',
				);
			})
			.catch((error) => {
				console.error(error);
				notifyPass('BIZPROC_USER_PROCESSES_TEMPLATE_SUGGESTION_ENABLE_FAILED');
			})
			.finally(() => {
				this.#suggestionEnableButton?.setWaiting(false);

				// a call that changed nothing leaves the button where it stood, and the mark of the
				// press must not outlive it: a later hiding of the button is about something else and
				// takes the focus of the person from wherever they have gone by then
				this.#wasSuggestionEntryPointFocused = false;
			})
		;
	}

	/**
	 * Brings the panel of a list limited to a group back in step with its rows. Such a list counts what
	 * it shows, so every redraw of the grid carries the count with the rows themselves - nobody has to
	 * be asked, and the panel follows a row taken off the screen at once.
	 */
	#refreshGroupCounters(): void
	{
		if (!this.#returnsSelection)
		{
			return;
		}

		this.#counterPanel?.update(this.#countShownCounters());
	}

	/**
	 * Brings the panel of the list of the person back in step after something that moved the counters.
	 * What waits for them everywhere is known to the server alone, so it is the server that says it -
	 * but navigating the list moves nothing, and a page, a sort or a filter is no reason to ask.
	 */
	#refreshUserCounters(): void
	{
		if (this.#counterPanel === null || this.#returnsSelection)
		{
			return;
		}

		this.loader
			.loadCounters()
			.then(
				(response) => this.#counterPanel?.update(response?.data?.counters),
				() => {
					// a panel left as it was says the previous truth; a request that did not answer says
					// nothing about the list the person came to look at
				},
			)
			.catch((error) => console.error(error))
		;
	}

	/** The counters of the rows on the screen: processes waiting for a decision, and comments unread. */
	#countShownCounters(): { task: number, comment: number }
	{
		let task = 0;
		let comment = 0;

		this.#rowCounters.forEach((counters) => {
			task += counters.taskCnt > 0 ? 1 : 0;
			comment += counters.commentCnt;
		});

		return { task, comment };
	}

	renderCells()
	{
		const updated = new Map();
		const rowCounters = new Map();
		const fieldsByCell = readRowTaskFields();

		document.querySelectorAll(RENDER_CELL_SELECTOR).forEach(
			(target) => {
				const workflow = withRowTaskFields(Dom.attr(target, 'data-workflow'), target, fieldsByCell);
				const columnId = Dom.attr(target, 'data-column');

				if (workflow)
				{
					if (!updated.has(workflow.workflowId))
					{
						this.#workflowRows.deleteRenderer(workflow.workflowId);
						updated.set(workflow.workflowId);
					}

					// set workflow task map
					this.#rememberWorkflowTask(workflow);

					rememberRowCounters(rowCounters, workflow);

					this.renderColumnCell(target, columnId, workflow);
				}
			},
		);

		// the rows of the previous draw are gone from the screen and go from the count with them
		this.#rowCounters = rowCounters;
	}

	renderColumnCell(target, columnId, workflow)
	{
		const renderer = this.#workflowRows.getRenderer(workflow);

		let childNode = null;
		switch (columnId)
		{
			case 'DOCUMENT_NAME':
				childNode = renderer.renderDocumentName();
				break;

			case 'PROCESS':
				childNode = renderer.renderProcess();
				break;

			case 'TASK_PROGRESS':
				childNode = renderer.renderWorkflowFaces();
				break;

			case 'TASK':
				childNode = renderer.renderTask();
				break;

			case 'SUMMARY':
				childNode = renderer.renderSummary();
				break;

			case 'MODIFIED':
				childNode = renderer.renderModified();
				break;

			default:
				// do nothing
		}

		if (childNode)
		{
			Dom.replace(
				target,
				childNode,
			);
		}
	}

	clickStartWorkflowButton(): void
	{
		Router.openUserProcessesStart();

		Runtime
			.loadExtension('ui.analytics')
			.then(({ sendData }) => {
				sendData({
					tool: 'automation',
					category: 'bizproc_operations',
					event: 'drawer_open',
					c_section: 'bizproc',
					c_element: 'button',
				});
			})
			.catch(() => {})
		;
	}

	creationGuideOpen(params: Object): void
	{
		Runtime.loadExtension('lists.element.creation-guide')
			.then(({ CreationGuide }) => {
				CreationGuide?.open(params);
			})
			.catch(() => {})
		;
	}

	initUserSelector(): void
	{
		if (!this.delegateToSelector)
		{
			this.delegateToSelector = new TagSelector({
				multiple: false,
				tagMaxWidth: 180,
				events: {
					onTagAdd: (event) => {
						this.delegateToUserId = parseInt(event.getData().tag.getId(), 10);

						if (!Type.isInteger(this.delegateToUserId))
						{
							this.delegateToUserId = 0;
						}
					},
					onTagRemove: () => {
						this.delegateToUserId = 0;
					},
				},
				dialogOptions: {
					entities: [
						{
							id: 'user',
							options: {
								intranetUsersOnly: true,
								inviteEmployeeLink: false,
							},
						},
					],
				},
			});
		}

		if (Type.isDomNode(this.actionPanel.userWrapperElement))
		{
			Dom.clean(this.actionPanel.userWrapperElement);
			this.delegateToSelector.renderTo(this.actionPanel.userWrapperElement);
			Dom.attr(this.actionPanel.userWrapperElement, {
				role: 'group',
				'aria-label': Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_DELEGATE_TO_LABEL'),
			});
		}
	}

	/**
	 * Fits the dropdown of the panel to the checked rows: which items it offers and which one it stands
	 * on. Approvals are approved, tasks of one kind with a choice of answers offer those answers and stand
	 * on none of them, and anything else is performed (see `buildGroupOffer`). The server builds the items
	 * and knows no rows, so the choice is made here.
	 *
	 * Left alone: the list of another person, which has no pass to offer, and the list of a group, opened
	 * for its one action. An action the person has picked by hand stays while the items still offer it.
	 */
	#preselectAction(): void
	{
		const dropdown = this.#getActionDropdown();
		if (dropdown === null || this.#returnsSelection || !this.#isOwnList())
		{
			return;
		}

		if (!this.#serverDropdownItems.has(dropdown))
		{
			this.#serverDropdownItems.set(dropdown, readDropdownItems(dropdown));
		}

		const serverItems = this.#serverDropdownItems.get(dropdown);
		const hasSelection = (this.getGrid()?.getRows().getSelectedIds() ?? []).length > 0;
		const offer = hasSelection
			? buildGroupOffer(this.#getSelectedPassTasks(), serverItems)
			: { items: serverItems, action: null }
		;

		const currentItems = readDropdownItems(dropdown);
		if (JSON.stringify(offer.items) !== JSON.stringify(currentItems))
		{
			writeDropdownItems(dropdown, offer.items);
			// the value and the caption of the picked item stay on the dropdown as they are, so the pick stays
			// while the new items still offer it, and is given up only once it is gone
			if (
				dropdown === this.#dropdownChosenByPerson
				&& Type.isNil(findKeptItem(offer.items, currentItems, dropdown.dataset.value))
			)
			{
				this.#dropdownChosenByPerson = null;
			}
		}

		if (!hasSelection)
		{
			this.#dropdownChosenByPerson = null;

			return;
		}

		if (dropdown === this.#dropdownChosenByPerson)
		{
			return;
		}

		// an answer of the tasks is the person's to pick: the dropdown stands on nothing until they do
		const item = Type.isNil(offer.action)
			? { VALUE: '', NAME: Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_DECISION_PLACEHOLDER') }
			: offer.items.find((candidate) => candidate.VALUE === offer.action)
		;
		if (Type.isNil(item))
		{
			return;
		}

		// the panel reads the value off the attribute, and the dropdown draws its caption itself only when
		// the person picks an item - so both are put here, the value the way a picked item writes it
		dropdown.dataset.value = item.VALUE;
		if (dropdown.firstElementChild)
		{
			dropdown.firstElementChild.textContent = item.NAME;
		}
	}

	#getActionDropdown(): ?HTMLElement
	{
		const panel = this.getGrid()?.getActionsPanel()?.getPanel();

		return panel?.querySelector(`.main-dropdown[data-name="${this.actionPanel.actionButtonName}"]`) ?? null;
	}

	/** The tasks of the list are the reader's own, so the reader may perform them in a pass. */
	#isOwnList(): boolean
	{
		return this.#targetUserId === this.currentUserId;
	}

	showErrors(errors: Array<{ message: string }>): void
	{
		if (!Type.isArrayFilled(errors))
		{
			if (!Type.isArray(errors))
			{
				console.error(errors);
			}

			return;
		}

		const errorsContainer = document.getElementById('bp-user-processes-errors-container');

		if (errorsContainer)
		{
			let errorCounter = 0;
			const fixStyles = () => {
				if (errorCounter > 0)
				{
					Dom.style(errorsContainer, { margin: '10px' });
				}
				else
				{
					Dom.style(errorsContainer, { margin: '0px' });
				}
			};

			for (const error of errors)
			{
				errorCounter += 1;

				const alert = new Alert({
					text: Text.encode(error.message),
					color: AlertColor.DANGER,
					closeBtn: true,
					animated: true,
				});

				alert.renderTo(errorsContainer);

				if (alert.getCloseBtn())
				{
					// eslint-disable-next-line no-loop-func
					alert.getCloseBtn().onclick = () => {
						errorCounter -= 1;
						fixStyles();
					};
				}
			}

			fixStyles();
		}
	}

	/**
	 * Each action of the panel asks for its own thing: delegating asks for a person, the rest ask for
	 * nothing - the decision is either the item itself or made inside the pass.
	 */
	onActionPanelChanged(): void
	{
		const grid = this.getGrid();
		const actionPanel = grid?.getActionsPanel();

		if (actionPanel)
		{
			// the panel builds its button only once an action is chosen, and rebuilds it with the panel
			const applyButton = actionPanel.getPanel()?.querySelector(GRID_APPLY_BUTTON_SELECTOR);
			if (applyButton)
			{
				Dom.attr(applyButton, 'data-testid', TEST_ID.apply);
				this.#makeApplyButtonActivatable(applyButton);
			}

			const action = readPanelAction(actionPanel, this.actionPanel.actionButtonName);
			if (Type.isString(action) && action.startsWith('delegate_to'))
			{
				Dom.show(this.actionPanel.userWrapperElement);
			}
			else
			{
				Dom.hide(this.actionPanel.userWrapperElement);
			}
		}
	}

	/**
	 * Puts the button of the panel into the walk of the keyboard. The panel draws it as a span, so it is
	 * no stop of the keyboard and the action of a group ends at the mouse; the panel binds its own click,
	 * and an empty handler adds the role, the stop and Enter/Space to it without taking that click away.
	 *
	 * Bound once per button, and by the mark of this list: the caller runs on every change of the
	 * selection, and a second `keydown` on the same node would apply the action of the group twice. The
	 * mark `bizproc.a11y` leaves is looked at beside it, so a button the extension itself has already
	 * made activatable is left alone - but nothing rests on that name: were it to change, this list
	 * would still bind the one handler it is allowed to bind.
	 */
	#makeApplyButtonActivatable(applyButton: HTMLElement): void
	{
		if (this.#keyboardReadyButtons.has(applyButton) || Dom.hasClass(applyButton, A11Y_FOCUSABLE_CLASS))
		{
			return;
		}

		this.#keyboardReadyButtons.add(applyButton);

		makeActivatable(applyButton, () => {});
	}

	applyActionPanelValues(): void
	{
		const grid = this.getGrid();
		const actionsPanel = grid?.getActionsPanel();

		if (grid && actionsPanel)
		{
			const isApplyingForAll = actionsPanel.getForAllCheckbox()?.checked === true;
			// TODO - implement doing all tasks
			if (isApplyingForAll)
			{
				// the stub answers for the whole panel: an action asked about every task of the filter must
				// not quietly happen for the marked rows instead
				this.showErrors([{ message: 'Not implemented currently' }]);

				return;
			}

			const action: ?string = readPanelAction(actionsPanel, this.actionPanel.actionButtonName);

			if (this.#isDecisionPending(action))
			{
				notifyPass('BIZPROC_USER_PROCESSES_TEMPLATE_DECISION_REQUIRED');

				return;
			}

			if (Type.isString(action))
			{
				if (action.startsWith(ACTION_DECISION_PREFIX))
				{
					this.#performOfferedDecision(action);

					return;
				}

				if (action === ACTION_PERFORM_GROUP)
				{
					if (this.#returnsSelection)
					{
						this.#answerWithSelection();
					}
					else
					{
						this.#performSelectedTasks();
					}

					return;
				}

				const selectedTasks = this.getRowTaskIds(grid.getRows().getSelectedIds());

				if (selectedTasks.length === 0)
				{
					// todo: show error?

					return;
				}

				if (action.startsWith(ACTION_SET_STATUS_PREFIX))
				{
					const status = parseInt(action.split('_').pop(), 10);

					if (Type.isNumber(status) && !this.#performStatus(status))
					{
						this.setTasksStatuses(selectedTasks, status);
					}
				}
				else if (action.startsWith('delegate_to'))
				{
					this.delegateTasks(selectedTasks, this.delegateToUserId);
				}
			}
		}
	}

	/** The dropdown stands on nothing: the checked tasks wait for the person to pick their answer. */
	#isDecisionPending(action: ?string): boolean
	{
		return action === '' && this.#isOwnList() && !this.#returnsSelection;
	}

	/**
	 * The task of the row as a group action reads it (DTO-02). The process is not part of the server
	 * description of a task - a row of the list is a process - so the row puts its own in.
	 */
	#rememberWorkflowTask(workflow: WorkflowData): void
	{
		if (!workflow.task)
		{
			return;
		}

		this.#workflowTasks.set(workflow.workflowId, {
			...workflow.task,
			workflowId: workflow.workflowId,
		});
	}

	/** The tasks the named rows stand for, in the order the rows were named. */
	getRowTaskIds(workflowIds: Array<WorkflowId>): Array<TaskId>
	{
		return (
			workflowIds
				.map((workflowId) => this.#workflowTasks.get(workflowId)?.id)
				.filter((taskId) => Type.isNumber(taskId))
		);
	}

	/**
	 * The tasks of the checked rows a pass can be walked by. A row whose task is not awaiting a
	 * decision of this person carries nothing to perform and stays out of the queue; the order of the
	 * rest repeats the order of the rows.
	 */
	#getSelectedPassTasks(): Array<PerformerTask>
	{
		const selectedWorkflowIds = this.getGrid()?.getRows().getSelectedIds() ?? [];

		return (
			selectedWorkflowIds
				.map((workflowId) => this.#workflowTasks.get(workflowId))
				.filter((task) => Type.isPlainObject(task) && task.isRunning === true)
		);
	}

	/**
	 * Answers the pass that opened this list with the processes left marked, and closes the surface. The
	 * decision of the group is repeated by the pass itself - for the whole selection at once, without
	 * opening the form of a single task - so the list performs nothing here and only says what was
	 * chosen.
	 */
	#answerWithSelection(): void
	{
		const workflowIds = this.getGrid()?.getRows().getSelectedIds() ?? [];

		if (workflowIds.length === 0)
		{
			notifyPass('BIZPROC_USER_PROCESSES_TEMPLATE_PERFORM_GROUP_NO_TASKS');

			return;
		}

		BX.SidePanel.Instance.postMessage(window, GROUP_SELECTION_EVENT, { workflowIds });
		BX.SidePanel.Instance.getSliderByWindow(window)?.close();
	}

	/**
	 * Starts a pass over the checked rows. A selection of one kind with the only decision is performed
	 * by it at once; any other leaves the decision to the pass itself, task by task. The list neither
	 * walks the queue nor reports how the operation ended - that is the pass.
	 */
	#performSelectedTasks(): void
	{
		// a pass keeps the form of a task on the screen, so the person already sees the one that goes on;
		// while the mechanics are still being loaded there is nothing on the screen yet, hence the flag
		if (this.#passSession !== null || this.#isPassStarting)
		{
			return;
		}

		const tasks = this.#getSelectedPassTasks();
		if (tasks.length === 0)
		{
			notifyPass('BIZPROC_USER_PROCESSES_TEMPLATE_PERFORM_GROUP_NO_TASKS');

			return;
		}

		const decision = readSingleDecision(tasks);
		// a set of one kind is performed by a decision it is given, or not at all - the pass never asks
		// for one - so a set with a choice of answers is decided in the dropdown, never performed
		if (decision === null && isSingleDecisionSelection(tasks))
		{
			notifyPass('BIZPROC_USER_PROCESSES_TEMPLATE_DECISION_REQUIRED');

			return;
		}

		this.#startPass(tasks, decision);
	}

	/** Starts a pass over tasks of one kind by the answer the person picked in the dropdown. */
	#performOfferedDecision(action: string): void
	{
		if (this.#passSession !== null || this.#isPassStarting)
		{
			return;
		}

		const tasks = this.#getSelectedPassTasks();
		const decision = readOfferedDecision(tasks, action);
		if (decision === null)
		{
			notifyPass('BIZPROC_USER_PROCESSES_TEMPLATE_DECISION_REQUIRED');

			return;
		}

		this.#startPass(tasks, decision);
	}

	/**
	 * Sets a status of the panel by a pass when every checked task is of one kind, so that approving ends
	 * the way performing does: the rows leave, the counters follow and similar tasks are offered. Tasks
	 * of different kinds have no one request to repeat, and their status is set at once, as before; so is
	 * a status in the list of another person, whose tasks a pass of the reader may not perform.
	 *
	 * @returns Whether the status was taken by a pass.
	 */
	#performStatus(status: number): boolean
	{
		if (this.#returnsSelection || !this.#isOwnList())
		{
			return false;
		}

		const tasks = this.#getSelectedPassTasks();
		const selectedCount = this.getGrid()?.getRows().getSelectedIds().length ?? 0;
		const decision = tasks.length === selectedCount ? readStatusDecision(tasks, status) : null;
		if (decision === null)
		{
			return false;
		}

		if (this.#passSession === null && !this.#isPassStarting)
		{
			this.#startPass(tasks, decision);
		}

		return true;
	}

	/**
	 * Brings in the mechanics of a pass and starts one. The extension is not part of the page, so the
	 * first group action of the person waits for it; a load that failed is said out loud - a group
	 * action must never answer with silence.
	 */
	#startPass(tasks: Array<PerformerTask>, decision: ?Object, options: ?Object = null): void
	{
		this.#isPassStarting = true;
		this.#refreshPlanner.block(REFRESH_BLOCKER.pass);

		loadPerformer()
			.then((mechanics: Object) => this.#runPass(tasks, decision, mechanics, options))
			.catch((error) => {
				console.error(error);
				notifyPass('BIZPROC_USER_PROCESSES_TEMPLATE_PERFORM_GROUP_LOAD_FAILED');
				// no pass is going on, so none is left to let the rereading go
				if (this.#passSession === null)
				{
					this.#refreshPlanner.unblock(REFRESH_BLOCKER.pass);
				}
			})
			.finally(() => {
				this.#isPassStarting = false;
			})
		;
	}

	#runPass(tasks: Array<PerformerTask>, decision: ?Object, mechanics: Object, options: ?Object = null): void
	{
		this.#passSession = new TaskPassSession(tasks, {
			formOpenTimeout: this.#taskFormOpenTimeout,
			groupAction: ACTION_PERFORM_GROUP,
			maxGroupSize: this.#maxGroupSize,
			hasDetailedSummary: options?.hasDetailedSummary === true,
		});

		this.#passSession
			.run(decision)
			.then((result: PerformerResult) => this.#finishPass(tasks, result, mechanics))
			.catch((response) => {
				this.#reportPassFailure(response);
				this.reloadGrid();
			})
			.finally(() => {
				this.#passSession = null;
				this.#refreshPlanner.unblock(REFRESH_BLOCKER.pass);
			})
		;
	}

	/**
	 * The pass reports its own result, so the list only brings the rows in line with it: the rows of
	 * the performed tasks leave at once and the grid is read anew - a task performed in the pass moves
	 * its process on, and the row has to be read again to show where it stands.
	 *
	 * A pass that performed nothing - left on the first task, or every task of it skipped - changed
	 * nothing to read: the list stays as it is.
	 *
	 * @param mechanics The exports of `bizproc.task.performer` the pass was run with - the outcome of a
	 *   task is named by them, and they are only ever on the page once a pass has asked for them.
	 */
	#finishPass(tasks: Array<PerformerTask>, result: PerformerResult, mechanics: Object): void
	{
		const performedTaskIds = new Set(
			result.results
				.filter((record) => record.status === mechanics.TaskOutcomeStatus.Done)
				.map((record) => record.taskId),
		);

		if (performedTaskIds.size === 0)
		{
			return;
		}

		const performedTasks = tasks.filter((task) => performedTaskIds.has(task.id));

		this.#suggestionSession.onMassPerformed(similarityKeysOf(performedTasks));

		this.#hideRows(performedTasks.map((task) => task.workflowId));

		this.reloadGrid();
		this.#refreshUserCounters();
	}

	/**
	 * A pass that broke off says why. A refusal of the server for a task is answered by the pass itself
	 * with an outcome record, so what reaches here is the pass breaking down: an answer of the client
	 * layer brings the messages of the server, and anything else is a failure only the console can name
	 * - the person still has to be told that the operation ended and nothing is going on any more.
	 */
	#reportPassFailure(response: mixed): void
	{
		if (Type.isArrayFilled(response?.errors))
		{
			this.showErrors(response.errors);

			return;
		}

		console.error(response);
		notifyPass('BIZPROC_USER_PROCESSES_TEMPLATE_PERFORM_GROUP_FAILED');
	}

	/**
	 * Sets the status of the tasks in one call. The rows are read anew once the server has answered, the
	 * same way a pass ends: a push is not what the person may wait for, and without it the approved rows
	 * stayed on the screen as if nothing happened.
	 */
	setTasksStatuses(taskIds: Array<TaskId>, newStatus: number): void
	{
		ajax
			.runAction('bizproc.task.doInlineTasks', {
				data: {
					taskIds,
					newStatus,
				},
			})
			.then(
				() => {
					this.reloadGrid();
					this.#refreshUserCounters();
				},
				(response) => {
					this.showErrors(response.errors);
					this.reloadGrid();
				},
			)
			.catch((error) => console.error(error))
		;
	}

	delegateTasks(taskIds: Array<TaskId>, toUserId: number): void
	{
		// eslint-disable-next-line promise/catch-or-return
		ajax
			.runComponentAction('bitrix:bizproc.user.processes', 'delegateTasks', {
				mode: 'class',
				data: {
					taskIds,
					toUserId,
				},
			})
			.then(() => announce(Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_TASKS_DELEGATED')))
			.catch((response) => {
				this.showErrors(response.errors);
				this.reloadGrid();
			})
			// .then(() => this.reloadGrid())
		;
	}

	reloadGrid(): void
	{
		this.#refreshPlanner.reloadNow();
	}

	/**
	 * Holds the rereading back while the offer of similar tasks is awaited or shown. The offer is let go
	 * a turn after its dialog closes: an answer of the person starts a pass or opens the list of the set
	 * right away, and those hold the rereading back on their own.
	 */
	#holdRefreshForSuggestion(offer: Promise<void>): void
	{
		// a hold of its own: an offer that ends first must not let go of another one still awaited
		const hold = new RefreshHold(this.#refreshPlanner, REFRESH_BLOCKER.suggestion);
		let shownDialog = null;
		const isOfferDialog = (event: BaseEvent): boolean => {
			const container = event.getTarget()?.getPopupContainer?.();

			return Type.isDomNode(container) && container.querySelector(`.${SIMILAR_OFFER_CLASS}`) !== null;
		};

		const handleShow = (event: BaseEvent): void => {
			if (isOfferDialog(event))
			{
				shownDialog = event.getTarget();
				hold.hold();
			}
		};

		const handleClose = (event: BaseEvent): void => {
			// only the dialog this offer has seen shown lets it go: the closing of a dialog shown before
			// the offer began is no answer to it
			if (shownDialog !== null && event.getTarget() === shownDialog && isOfferDialog(event))
			{
				shownDialog = null;
				setTimeout(() => hold.release(), 0);
			}
		};

		EventEmitter.subscribe(POPUP_SHOW_EVENT, handleShow);
		EventEmitter.subscribe(POPUP_CLOSE_EVENT, handleClose);

		offer
			.finally(() => {
				EventEmitter.unsubscribe(POPUP_SHOW_EVENT, handleShow);
				EventEmitter.unsubscribe(POPUP_CLOSE_EVENT, handleClose);
				hold.release();
			})
			.catch((error) => console.error(error))
		;
	}

	doTask(props: {
		taskId: TaskId,
		workflowId: WorkflowId,
		taskName: string,
		taskRequest: Object,
	}): void
	{
		this.#hideRow(props.workflowId);
		// a hold per call: the answer to one decision must not let go of another still awaited
		const decisionHold = new RefreshHold(this.#refreshPlanner, REFRESH_BLOCKER.decision);

		ajax.runAction('bizproc.task.do', {
			data: props,
		}).then(() => {
			if (props.taskName)
			{
				UI.Notification.Center.notify({
					content: Loc.getMessage(
						'BIZPROC_USER_PROCESSES_TEMPLATE_TASK_TOUCHED',
						{ '#TASK_NAME#': Text.encode(props.taskName) },
					),
				});
			}

			// the decision of a row goes without a form, so it carries no file and is repeatable as it is
			this.#holdRefreshForSuggestion(this.#suggestionSession.onDecisionFromRow(
				props.workflowId,
				{ taskRequest: props.taskRequest, hasFileFields: false },
				true,
			));
			// the row of the decision is off the screen, and a mark on it no longer holds the rereading
			this.#syncMarkedRowsBlocker();
			// let go only after the offer of the decision has taken hold of the rereading itself
			decisionHold.release();
		}).catch((response) => {
			this.showErrors(response.errors);
			this.#showRow(props.workflowId);
			this.#suggestionSession.onDecisionFromRow(props.workflowId, null, false);
			this.#syncMarkedRowsBlocker();
			decisionHold.release();
		});
	}

	removeWorkflow(workflowId: string): void
	{
		if (!this.#shownMobilePopup && this.#workflowTasks.has(workflowId))
		{
			const mobile = new BX.UI.MobilePromoter({
				title: Loc.getMessage('BIZPROC_USER_PROCESSES_POPUP_PUSH_TITLE'),
				content: this.getPopupContent(),
				position: {
					right: 30,
					bottom: 30,
				},
				qrContent: this.#appLink,
				analytics: { c_section: 'bizproc' },
			});
			mobile.show();
			BX.userOptions.save('bizproc.user.processes', 'mobile_promotion_popup', 'shown_popup', 'Y', false);
			this.#shownMobilePopup = true;
		}

		this.#hideRow(workflowId, true);
		this.#workflowRows.deleteRenderer(workflowId);
		this.#workflowTasks.delete(workflowId);
		this.#rowCounters.delete(workflowId);
		this.#refreshGroupCounters();
	}

	getPopupContent(): HTMLElement
	{
		return Tag.render`
			<div class="ui-mobile-promoter__content-wrapper">
				<ul class="ui-mobile-promoter__popup-list">
					<li class="ui-mobile-promoter__popup-list-item">
						${Loc.getMessage('BIZPROC_USER_PROCESSES_POPUP_PUSH_DO_PROCESS')}
					</li>
					<li class="ui-mobile-promoter__popup-list-item">
						${Loc.getMessage('BIZPROC_USER_PROCESSES_POPUP_PUSH_REACT')}
					</li>
					<li class="ui-mobile-promoter__popup-list-item">
						${Loc.getMessage('BIZPROC_USER_PROCESSES_POPUP_PUSH_CONTROL')}
					</li>
				</ul>
				<div class="ui-mobile-promoter__popup-desc">${Loc.getMessage('UI_MOBILE_PROMOTER_DESC')}</div>
				<div class="ui-mobile-promoter__popup-info">${Loc.getMessage('UI_MOBILE_PROMOTER_INFO')}</div>
			</div>
		`;
	}

	getGrid(): ?BX.Main.grid
	{
		if (this.gridId)
		{
			return BX.Main.gridManager?.getInstanceById(this.gridId);
		}

		// eslint-disable-next-line no-console
		console.warn('Grid not found');

		return null;
	}

	/**
	 * Whether the row of a process on the screen is marked. The grid keeps the rows it read until the next
	 * redraw, a row already taken off the screen among them, so only a row still in the page counts.
	 */
	#isDrawnRowSelected(id: WorkflowId): boolean
	{
		const row: ?BX.Grid.Row = this.getGrid()?.getRows().getById(id);

		return Boolean(row?.getNode()?.isConnected && row.isSelected());
	}

	/**
	 * Marks the row of a process drawn anew. The set of the marked processes stays what it was, so the
	 * grid is only brought to count it again - no selection event is due.
	 */
	#selectDrawnRow(id: WorkflowId): void
	{
		const grid = this.getGrid();
		const row: ?BX.Grid.Row = grid?.getRows().getById(id);
		if (!row)
		{
			return;
		}

		row.select();
		grid.updateCounterSelected();
		grid.adjustCheckAllCheckboxes();
	}

	#hideRow(id: string, remove: boolean = false): void
	{
		const grid = this.getGrid();
		const row = grid?.getRows().getById(id);

		if (row)
		{
			row.hide();
			if (remove)
			{
				Dom.remove(row.getNode());
			}

			this.#showStubOnEmptyGrid(grid);
		}
	}

	/**
	 * Hides several rows at once. Whether anything is left on the screen is a question about the grid
	 * and not about a row, so it is asked once after the last row and not on every one of them: the
	 * count of shown rows walks all the rows of the grid.
	 */
	#hideRows(ids: Array<WorkflowId>): void
	{
		const grid = this.getGrid();
		if (!grid)
		{
			return;
		}

		ids.forEach((id) => grid.getRows().getById(id)?.hide());

		this.#showStubOnEmptyGrid(grid);
	}

	#showStubOnEmptyGrid(grid: BX.Main.grid): void
	{
		if (grid.getRows().getCountDisplayed() === 0)
		{
			grid.getRealtime().showStub();
		}
	}

	#showRow(id: string): void
	{
		const row = this.getGrid()?.getRows().getById(id);
		if (row)
		{
			row.show();
			Dom.addClass(row.getNode(), 'main-ui-grid-show-new-row');

			Event.bind(row.getNode(), 'animationend', (event: AnimationEvent) => {
				if (event.animationName === 'showNewRow')
				{
					Dom.removeClass(row.getNode(), 'main-ui-grid-show-new-row');
				}
			});
		}
	}
}
