import { ajax, AjaxError, AjaxResponse, Dom, Event, Loc, Tag, Text, Type, Uri } from 'main.core';
import { BaseEvent, EventEmitter } from 'main.core.events';
import { EditForm } from 'tasks.flow.edit-form';
import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';
import { FeaturePromotersRegistry } from 'ui.info-helper';
import { QueueManager } from 'pull.queuemanager';
import { TeamPopup } from 'tasks.flow.team-popup';
import { TaskQueue } from 'tasks.flow.task-queue';
import { Clue } from 'tasks.clue';
import { Manual } from 'ui.manual';
import { UI } from 'ui.notification';
import { LiveAnnouncer } from 'ui.a11y';

import { FilterEvent, type ReadInitiatedData } from './filter';
import { QueueAnimation } from './queue-animation/queue-animation';

type AnnouncementOutcome = {
	type: string,
	count?: number,
};

type AnnouncementPhrase = {
	code: string,
	replacements?: (outcome: AnnouncementOutcome) => { [placeholder: string]: string },
};

// One entry per outcome of a shell read; an outcome without an entry cannot be announced.
const AnnouncementPhrases: { [type: string]: AnnouncementPhrase } = {
	loading: {
		code: 'TASKS_FLOW_LIST_ANNOUNCE_LOADING',
	},
	filterApplied: {
		code: 'TASKS_FLOW_LIST_ANNOUNCE_FILTER_APPLIED',
		replacements: ({ count }) => ({ '#COUNT#': String(count) }),
	},
	// The empty outcomes are named after the branches of Bitrix\Tasks\Flow\Grid\Stub.
	filterEmpty: {
		code: 'TASKS_FLOW_LIST_ANNOUNCE_FILTER_EMPTY',
	},
	empty: {
		code: 'TASKS_FLOW_LIST_ANNOUNCE_EMPTY',
	},
	emptyExtranet: {
		code: 'TASKS_FLOW_LIST_ANNOUNCE_EMPTY_EXTRANET',
	},
	pageEmpty: {
		code: 'TASKS_FLOW_LIST_ANNOUNCE_PAGE_EMPTY',
	},
};

const EMPTY_OUTCOME_TYPES: Set<string> = new Set(['filterEmpty', 'empty', 'emptyExtranet', 'pageEmpty']);

type ShellRead = {
	findInitiator: () => ?HTMLElement,
	// The filter request of the latest action of the read is sent.
	isRequested: boolean,
	// The table was faded after that request: the filter starts another action.
	isFadedAfterRequest: boolean,
	isLoadingAnnounced: boolean,
};

type AjaxRequestConfig = {
	url?: string,
	headers?: Array<{ name: string, value: string }>,
	data?: FormData,
};

type Params = {
	gridId: number,
	currentUserId: number,
	currentUrl: string,
	isAhaShownOnMyTasksColumn: boolean,
	isAhaShownCopilotAdvice: boolean,
	flowLimitCode: string,
	isFeatureTrialable: boolean,
};

type PullItem = {
	id: string,
	data: {
		id: number,
		action: string,
		actionParams: {
			TASK_ID: number,
			FLOW_ID?: number,
		},
	}
}

export class Grid
{
	// The events below are global and carry the grid they belong to, so a binding built over the same grid
	// earlier would answer each of them next to the live one: it is dropped when its place is taken.
	static #bindings: Map<string, Grid> = new Map();

	#params: Params;
	#subscriptions: Array<[string, Function]> = [];

	#grid: BX.Main.grid;
	#shellRegion: ?HTMLElement = null;
	#shellRead: ?ShellRead = null;
	#pendingFilterRequests: number = 0;
	#loadErrorNode: ?HTMLElement = null;

	#instantPullHandlers: Object;
	#delayedPullFlowHandlers: Object;
	#delayedPullTasksHandlers: Object;

	#clueMyTasks: ?Clue = null;
	#clueCopilotAdvice: ?Clue = null;
	#rowIdForMyTasksAhaMoment = null;
	#notificationList: Set = new Set();

	#addedFlowId: ?number = null;

	#loadItemsDelay: number = 500;

	constructor(params: Params)
	{
		this.#params = params;

		this.#grid = BX.Main.gridManager.getById(this.#params.gridId).instance;
		this.#shellRegion = this.#grid.getContainer().closest('.tasks-flow__list-region');
		this.#loadErrorNode = this.#shellRegion?.querySelector(':scope > .tasks-flow__list-error') ?? null;

		this.#instantPullHandlers = {
			comment_read_all: this.#commentReadAll,
			flow_add: this.#onFlowAdd,
			flow_delete: this.#onFlowDelete,
			flow_pinned_for_user: this.#onFlowPinned,
		};

		this.#delayedPullFlowHandlers = {
			flow_update: this.#onFlowUpdate,
		};

		this.#delayedPullTasksHandlers = {
			comment_add: this.#onFlowUpdate,
			task_add: this.#onFlowUpdate,
			task_update: this.#onFlowUpdate,
			task_view: this.#onFlowUpdate,
			task_remove: this.#onFlowUpdate,
		};

		this.#takePlaceOfPreviousBinding();

		this.#subscribeToPull();
		this.#subscribeToGridEvents();
		this.#subscribeToShellReads();

		this.#clearAnalyticsParams();
		this.#activateHint();
		this.#colorPinnedRows();
		this.#showFlowCreationWizard();

		this.#showAhaCopilotAdvice();
	}

	static composeAnnouncement(outcome: AnnouncementOutcome): string
	{
		if (!Object.hasOwn(AnnouncementPhrases, outcome.type))
		{
			throw new Error(`BX.Tasks.Flow.Grid: no announcement phrase for the outcome "${outcome.type}"`);
		}

		const { code, replacements } = AnnouncementPhrases[outcome.type];
		const phrase = Loc.getMessage(code);
		if (!Type.isStringFilled(phrase) || phrase.trim() === '')
		{
			throw new Error(`BX.Tasks.Flow.Grid: the announcement phrase ${code} is missing`);
		}

		return Loc.getMessage(code, replacements?.(outcome) ?? null);
	}

	activateFlow(flowId: number): void
	{
		// eslint-disable-next-line promise/catch-or-return
		ajax.runAction(
			'tasks.flow.Flow.activate',
			{
				data: {
					flowId,
				},
			},
		).then(() => {});
	}

	pinFlow(flowId: number, skipNotify: boolean = false): void
	{
		// eslint-disable-next-line promise/catch-or-return
		ajax.runAction(
			'tasks.flow.Flow.pin',
			{
				data: {
					flowId,
				},
			},
		).then((response) => {
			if (!skipNotify)
			{
				const code = response.data ? 'TASKS_FLOW_LIST_FLOW_PINNED' : 'TASKS_FLOW_LIST_FLOW_UNPINNED';

				UI.Notification.Center.notify({
					content: BX.Loc.getMessage(code),
					actions: [{
						title: BX.Loc.getMessage('TASKS_FLOW_LIST_FLOW_PIN_CANCEL'),
						events: {
							click: (event, baloon) => {
								this.pinFlow(flowId, true);

								baloon.close();
							},
						},
					}],
				});
			}
		});
	}

	removeFlow(flowId: number)
	{
		const message = new MessageBox({
			message: Loc.getMessage('TASKS_FLOW_LIST_CONFIRM_REMOVE_MESSAGE'),
			buttons: MessageBoxButtons.OK_CANCEL,
			okCaption: Loc.getMessage('TASKS_FLOW_LIST_CONFIRM_REMOVE_BUTTON'),
			popupOptions: {
				id: `tasks-flow-remove-confirm-${flowId}`,
			},
			onOk: () => {
				message.close();

				this.#updateRow(flowId, 'remove');
			},
			onCancel: () => {
				message.close();
			},
		});

		message.show();
	}

	showTeam(flowId: number, bindElement?: HTMLElement): void
	{
		TeamPopup.showInstance({ flowId, bindElement });
	}

	showTaskQueue(flowId: number, type: string, bindElement?: HTMLElement): void
	{
		TaskQueue.showInstance({ flowId, type, bindElement });
	}

	showFlowLimit(): void
	{
		FeaturePromotersRegistry.getPromoter({ code: this.#params.flowLimitCode }).show();
	}

	showNotificationHint(notificationId: string, textHint: string): void
	{
		if (!this.#notificationList.has(notificationId))
		{
			BX.UI.Notification.Center.notify({
				id: notificationId,
				content: textHint,
				width: 'auto',
			});

			this.#notificationList.add(notificationId);

			EventEmitter.subscribeOnce(
				'UI.Notification.Balloon:onClose',
				(baseEvent: BaseEvent) => {
					const closingBalloon = baseEvent.getTarget();
					if (closingBalloon.getId() === notificationId)
					{
						this.#notificationList.delete(notificationId);
					}
				},
			);
		}
	}

	showGuide(demoSuffix: 'Y' | 'N'): void
	{
		Manual.show({
			manualCode: 'flows',
			urlParams: {
				utm_source: 'portal',
				utm_medium: 'referral',
			},
			analytics: {
				tool: 'tasks',
				category: 'flows',
				event: 'flow_guide_view',
				c_section: 'tasks',
				c_sub_section: 'flows_grid',
				c_element: 'guide_button',
				p1: `isDemo_${demoSuffix}`,
			},
		});
	}

	#reload(): void
	{
		this.#grid.reload(this.#params.currentUrl);
	}

	#updateRow(flowId: number, action: string): void
	{
		this.#grid.updateRow(
			flowId,
			{
				action,
				currentPage: this.#grid.getCurrentPage(),
			},
			this.#params.currentUrl,
			this.#afterRowUpdated.bind(this),
		);
	}

	#removeRow(rowId: number): void
	{
		this.#grid.removeRow(rowId);
	}

	#moveRowToFirstPosition(rowId: number): Promise
	{
		return new Promise((resolve) => {
			const inputRow = this.#getRowById(rowId);

			const firstRow = (
				this.#isPinned(inputRow.getNode())
					? this.#getFirstPinnedRow()
					: this.#getFirstUnpinnedRow()
			);

			// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-dom-methods
			this.#grid.getRows().insertBefore(rowId, firstRow.getId());

			// eslint-disable-next-line promise/catch-or-return
			this.#highlightRow(rowId).then(() => {
				resolve();
			});
		});
	}

	#highlightRow(rowId: number): Promise
	{
		return new Promise((resolve) => {
			const rowNode: HTMLElement = this.#getRowById(rowId).getNode();

			Event.bindOnce(rowNode, 'animationend', () => {
				resolve();

				Dom.removeClass(rowNode, 'tasks-flow__list-flow-highlighted');
			});
			Dom.addClass(rowNode, 'tasks-flow__list-flow-highlighted');
		});
	}

	#isFirstRow(rowId: number): boolean
	{
		const inputRow = this.#getRowById(rowId);

		if (this.#isPinned(inputRow.getNode()))
		{
			const row = this.#getFirstPinnedRow();

			return parseInt(row?.getId(), 10) === rowId;
		}

		const row = this.#getFirstUnpinnedRow();

		return parseInt(row?.getId(), 10) === rowId;
	}

	#isRowExist(rowId: number): boolean
	{
		return this.#getRowById(rowId) !== null;
	}

	#isFirstPage(): boolean
	{
		return this.#grid.getCurrentPage() === 1;
	}

	#getRowById(rowId: number): BX.Grid.Row
	{
		return this.#grid.getRows().getById(rowId);
	}

	#getFirstPinnedRow(): BX.Grid.Row
	{
		const rows = this.#grid.getRows().getBodyChild();

		return rows.find((row) => {
			return this.#isPinned(row.getNode());
		});
	}

	#getFirstUnpinnedRow(): BX.Grid.Row
	{
		const rows = this.#grid.getRows().getBodyChild();

		return rows.find((row) => {
			return !this.#isPinned(row.getNode());
		});
	}

	#getCell(rowId: number, columnId: string): ?HTMLElement
	{
		return this.#getRowById(rowId).getCellById(columnId);
	}

	#subscribeToPull(): void
	{
		new QueueManager({
			moduleId: 'tasks',
			userId: this.#params.currentUserId,
			config: {
				loadItemsDelay: this.#loadItemsDelay,
			},
			additionalData: {},
			events: {
				onBeforePull: (event) => {
					this.#onBeforePull(event);
				},
				onPull: (event) => {
					this.#onPull(event);
				},
			},
			callbacks: {
				onBeforeQueueExecute: (items) => {
					return this.#onBeforeQueueExecute(items);
				},
				onQueueExecute: (items) => {
					return this.#onQueueExecute(items);
				},
				onReload: () => {
					this.#onReload();
				},
			},
		});
	}

	// One binding per grid answers the events of the page: the binding built before this one over the same
	// grid drops its subscriptions, so a read is announced once, the region is made busy once and the focus
	// is moved once, however many times the page built its bindings.
	#takePlaceOfPreviousBinding(): void
	{
		Grid.#bindings.get(this.#params.gridId)?.#unsubscribeFromEvents();
		Grid.#bindings.set(this.#params.gridId, this);
	}

	#subscribe(eventName: string, handler: Function): void
	{
		this.#subscriptions.push([eventName, handler]);
		EventEmitter.subscribe(eventName, handler);
	}

	#unsubscribeFromEvents(): void
	{
		this.#subscriptions.forEach(([eventName, handler]) => EventEmitter.unsubscribe(eventName, handler));
		this.#subscriptions = [];
	}

	#subscribeToGridEvents(): void
	{
		this.#subscribe('Grid::updated', () => {
			this.#activateHint();
			this.#highlightAddedFlow();
			this.#colorPinnedRows();
		});
	}

	// Grid events are emitted without an address and arrive from every grid of the page, so each handler
	// checks the grid id first.
	#subscribeToShellReads(): void
	{
		this.#subscribe(FilterEvent.readInitiated, this.#onShellReadInitiated.bind(this));
		this.#subscribe('Grid::beforeRequest', this.#onGridBeforeRequest.bind(this));
		this.#subscribe('Grid::disabled', this.#onGridDisabled.bind(this));
		this.#subscribe('Grid::enabled', this.#onGridEnabled.bind(this));
		this.#subscribe('Grid::updated', this.#onShellGridUpdated.bind(this));
		this.#subscribe('onAjaxFailure', this.#onAjaxFailure.bind(this));
	}

	#onShellReadInitiated(event: BaseEvent): void
	{
		const { gridId, findInitiator }: ReadInitiatedData = event.getData();
		if (gridId !== this.#params.gridId)
		{
			return;
		}

		if (this.#shellRead === null)
		{
			this.#shellRead = {
				findInitiator,
				isRequested: false,
				isFadedAfterRequest: false,
				isLoadingAnnounced: false,
			};

			return;
		}

		// An action taken while the read is on its way joins the read, and the read ends with the outcome of the
		// last action. A chip reports itself once more after its filter applies, and a chip whose filter does not
		// run reports itself without a fade: neither starts an action.
		if (this.#shellRead.isRequested && this.#shellRead.isFadedAfterRequest)
		{
			this.#shellRead.findInitiator = findInitiator;
			this.#shellRead.isRequested = false;
		}
	}

	// The filter, its search and the counter chips reload the table with the filter flag; a row request or
	// a Pull reread of the same grid goes without it.
	#onGridBeforeRequest(event: BaseEvent): void
	{
		const { gridId, data } = this.#getEventArguments(event)[1] ?? {};
		if (gridId !== this.#params.gridId || data?.apply_filter !== 'Y')
		{
			return;
		}

		this.#pendingFilterRequests += 1;

		if (this.#shellRead !== null)
		{
			this.#shellRead.isRequested = true;
			this.#shellRead.isFadedAfterRequest = false;
		}
	}

	#onGridDisabled(event: BaseEvent): void
	{
		if (!this.#isOwnGridEvent(event))
		{
			return;
		}

		this.#hideLoadError();
		this.#setShellBusy(true);

		if (this.#shellRead === null)
		{
			return;
		}

		if (this.#shellRead.isRequested)
		{
			this.#shellRead.isFadedAfterRequest = true;
		}

		if (!this.#shellRead.isLoadingAnnounced)
		{
			this.#shellRead.isLoadingAnnounced = true;
			this.#announce({ type: 'loading' });
		}
	}

	// An answer of a table read removes the fade and a row request leaves it alone, so a removal settles one filter
	// request; the answer of the first of two filter requests in a row removes it while the second is on its way.
	// A removal that settles no filter request drops an initiator that no request followed.
	#onGridEnabled(event: BaseEvent): void
	{
		if (!this.#isOwnGridEvent(event))
		{
			return;
		}

		this.#setShellBusy(false);

		if (this.#pendingFilterRequests > 0)
		{
			this.#pendingFilterRequests -= 1;
		}
		else if (this.#shellRead !== null && !this.#shellRead.isRequested)
		{
			this.#shellRead = null;
		}
	}

	// A read of the table removes its fade before it reports the update. A row request reports the same update
	// without touching the fade, so an update that finds the table still faded belongs to another request.
	// The read ends with the update that finds no filter request of it on its way.
	#onShellGridUpdated(event: BaseEvent): void
	{
		if (
			!this.#isOwnGridEvent(event)
			|| this.#isShellBusy()
			|| this.#pendingFilterRequests > 0
			|| this.#shellRead?.isRequested !== true
		)
		{
			return;
		}

		const read = this.#shellRead;
		this.#shellRead = null;

		this.#applyShellFocus(this.#getShellFocusTarget(read));

		const outcome = this.#resolveShellOutcome();
		if (outcome !== null)
		{
			this.#announce(outcome);
		}
	}

	// The frame reports no outcome of a failed read and keeps its fade, so the failure is taken from the transport.
	// A failure outside a read of ours, such as a row request, is left to its owner, and a failure while the read
	// waits for another filter request is left to that request.
	#onAjaxFailure(event: BaseEvent): void
	{
		const config: ?AjaxRequestConfig = this.#getEventArguments(event)[2];
		if (!this.#isOwnGridRequest(config) || this.#isRowRequest(config))
		{
			return;
		}

		// A filter request may fail after the answer of an earlier one has already removed the fade.
		const isFilterRequest = this.#isFilterRequest(config);
		if (!isFilterRequest && !this.#isShellBusy())
		{
			return;
		}

		const otherFilterRequests = this.#pendingFilterRequests - (isFilterRequest ? 1 : 0);
		if (otherFilterRequests > 0 || (isFilterRequest && this.#shellRead?.isRequested === false))
		{
			this.#pendingFilterRequests = Math.max(otherFilterRequests, 0);

			return;
		}

		const read = this.#shellRead;
		this.#shellRead = null;

		// The message lives inside the region: a text filled while the region is busy is not spoken by some readers.
		// Removing the fade also settles the failed filter request.
		this.#setShellBusy(false);
		this.#grid.tableUnfade();

		if (read?.isRequested === true)
		{
			this.#applyShellFocus(this.#getShellFocusTarget(read));
		}

		this.#showLoadError();
	}

	// The failure event carries only the request config: the frame puts the grid id into the address and
	// the id of its instance into a header.
	#isOwnGridRequest(config: ?AjaxRequestConfig): boolean
	{
		if (!Type.isObject(config) || !Type.isStringFilled(config.url))
		{
			return false;
		}

		const instanceId = (Type.isArray(config.headers) ? config.headers : [])
			.find((header) => header?.name === 'X-Ajax-Grid-UID')
			?.value
		;

		return (
			new Uri(config.url).getQueryParam('grid_id') === this.#params.gridId
			&& instanceId === this.#grid.getAjaxId()
		);
	}

	// Row.update and Row.remove of the frame send the row id with an action and leave the table unfaded.
	#isRowRequest(config: AjaxRequestConfig): boolean
	{
		const { data } = config;

		return data instanceof FormData && data.has('id') && data.has('action');
	}

	// BX.Grid.Data.request repeats the filter flag of the request in the address.
	#isFilterRequest(config: AjaxRequestConfig): boolean
	{
		return new Uri(config.url).getQueryParam('apply_filter') === 'Y';
	}

	// The same alert the other components of the module show a failure with; the host node keeps the role and
	// stays in the tree. The phrase goes in as a text node, so a message is never taken for markup, and the
	// whole alert is appended in one go: the node holds either nothing or a complete message.
	#showLoadError(): void
	{
		if (Type.isElementNode(this.#loadErrorNode) && this.#loadErrorNode.textContent === '')
		{
			const message = Tag.render`<span class="ui-alert-message"></span>`;
			message.textContent = Loc.getMessage('TASKS_FLOW_LIST_LOAD_ERROR');

			Dom.append(Tag.render`<div class="ui-alert ui-alert-danger">${message}</div>`, this.#loadErrorNode);
		}
	}

	#hideLoadError(): void
	{
		if (Type.isElementNode(this.#loadErrorNode) && this.#loadErrorNode.textContent !== '')
		{
			Dom.clean(this.#loadErrorNode);
		}
	}

	#isOwnGridEvent(event: BaseEvent): boolean
	{
		const grid = this.#getEventArguments(event)[0];

		return Type.isFunction(grid?.getId) && grid.getId() === this.#params.gridId;
	}

	// BX.onCustomEvent hands the arguments over as compat data, EventEmitter.emit with an array only as data;
	// an event with neither carries nothing to select a grid by.
	#getEventArguments(event: BaseEvent): mixed[]
	{
		const args = event.getCompatData() ?? event.getData();

		return Type.isArrayLike(args) ? args : [];
	}

	#setShellBusy(isBusy: boolean): void
	{
		Dom.attr(this.#shellRegion, 'aria-busy', isBusy ? 'true' : null);
	}

	#isShellBusy(): boolean
	{
		return this.#shellRegion?.getAttribute('aria-busy') === 'true';
	}

	#getShellFocusTarget(read: ShellRead): ?HTMLElement
	{
		const initiator = read.findInitiator();

		return initiator?.isConnected ? initiator : this.#shellRegion;
	}

	#applyShellFocus(target: ?HTMLElement): void
	{
		if (!target || !this.#isFocusLost(document.activeElement))
		{
			return;
		}

		target.focus();

		if (document.activeElement !== target)
		{
			this.#shellRegion?.focus();
		}
	}

	// Focus that stayed on a live control, including the filter search field the foreign filter moves it to,
	// is left alone: only a focus that fell to the document or to the page container is taken back.
	#isFocusLost(active: ?Element): boolean
	{
		return (
			!Type.isElementNode(active)
			|| active === document.body
			|| active === document.documentElement
			|| !active.isConnected
			|| active.matches('[data-focus-root], main')
		);
	}

	// An empty result is announced by the stub branch the server drew: only the server knows an extranet user and
	// a page beyond the new range.
	#resolveShellOutcome(): ?AnnouncementOutcome
	{
		const stub = this.#grid.getContainer().querySelector('.tasks-flow__list-stub');
		if (!Type.isElementNode(stub))
		{
			return { type: 'filterApplied', count: this.#getDrawnFlowCount() };
		}

		const branch = stub.dataset.branch;
		if (!EMPTY_OUTCOME_TYPES.has(branch))
		{
			this.#consoleError('announcement', new Error(`unknown stub branch "${branch}"`));

			return null;
		}

		return { type: branch };
	}

	#getDrawnFlowCount(): number
	{
		const totalCounter = this.#grid.getCounterTotal()?.querySelector('.main-grid-panel-content-text');
		if (Type.isElementNode(totalCounter))
		{
			return Text.toInteger(totalCounter.textContent);
		}

		return this.#grid.getRows().getBodyChild().length;
	}

	#announce(outcome: AnnouncementOutcome): void
	{
		try
		{
			LiveAnnouncer.announce(Grid.composeAnnouncement(outcome), 'polite');
		}
		catch (error)
		{
			this.#consoleError('announcement', error);
		}
	}

	#onBeforePull(event): void
	{
		const { pullData: { command, params } } = event.data;

		if (this.#instantPullHandlers[command])
		{
			const flowId = this.#recognizeFlowId(params);

			this.#instantPullHandlers[command].apply(this, [params, flowId]);
		}
	}

	#onPull(event): void
	{
		const { pullData: { command, params }, promises } = event.data;

		if (Object.keys(this.#delayedPullFlowHandlers).includes(command))
		{
			const flowId = this.#recognizeFlowId(params);

			if (flowId)
			{
				promises.push(
					Promise.resolve({
						data: {
							id: flowId,
							action: command,
							actionParams: params,
						},
					}),
				);
			}
		}

		if (Object.keys(this.#delayedPullTasksHandlers).includes(command))
		{
			const taskId = this.#recognizeTaskId(params);

			if (taskId)
			{
				promises.push(
					Promise.resolve({
						data: {
							id: taskId,
							action: command,
							actionParams: params,
						},
					}),
				);
			}
		}
	}

	#onBeforeQueueExecute(items: Array<PullItem>): Promise
	{
		return Promise.resolve();
	}

	async #onQueueExecute(items: Array<PullItem>): Promise
	{
		const flowItems = this.#identifyFlowItems(items);
		const taskItems = this.#identifyTaskItems(items);

		if (taskItems.length === 0)
		{
			await this.#executeQueueAnimation(flowItems);

			return this.#executeQueue(flowItems, this.#delayedPullFlowHandlers);
		}

		let mapIds: {} = await this.#getMapIds(this.#getEntityIds(taskItems));
		const taskRemoveItem = this.#findTaskRemoveAction(taskItems);
		if (taskRemoveItem)
		{
			mapIds = this.#addTaskRemoveItemToMap(taskRemoveItem, mapIds);
		}

		const convertedTaskItems = this.#convertTaskItems(taskItems, mapIds);

		const taskAddItem = this.#findTaskAddAction(convertedTaskItems);
		if (taskAddItem && this.#isCurrentUserCreatorOfTheTask(taskAddItem))
		{
			const { data: { id } } = taskAddItem;

			this.#rowIdForMyTasksAhaMoment = id;
		}

		const allItems = [...flowItems, ...convertedTaskItems];

		await this.#executeQueueAnimation(allItems);

		return this.#executeQueue(
			this.#uniqueItems(allItems),
			{ ...this.#delayedPullFlowHandlers, ...this.#delayedPullTasksHandlers },
		);
	}

	async #executeQueueAnimation(items: Array<PullItem>): Promise
	{
		const processItemAnimation = async () => {
			for (const item of items)
			{
				// eslint-disable-next-line no-await-in-loop
				await this.#processItemAnimation(item);
			}
		};

		await processItemAnimation();

		return Promise.resolve();
	}

	#processItemAnimation(item: PullItem)
	{
		const { data: { action, actionParams, id } } = item;

		return new Promise((resolve, reject) => {
			if (
				action === 'flow_update'
				&& ('activity' in actionParams)
				&& this.#isRowExist(id)
			)
			{
				if (this.#isFirstPage() && !this.#isFirstRow(id))
				{
					// eslint-disable-next-line promise/catch-or-return
					this.#moveRowToFirstPosition(id).then(() => {
						(new QueueAnimation(this.#grid, actionParams))
							.start()
							.then(() => resolve())
							.catch(() => resolve())
						;
					});
				}
				else
				{
					(new QueueAnimation(this.#grid, actionParams))
						.start()
						.then(() => resolve())
						.catch(() => resolve())
					;
				}
			}
			else
			{
				resolve();
			}
		});
	}

	#getMapIds(taskIds: Array): Promise
	{
		return new Promise((resolve) => {
			// eslint-disable-next-line promise/catch-or-return
			ajax.runComponentAction(
				'bitrix:tasks.flow.list',
				'getMapIds',
				{
					mode: 'class',
					data: { taskIds },
				},
			)
				.then((response: AjaxResponse) => {
					resolve(Type.isArray(response.data) ? {} : response.data);
				})
				.catch((error: AjaxError) => {
					this.#consoleError('getMapIds', error);
				})
			;
		});
	}

	#onReload(event) {}

	#executeQueue(items: Array<PullItem>, handlers: {}): Promise
	{
		return new Promise((resolve, reject) => {
			items.forEach((item: PullItem) => {
				const { data: { action, actionParams, id } } = item;

				if (handlers[action])
				{
					handlers[action].apply(
						this,
						[actionParams, id],
					);
				}
			});

			resolve();
		});
	}

	#commentReadAll(): void
	{
		this.#reload();
	}

	#onFlowAdd(data, flowId: number): void
	{
		if (this.#isRowExist(flowId))
		{
			return;
		}

		if (this.#isFirstPage())
		{
			this.#addedFlowId = flowId;

			this.#reload();
		}
	}

	#onFlowUpdate(data, flowId: number): void
	{
		if (!this.#isRowExist(flowId))
		{
			return;
		}

		this.#updateRow(flowId, 'update');
	}

	#onFlowPinned(data, flowId: number): void
	{
		if (!this.#isRowExist(flowId))
		{
			return;
		}

		this.#updateRow(flowId);
	}

	#onFlowDelete(data, flowId: number): void
	{
		if (!this.#isRowExist(flowId))
		{
			return;
		}

		this.#removeRow(flowId);
	}

	#afterRowUpdated(id, data, grid, response)
	{
		if (this.#rowIdForMyTasksAhaMoment)
		{
			if (this.#clueMyTasks && this.#clueMyTasks.isShown())
			{
				const bindElement = this.#getBindElementForAhaOnCell(
					this.#rowIdForMyTasksAhaMoment,
					'MY_TASKS',
					'.tasks-flow__list-my-tasks span',
				);

				if (bindElement)
				{
					this.#clueMyTasks.adjustPosition(bindElement);
				}
				else
				{
					this.#clueMyTasks.close();
				}
			}

			if (
				this.#params.isAhaShownOnMyTasksColumn === false
				&& this.#clueMyTasks === null
			)
			{
				this.#showAhaOnMyTasksColumn(this.#rowIdForMyTasksAhaMoment);
			}
		}
	}

	#recognizeFlowId(pullData): number
	{
		if ('FLOW_ID' in pullData)
		{
			return parseInt(pullData.FLOW_ID, 10);
		}

		return 0;
	}

	#recognizeTaskId(pullData): number
	{
		if ('TASK_ID' in pullData)
		{
			return parseInt(pullData.TASK_ID, 10);
		}

		if ('taskId' in pullData)
		{
			return parseInt(pullData.taskId, 10);
		}

		if (
			'entityXmlId' in pullData
			&& pullData.entityXmlId.indexOf('TASK_') === 0
		)
		{
			return parseInt(pullData.entityXmlId.slice(5), 10);
		}

		return 0;
	}

	#getEntityIds(pullItems: Array<PullItem>): Array
	{
		const entityIds = [];

		pullItems.forEach((item: PullItem) => {
			const { data: { id } } = item;
			entityIds.push(id);
		});

		return entityIds;
	}

	#identifyFlowItems(pullItems: Array<PullItem>): Array<PullItem>
	{
		return pullItems.filter((item: PullItem) => {
			const { data: { action } } = item;

			return Object.keys(this.#delayedPullFlowHandlers).includes(action);
		});
	}

	#identifyTaskItems(pullItems: Array<PullItem>): Array<PullItem>
	{
		return pullItems.filter((item: PullItem) => {
			const { data: { action } } = item;

			return Object.keys(this.#delayedPullTasksHandlers).includes(action);
		});
	}

	#convertTaskItems(pullItems: Array<PullItem>, mapIds: {}): Array<PullItem>
	{
		const tasksItems = [];

		// Replace the task id with the flow id.
		pullItems.forEach((item: PullItem) => {
			const { data: { id } } = item;
			if (id in mapIds)
			{
				// eslint-disable-next-line no-param-reassign,unicorn/consistent-destructuring
				item.data.id = mapIds[id];
				tasksItems.push(item);
			}
		});

		return tasksItems;
	}

	#uniqueItems(items: Array<PullItem>): Array<PullItem>
	{
		const uniqueItems = items.reduce((accumulator, currentItem) => {
			if (!accumulator[currentItem.data.id])
			{
				accumulator[currentItem.data.id] = currentItem;
			}

			return accumulator;
		}, {});

		return Object.values(uniqueItems);
	}

	#findTaskAddAction(pullItems: Array<PullItem>): ?PullItem
	{
		return pullItems.find((item: PullItem) => item.data.action === 'task_add');
	}

	#findTaskRemoveAction(pullItems: Array<PullItem>): ?PullItem
	{
		return pullItems.find((item: PullItem) => item.data.action === 'task_remove');
	}

	#addTaskRemoveItemToMap(pullItem: PullItem, mapIds: {}): {}
	{
		// eslint-disable-next-line no-param-reassign
		mapIds[pullItem.data.id] = pullItem.data.actionParams?.FLOW_ID;

		return mapIds;
	}

	#isCurrentUserCreatorOfTheTask(pullItem: PullItem): boolean
	{
		const createdBy = pullItem.data.actionParams?.AFTER?.CREATED_BY;

		return parseInt(createdBy, 10) === parseInt(this.#params.currentUserId, 10);
	}

	#showAhaOnMyTasksColumn(rowId: number)
	{
		const bindElement = this.#getBindElementForAhaOnCell(
			rowId,
			'MY_TASKS',
			'.tasks-flow__list-my-tasks span',
		);

		if (bindElement)
		{
			this.#clueMyTasks = new Clue({
				id: `my_tasks_${this.#params.currentUserId}`,
				autoSave: true,
			});

			this.#clueMyTasks.show(Clue.SPOT.MY_TASKS, bindElement);

			this.#params.isAhaShownOnMyTasksColumn = true;
		}
	}

	#showAhaCopilotAdvice(): void
	{
		if (this.#params.isAhaShownCopilotAdvice)
		{
			return;
		}

		const firstRow: ?BX.Grid.Row = this.#grid.getRows().getBodyChild()[0];

		if (!firstRow)
		{
			return;
		}

		const bindElement = this.#getBindElementForAhaOnCell(
			firstRow.getId(),
			'EFFICIENCY',
			'.tasks-flow__efficiency-copilot-icon-wrapper',
		);

		if (bindElement)
		{
			this.#clueCopilotAdvice = new Clue({
				id: 'flow_copilot_advice',
				autoSave: true,
			});

			this.#clueCopilotAdvice.show(Clue.SPOT.FLOW_COPILOT_ADVICE, bindElement);

			this.#params.isAhaShownCopilotAdvice = true;
		}
	}

	#getBindElementForAhaOnCell(rowId: number, columnId: string, selector: string): ?HTMLElement
	{
		return this.#getCell(rowId, columnId)?.querySelector(selector);
	}

	#consoleError(action: string, error: AjaxError)
	{
		// eslint-disable-next-line no-console
		console.error(`BX.Tasks.Flow.Grid: ${action} error`, error);
	}

	#clearAnalyticsParams(): void
	{
		const uri = new Uri(window.location.href);

		const section = uri.getQueryParam('ta_sec');
		if (section)
		{
			uri.removeQueryParam('ta_cat', 'ta_sec', 'ta_sub', 'ta_el', 'p1', 'p2', 'p3', 'p4', 'p5');

			window.history.replaceState(null, null, uri.toString());
		}
	}

	#activateHint(): void
	{
		BX.UI.Hint.init(this.#grid.getContainer());
	}

	#highlightAddedFlow(): void
	{
		if (this.#addedFlowId !== null && this.#isRowExist(this.#addedFlowId))
		{
			this.#highlightRow(this.#addedFlowId);

			this.#addedFlowId = null;
		}
	}

	#showFlowCreationWizard(): void
	{
		const uri = new Uri(window.location.href);

		const demoFlowId = uri.getQueryParam('demo_flow');
		if (demoFlowId)
		{
			uri.removeQueryParam('demo_flow');

			window.history.replaceState(null, null, uri.toString());

			EditForm.createInstance({
				flowId: demoFlowId,
				demoFlow: 'Y',
				isFeatureTrialable: this.#params.isFeatureTrialable,
			});
		}

		const createFlow = uri.getQueryParam('create_flow');
		if (createFlow)
		{
			uri.removeQueryParam('create_flow');

			window.history.replaceState(null, null, uri.toString());

			EditForm.createInstance({ guideFlow: 'Y', isFeatureTrialable: this.#params.isFeatureTrialable });
		}
	}

	#colorPinnedRows()
	{
		const rows = this.#grid.getRows().getRows();
		rows.forEach((row) => {
			const node = row.getNode();

			if (this.#isPinned(node))
			{
				Dom.addClass(node, 'tasks-flow_list_row_pinned');
			}
			else
			{
				Dom.removeClass(node, 'tasks-flow_list_row_pinned');
			}
		});
	}

	#isPinned(node): boolean
	{
		return Type.isDomNode(
			node.querySelector('.main-grid-cell-content-action-pin.main-grid-cell-content-action-active'),
		);
	}
}
