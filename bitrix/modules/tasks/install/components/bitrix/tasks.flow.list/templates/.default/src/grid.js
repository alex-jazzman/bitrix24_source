import {
	ajax,
	AjaxError,
	AjaxResponse,
	bitrix_sessid as getSessionId,
	Dom,
	Event,
	firstChild,
	Http,
	loadCSS,
	Loc,
	onCustomEvent,
	processHTML,
	Tag,
	Text,
	Type,
	Uri,
} from 'main.core';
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
import { FocusNavigator, InteractivityChecker, LiveAnnouncer, RESTORE_FOCUS_EVENT } from 'ui.a11y';

import { FilterEvent, type ReadInitiatedData } from './filter';
import { QueueAnimation } from './queue-animation/queue-animation';
import { QueueAnimationHelper } from './queue-animation/queue-animation-helper';
import { FlowLimitBridge, type FlowLimitOpeningContext } from './flow-limit-bridge';

type AnnouncementOutcome = {
	type: string,
	count?: number,
	flowName?: string,
};

type AnnouncementPhrase = {
	code: string,
	replacements?: (outcome: AnnouncementOutcome, phrase: string) => { [placeholder: string]: string },
};

// LiveAnnouncer cuts a longer message wherever the limit falls, the outcome included.
const ANNOUNCEMENT_MAX_LENGTH = 160;
const FLOW_PLACEHOLDER = '#FLOW#';
const ELLIPSIS = '…';

// The message keeps its outcome whole: only the name of the flow gives way, ending with an ellipsis.
function fitFlowName(flowName: string, phrase: string): string
{
	const name = flowName.replaceAll(/\s+/g, ' ').trim();
	const occurrences = phrase.split(FLOW_PLACEHOLDER).length - 1;
	const outcomeLength = phrase.length - occurrences * FLOW_PLACEHOLDER.length;
	if (outcomeLength + occurrences * name.length <= ANNOUNCEMENT_MAX_LENGTH)
	{
		return name;
	}

	const budget = Math.floor((ANNOUNCEMENT_MAX_LENGTH - outcomeLength) / occurrences) - ELLIPSIS.length;
	if (occurrences === 0 || budget < 1)
	{
		throw new Error('BX.Tasks.Flow.Grid: the announcement phrase leaves no room for the name of the flow');
	}

	let fitted = '';
	for (const character of name)
	{
		if (fitted.length + character.length > budget)
		{
			break;
		}

		fitted += character;
	}

	return `${fitted.trimEnd()}${ELLIPSIS}`;
}

// One entry per outcome of a shell read or of a row; an outcome without an entry cannot be announced.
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
	// The row the user is on was drawn again with something new.
	rowUpdated: {
		code: 'TASKS_FLOW_LIST_ANNOUNCE_ROW_UPDATED_ARIA',
		replacements: ({ flowName }, phrase) => ({ [FLOW_PLACEHOLDER]: fitFlowName(flowName ?? '', phrase) }),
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
	xhr?: ?XMLHttpRequest,
};

type RowRequest = {
	// Row.update, Row.remove or Grid.reload of the frame: 'update', 'remove' or 'reload'.
	kind: string,
	flowId: ?number,
	action: ?string,
	callback: ?Function,
};

// The operation ends with one outcome: 'success' when its answer was drawn, 'stale' when the answer was dropped
// untouched, 'failure' when the request failed.
type RowOperation = {
	...RowRequest,
	isRead: boolean,
	promise: Promise<string>,
	settle: (outcome: string) => void,
};

type OwnRequest = {
	method: string,
	url: string,
	data: { [field: string]: mixed },
	rowData: mixed,
};

// 'answered' with the raw body, 'failed' or 'cancelled' by a handler of Grid::beforeRequest.
type OwnAnswer = {
	status: string,
	raw?: string,
};

// A request of the frame for the same grid, from Grid::beforeRequest to its confirmed end.
type ForeignRequest = {
	config: ?AjaxRequestConfig,
};

// The logical address of a row control (DTO-ROW-FOCUS): a redrawn row is searched by it, never by the node.
export type RowFocusAddress = {
	gridId: string,
	flowId: number,
	action: string,
	statusId: ?string,
	nextFlowId: ?number,
	previousFlowId: ?number,
};

// The row control an answer of ours took the focus from, held until the answer has its outcome.
type RowFocusIntent = {
	address: RowFocusAddress,
	release: () => void,
};

// An answer of ours that was drawn and is not announced yet: the view it was drawn in, and the row the focus it
// took came from.
type DrawnRowAnswer = {
	viewEpoch: number,
	flowId: ?number,
};

// The order of the requests of the grid; a binding rebuilt over the same grid carries on with it.
type RowUpdates = {
	waiting: Array<RowOperation>,
	current: ?RowOperation,
	viewEpoch: number,
	foreignRequests: Array<ForeignRequest>,
	settledConfigs: WeakSet<AjaxRequestConfig>,
	ownConfigs: WeakSet<AjaxRequestConfig>,
	isStartingOwnRequest: boolean,
	// A reload of ours on its way holds the fade; an ended one whose fade waits for foreign requests owes its removal.
	isFadeHeld: boolean,
	isUnfadeOwed: boolean,
	focusIntent: ?RowFocusIntent,
	isApplyingOwnAnswer: boolean,
	// How many answers of ours were drawn: what the rows show is not read for a foreign read once one of them came.
	ownAnswersDrawn: number,
	drawnAnswer: ?DrawnRowAnswer,
	// What each row a user sees was last drawn with, by flow: a row is announced when it differs from it.
	rowSnapshots: ?Map<number, string>,
};

// The parts of an answer the frame reads through BX.Grid.Data, read here from the answer of a request of ours.
type GridAnswer = {
	getResponse: () => HTMLElement,
	getContainer: () => HTMLElement,
	getHeadRows: () => Array<HTMLElement>,
	getBodyRows: () => Array<HTMLElement>,
	getFootRows: () => Array<HTMLElement>,
	getMoreButton: () => ?HTMLElement,
	getPagination: () => ?HTMLElement,
	getCounterTotal: () => ?HTMLElement,
	getActionPanel: () => ?HTMLElement,
};

// Row.update with this business action removes the flow on the server: it is a change, not a read.
const REMOVE_ACTION = 'remove';

// The controls of ours a focus address names, each in its cell of the frame row. A user meets them in the order of
// the cells, which the settings of the grid decide, so a fallback takes the first of them in the row.
const OWN_ROW_CONTROLS: Array<{ action: string, columnId: string, selector: (flowId: number) => string }> = [
	{
		action: 'create-task',
		columnId: 'CREATE_TASK',
		selector: (flowId) => `#tasks-flow-list-create-task-${flowId}`,
	},
	{
		action: 'owner',
		columnId: 'OWNER_ID',
		selector: () => 'a.tasks-flow__list-owner',
	},
];

// The menu button of the frame row has an address of its own, but a fallback is always a control of ours.
const ROW_MENU_ACTION = 'row-menu';

// The visible name of the flow in its row: the name an announcement of the row speaks.
const FLOW_NAME_SELECTOR = '.tasks-flow__list-name_flow-name';

const ROW_ACTIONS_PHRASE = 'TASKS_FLOW_LIST_ROW_ACTIONS_ARIA';

// A first render keeps the scripts of the cells in place, while an answer of ours runs them apart from the markup:
// their text is not something the row shows.
const UNSHOWN_TEXT_PARENTS: Set<string> = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT']);

// The average time tasks wait in a queue grows with the clock: every read draws it anew with nothing new happening.
// The queue itself is told by its count.
const ELAPSED_TIME_SELECTOR = '.tasks-flow__list-members_info';

// main.ui.grid shows the container of a grid it read with a load animation whose first frame hides the whole grid
// (main-grid-load-animation), and a control whose transition takes in visibility comes back by it a moment later: no
// row and no control is in reach until they end. Nothing waits for them longer than this.
const GRID_SHOWN_WAIT_LIMIT = 500;

// The component wrapper of an ajax answer updates the title and the head scripts of the page in an early script.
// Data.request of the frame mutes that update for the answers of the grid, so a request of ours leaves it out.
const PAGE_DATA_SCRIPT = /\bBX\.ajax\.UpdatePageData\(arAjaxPageData\)/;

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
	#flowLimitBridge: FlowLimitBridge;
	#rowUpdates: RowUpdates = {
		waiting: [],
		current: null,
		viewEpoch: 0,
		foreignRequests: [],
		settledConfigs: new WeakSet(),
		ownConfigs: new WeakSet(),
		isStartingOwnRequest: false,
		isFadeHeld: false,
		isUnfadeOwed: false,
		focusIntent: null,
		isApplyingOwnAnswer: false,
		ownAnswersDrawn: 0,
		drawnAnswer: null,
		rowSnapshots: null,
	};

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
		this.#flowLimitBridge = new FlowLimitBridge({
			code: this.#params.flowLimitCode,
			getPromoter: (config) => FeaturePromotersRegistry.getPromoter(config),
			getSliderManager: () => BX.SidePanel.Instance,
			restoreFocus: (element) => FocusNavigator.restoreFocus(element, { focusVisible: true }),
			isFocusable: (element) => InteractivityChecker.isFocusable(element) && !InteractivityChecker.isDisabled(element),
			getStatusHost: () => this.#shellRegion?.querySelector(':scope > .tasks-flow__list-limit-status') ?? null,
		});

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
		this.#subscribeToForeignRequests();

		this.#clearAnalyticsParams();
		this.#activateHint();
		this.#colorPinnedRows();
		this.#nameRowActions();
		this.#showFlowCreationWizard();

		this.#showAhaCopilotAdvice();

		// The first render is taken as heard; a binding rebuilt over the same grid keeps what was heard before.
		if (this.#rowUpdates.rowSnapshots === null)
		{
			this.#rememberRowSnapshots();
		}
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

		return Loc.getMessage(code, replacements?.(outcome, phrase) ?? null);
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

	showFlowLimit(openingContext?: FlowLimitOpeningContext): void
	{
		if (openingContext?.source === 'toolbar')
		{
			this.#flowLimitBridge.show({
				...openingContext,
				resolveReturnFocus: () => {
					const button = document.getElementById('tasks-flow-add-button');
					if (button && InteractivityChecker.isFocusable(button) && !InteractivityChecker.isDisabled(button))
					{
						return button;
					}

					return this.#shellRegion?.isConnected ? this.#shellRegion : null;
				},
				isOriginAlive: () => (
					Grid.#bindings.get(this.#params.gridId) === this && this.#shellRegion?.isConnected === true
				),
			});

			return;
		}

		this.#flowLimitBridge.show(openingContext);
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

	// The address of the row control a node is: the flow by the row of the frame, the action by the cell the control
	// lives in, the neighbours among the rows a user sees. A node that is no such control of this grid has none.
	captureRowFocus(element: HTMLElement): RowFocusAddress | null
	{
		const rows = this.#getVisibleRows();
		const index = Type.isElementNode(element) ? rows.findIndex((row) => row.getNode().contains(element)) : -1;
		if (index === -1)
		{
			return null;
		}

		const row = rows[index];
		const flowId = this.#readFlowId(row);
		const action = [...OWN_ROW_CONTROLS.map((control) => control.action), ROW_MENU_ACTION]
			.find((candidate) => this.#findRowControl(row, flowId, candidate)?.contains(element) === true)
		;
		if (action === undefined)
		{
			return null;
		}

		return {
			gridId: this.#params.gridId,
			flowId,
			action,
			statusId: null,
			nextFlowId: index + 1 < rows.length ? this.#readFlowId(rows[index + 1]) : null,
			previousFlowId: index > 0 ? this.#readFlowId(rows[index - 1]) : null,
		};
	}

	// The control of the address in the rows drawn now; failing it, the first control of ours in the row of the
	// address, then in its next row, its previous row and the first row that has one; failing all, the region of the
	// shell. A control out of reach is passed over. Nothing is focused here: the caller owns the moment of the focus.
	resolveRowFocus(address: RowFocusAddress): HTMLElement
	{
		const region = this.#shellRegion ?? this.#grid.getContainer();
		if (!Type.isPlainObject(address) || address.gridId !== this.#params.gridId)
		{
			return region;
		}

		const rows = this.#getVisibleRows();
		const findRow = (flowId: ?number): ?BX.Grid.Row => (
			rows.find((row) => this.#readFlowId(row) === flowId) ?? null
		);
		const row = findRow(address.flowId);
		const exact = row ? this.#findRowControl(row, address.flowId, address.action) : null;
		if (this.#isInReach(exact))
		{
			return exact;
		}

		const candidates = [row, findRow(address.nextFlowId), findRow(address.previousFlowId), ...rows];
		for (const candidate of candidates)
		{
			const control = candidate ? this.#findFirstOwnControl(candidate) : null;
			if (control)
			{
				return control;
			}
		}

		return region;
	}

	// The body rows of the frame a user sees: hidden rows and the template row of the frame have no address.
	#getVisibleRows(): Array<BX.Grid.Row>
	{
		return this.#grid.getRows().getBodyChild().filter((row) => (
			this.#readFlowId(row) !== null && InteractivityChecker.isVisible(row.getNode())
		));
	}

	#readFlowId(row: BX.Grid.Row): ?number
	{
		const flowId = Number(row.getId());

		return Number.isInteger(flowId) && flowId > 0 ? flowId : null;
	}

	#findRowControl(row: BX.Grid.Row, flowId: number, action: string): ?HTMLElement
	{
		if (action === ROW_MENU_ACTION)
		{
			return row.getActionsButton() ?? null;
		}

		const control = OWN_ROW_CONTROLS.find((own) => own.action === action);
		const cell = control ? row.getCellById(control.columnId) : null;

		return Type.isElementNode(cell) ? cell.querySelector(control.selector(flowId)) : null;
	}

	#findFirstOwnControl(row: BX.Grid.Row): ?HTMLElement
	{
		const flowId = this.#readFlowId(row);
		const controls = new Set(
			OWN_ROW_CONTROLS
				.map(({ action }) => this.#findRowControl(row, flowId, action))
				.filter((control) => this.#isInReach(control)),
		);

		return controls.size === 0 ? null : [...row.getNode().querySelectorAll('*')].find((node) => controls.has(node));
	}

	// A control a user reaches: in the document, shown, outside an inert subtree and not disabled.
	#isInReach(control: ?HTMLElement): boolean
	{
		return (
			Type.isElementNode(control)
			&& InteractivityChecker.isFocusable(control)
			&& !InteractivityChecker.isDisabled(control)
		);
	}

	// A control the row offers: drawn in it, outside an inert subtree and not disabled. Unlike its reach, it does not
	// hang on a motion of the frame or a transition of the control that hides it for a moment.
	#isOffered(control: ?HTMLElement): boolean
	{
		return (
			Type.isElementNode(control)
			&& control.isConnected
			&& control.getClientRects().length > 0
			&& control.closest('[inert]') === null
			&& !InteractivityChecker.isDisabled(control)
		);
	}

	#reload(): Promise<string>
	{
		return this.#enqueueRowOperation({ kind: 'reload', flowId: null, action: null, callback: null });
	}

	#updateRow(flowId: number, action: ?string): Promise<string>
	{
		return this.#enqueueRowOperation({
			kind: 'update',
			flowId,
			action,
			callback: this.#afterRowUpdated.bind(this),
		});
	}

	#removeRow(rowId: number): Promise<string>
	{
		return this.#enqueueRowOperation({ kind: 'remove', flowId: rowId, action: null, callback: null });
	}

	// The answer of any request of ours redraws the whole body, its order and the footer, so the requests of the
	// grid go one at a time. A read still waiting for its turn brings what a new read of the same row asks for;
	// a read already on its way may not, and a removal never joins a read.
	#enqueueRowOperation(request: RowRequest): Promise<string>
	{
		const updates = this.#rowUpdates;
		const isRead = request.kind === 'reload' || (request.kind === 'update' && request.action !== REMOVE_ACTION);
		const waitingRead = isRead
			? updates.waiting.find((operation) => (
				operation.isRead
				&& operation.kind === request.kind
				&& operation.flowId === request.flowId
				&& operation.action === request.action
			))
			: null;

		if (waitingRead)
		{
			return waitingRead.promise;
		}

		let settle = null;
		const promise = new Promise((resolve) => {
			settle = resolve;
		});
		updates.waiting.push({ ...request, isRead, promise, settle });

		this.#startNextRowOperation();

		return promise;
	}

	// A request of ours goes only while no other request of ours and no foreign request of the grid is on its way.
	#startNextRowOperation(): void
	{
		const updates = this.#rowUpdates;
		if (updates.current !== null || updates.foreignRequests.length > 0 || updates.waiting.length === 0)
		{
			return;
		}

		const operation = updates.waiting.shift();
		updates.current = operation;

		// eslint-disable-next-line promise/catch-or-return
		this.#runRowOperation(operation)
			.then((outcome: string) => this.#settleWhenShown(outcome))
			.catch((error) => {
				this.#consoleError('row update', error);

				return 'failure';
			})
			.then((outcome: string) => {
				updates.current = null;
				const binding = this.#getLiveBinding();
				const focusedFlowId = updates.focusIntent?.address.flowId ?? null;
				binding.#settleRowFocus(outcome);
				binding.#settleRowAnnouncement(outcome, focusedFlowId);
				operation.settle(outcome);

				binding.#startNextRowOperation();
			});
	}

	// The focus an answer gives back and its announcement read the rows it drew: a drawn answer ends once the frame
	// shows them. The operation stays the current one meanwhile, so the next request of ours waits for that end.
	#settleWhenShown(outcome: string): string | Promise<string>
	{
		const shown = outcome === 'success' ? this.#whenGridShown() : null;

		return shown === null ? outcome : shown.then(() => outcome);
	}

	// The end of the animations that have one in the grid container and in the nodes it holds, the load animation of
	// the frame among them, or of the limit, whichever comes first; null while none runs. The end of the load
	// animation starts the transitions of the controls it shows again, so the grid is looked at anew after each end.
	#whenGridShown(): ?Promise<void>
	{
		const animations = this.#readEndingAnimations();
		if (animations.length === 0)
		{
			return null;
		}

		let limit = null;
		let isLimitReached = false;
		const waitForEnd = (running: Array<Animation>): Promise<void> => (
			Promise.allSettled(running.map(({ finished }) => finished)).then(() => {
				const started = isLimitReached ? [] : this.#readEndingAnimations();

				return started.length === 0 ? undefined : waitForEnd(started);
			})
		);

		return Promise
			.race([
				waitForEnd(animations),
				new Promise((resolve) => {
					limit = setTimeout(() => {
						isLimitReached = true;
						resolve();
					}, GRID_SHOWN_WAIT_LIMIT);
				}),
			])
			.then(() => clearTimeout(limit))
		;
	}

	#readEndingAnimations(): Array<Animation>
	{
		const container = this.#grid.getContainer();
		if (!Type.isElementNode(container) || !Type.isFunction(container.getAnimations))
		{
			return [];
		}

		return container.getAnimations({ subtree: true }).filter((animation) => (
			animation.playState === 'running'
			&& Number.isFinite(animation.effect?.getComputedTiming().endTime)
		));
	}

	// The binding the page holds now: a rebuilt one carries on with the operations of the binding it replaced.
	#getLiveBinding(): Grid
	{
		const live = Grid.#bindings.get(this.#params.gridId);

		return live?.#rowUpdates === this.#rowUpdates ? live : this;
	}

	#runRowOperation(operation: RowOperation): Promise<string>
	{
		return new Promise((resolve) => {
			const row: ?BX.Grid.Row = operation.kind === 'reload' ? null : this.#getRowById(operation.flowId);

			// Grid.updateRow and Grid.removeRow send nothing for a row the grid no longer draws. A confirmed removal
			// of the flow changes the data, not only the view, so it goes even when its row left the view meanwhile.
			if (operation.kind !== 'reload' && !row && !this.#isFlowRemoval(operation))
			{
				resolve('stale');

				return;
			}

			const viewEpoch = this.#rowUpdates.viewEpoch;
			const request = this.#composeOwnRequest(operation, row);

			this.#holdOwnLoading(operation, row);
			this.#sendOwnRequest(request, (answer: OwnAnswer) => {
				this.#takeOwnAnswer({ operation, row, request, viewEpoch, answer, resolve });
			});
		});
	}

	#isFlowRemoval(operation: RowOperation): boolean
	{
		return operation.kind === 'update' && operation.action === REMOVE_ACTION;
	}

	// The fields Row.update, Row.remove and Grid.reload send, read at the moment the request goes. A removal whose
	// row left the view sends the flow alone: the component reads only the id and the action of it.
	#composeOwnRequest(operation: RowOperation, row: ?BX.Grid.Row): OwnRequest
	{
		if (operation.kind === 'reload')
		{
			return { method: 'GET', url: this.#params.currentUrl, data: {}, rowData: null };
		}

		const isUpdate = operation.kind === 'update';
		const rowData = isUpdate ? { action: operation.action, currentPage: this.#grid.getCurrentPage() } : '';
		const action = this.#grid.getUserOptions().getAction(isUpdate ? 'GRID_UPDATE_ROW' : 'GRID_DELETE_ROW');

		return {
			method: 'POST',
			url: isUpdate ? this.#params.currentUrl : '',
			data: (
				row
					? { id: row.getId(), parentId: row.getParentId(), action, depth: row.getDepth(), data: rowData }
					: { id: String(operation.flowId), action, data: rowData }
			),
			rowData,
		};
	}

	#holdOwnLoading(operation: RowOperation, row: ?BX.Grid.Row): void
	{
		if (operation.kind === 'reload')
		{
			this.#rowUpdates.isFadeHeld = true;
			this.#grid.tableFade();
		}
		else
		{
			row?.stateLoad();
		}
	}

	// A fade of ours is removed only while no foreign request is on its way: such a request owns the fade it
	// may have set, and the fade of ours left for it goes once the last of them ends.
	#releaseOwnLoading(operation: RowOperation, row: ?BX.Grid.Row): void
	{
		this.#grid.enableCheckAllCheckboxes();

		if (operation.kind !== 'reload')
		{
			row?.stateUnload();

			return;
		}

		this.#rowUpdates.isFadeHeld = false;
		if (this.#rowUpdates.foreignRequests.length > 0)
		{
			this.#rowUpdates.isUnfadeOwed = true;

			return;
		}

		this.#unfadeOwnRead();
	}

	#unfadeOwnRead(): void
	{
		const table = this.#grid.getTable();
		if (Type.isElementNode(table) && Dom.hasClass(table, this.#grid.settings.get('classTableFade')))
		{
			this.#grid.tableUnfade();
		}
	}

	// Data.request of the frame with the raw answer of the transport: the same Grid::beforeRequest with its cancel
	// and its changes, the same address, fields and headers. Nothing of the answer is parsed or run on the way, so
	// its turn is checked first.
	#sendOwnRequest(request: OwnRequest, onAnswer: (answer: OwnAnswer) => void): void
	{
		const grid = this.#grid;
		const updates = this.#rowUpdates;
		const { data } = request;
		const eventArgs = { gridId: grid.getId(), url: request.url, method: request.method, data };

		grid.disableCheckAllCheckboxes();
		updates.isStartingOwnRequest = true;
		try
		{
			onCustomEvent(window, 'Grid::beforeRequest', [grid.getData(), eventArgs]);
		}
		finally
		{
			updates.isStartingOwnRequest = false;
		}

		if (eventArgs.cancelRequest === true)
		{
			onAnswer({ status: 'cancelled' });

			return;
		}

		const { Utils } = BX.Grid;
		let url = Type.isStringFilled(eventArgs.url) ? eventArgs.url : grid.baseUrl;
		url = Utils.addUrlParams(url, { sessid: getSessionId(), internal: 'true', grid_id: grid.getId() });
		url = (
			data.apply_filter === 'Y'
				? Utils.addUrlParams(url, { apply_filter: 'Y' })
				: BX.util.remove_url_param(url, 'apply_filter')
		);
		url = (
			data.clear_nav === 'Y'
				? Utils.addUrlParams(url, { clear_nav: 'Y' })
				: BX.util.remove_url_param(url, 'clear_nav')
		);
		url = Utils.addUrlParams(url, { grid_action: 'showpage' });

		const formData = Http.Data.convertObjectToFormData(eventArgs.data);
		const config = {
			url: Utils.ajaxUrl(url, grid.getAjaxId()),
			data: formData,
			method: eventArgs.method,
			dataType: 'html',
			headers: [
				{ name: 'X-Ajax-Grid-UID', value: grid.getAjaxId() },
				{ name: 'X-Ajax-Grid-Req', value: JSON.stringify({ action: 'showpage' }) },
			],
			processData: false,
			scriptsRunFirst: false,
			start: false,
			preparePost: false,
			onsuccess: (raw: string) => onAnswer({ status: 'answered', raw }),
			onfailure: () => onAnswer({ status: 'failed' }),
		};

		updates.ownConfigs.add(config);
		ajax(config).send(formData);
	}

	// Runs inside the callback of the transport: an accepted answer is drawn before the transport reports it, and
	// its late scripts run after that report, the order Data.request gives the answers of the grid.
	#takeOwnAnswer({ operation, row, request, viewEpoch, answer, resolve }): void
	{
		const isActual = this.#isViewActual(viewEpoch);
		const fail = () => {
			this.#getLiveBinding().#failOwnOperation(operation, row);
			resolve('failure');
		};

		if (answer.status !== 'answered' || !isActual)
		{
			if (answer.status === 'failed' && isActual)
			{
				fail();

				return;
			}

			this.#releaseOwnLoading(operation, row);
			resolve('stale');

			return;
		}

		// An error of the component comes as JSON with messages, a lost session or an empty body carries no grid:
		// none of them gets to the markup parser or to the scripts.
		if (!this.#isOwnGridAnswer(answer.raw))
		{
			fail();

			return;
		}

		const parsed = processHTML(answer.raw, false);
		const container = Dom.create('div', { html: parsed.HTML }).querySelector(`#${this.#grid.getContainerId()}`);
		if (!Type.isElementNode(container))
		{
			fail();

			return;
		}

		const scripts = parsed.SCRIPT.filter((script) => !(script.isInternal && PAGE_DATA_SCRIPT.test(script.JS)));
		if (parsed.STYLE.length > 0)
		{
			loadCSS(parsed.STYLE);
		}

		ajax.processScripts(scripts, true);

		if (!this.#isViewActual(viewEpoch))
		{
			this.#releaseOwnLoading(operation, row);
			resolve('stale');

			return;
		}

		this.#holdRowFocus();

		const updates = this.#rowUpdates;
		updates.isApplyingOwnAnswer = true;
		updates.ownAnswersDrawn += 1;
		try
		{
			this.#applyOwnAnswer(operation, row, request, this.#readGridAnswer(container));
		}
		catch (error)
		{
			this.#consoleError('row update', error);
			fail();

			return;
		}
		finally
		{
			updates.isApplyingOwnAnswer = false;
		}

		queueMicrotask(() => {
			ajax.processScripts(scripts, false, () => {
				const gridContainer = this.#grid.getContainer();

				resolve(Type.isElementNode(gridContainer) && gridContainer.isConnected ? 'success' : 'stale');
			});
		});
	}

	// A newer foreign request of the grid, started or still on its way, makes our answer obsolete.
	#isViewActual(viewEpoch: number): boolean
	{
		return this.#rowUpdates.viewEpoch === viewEpoch && this.#rowUpdates.foreignRequests.length === 0;
	}

	#isOwnGridAnswer(raw: ?string): boolean
	{
		return Type.isStringFilled(raw) && raw.includes(`id="${this.#grid.getContainerId()}"`);
	}

	// The getters of BX.Grid.Data over the container of an answer of ours.
	#readGridAnswer(container: HTMLElement): GridAnswer
	{
		const { settings } = this.#grid;
		const { Utils } = BX.Grid;
		const first = (className: string): ?HTMLElement => Utils.getByClass(container, settings.get(className), true);
		const all = (className: string): Array<HTMLElement> => Utils.getByClass(container, settings.get(className));

		return {
			getResponse: () => container,
			getContainer: () => (
				Dom.hasClass(container, settings.get('classContainer')) ? container : first('classContainer')
			),
			getHeadRows: () => all('classHeadRow'),
			getBodyRows: () => all('classBodyRow'),
			getFootRows: () => all('classFootRow'),
			getMoreButton: () => first('classMoreButton'),
			getPagination: () => {
				const pagination = first('classPagination');

				return Type.isDomNode(pagination) ? firstChild(pagination) : pagination;
			},
			getCounterTotal: () => Utils.getBySelector(
				container,
				`.${settings.get('classCounterTotal')} .${settings.get('classPanelCellContent')}`,
				true,
			),
			getActionPanel: () => first('classActionPanel'),
		};
	}

	// Row.update, Row.remove and Grid.reloadTable of the frame, step by step, with their events and callback.
	#applyOwnAnswer(operation: RowOperation, row: ?BX.Grid.Row, request: OwnRequest, answer: GridAnswer): void
	{
		const grid = this.#grid;
		grid.enableCheckAllCheckboxes();

		if (operation.kind === 'reload')
		{
			this.#applyOwnReload(answer);

			return;
		}

		const updater = grid.getUpdater();
		const bodyRows = answer.getBodyRows();
		updater.updateBodyRows(bodyRows);
		row?.stateUnload();
		grid.getRows().reset();
		this.#nameRowActions();
		updater.updateFootRows(answer.getFootRows());
		updater.updatePagination(answer.getPagination());
		updater.updateMoreButton(answer.getMoreButton());
		updater.updateCounterTotal(answer.getCounterTotal());
		grid.bindOnRowEvents();
		grid.adjustEmptyTable(bodyRows);

		grid.bindOnMoreButtonEvents();
		grid.bindOnClickPaginationLinks();
		grid.updateCounterDisplayed();
		grid.updateCounterSelected();
		this.#reinitSortable();

		const { id } = request.data;
		const data = request.rowData;
		const eventName = operation.kind === 'update' ? 'Grid::rowUpdated' : 'Grid::rowRemoved';
		onCustomEvent(window, eventName, [{ id, data, grid, response: answer }]);
		onCustomEvent(window, 'Grid::updated', [grid]);

		if (Type.isFunction(operation.callback))
		{
			operation.callback({ id, data, grid, response: answer });
		}
	}

	#applyOwnReload(answer: GridAnswer): void
	{
		const grid = this.#grid;
		const updater = grid.getUpdater();

		onCustomEvent(window, 'BX.Main.Grid:onBeforeReload', [grid]);
		grid.getRows().reset();
		const bodyRows = answer.getBodyRows();

		updater.updateContainer(answer.getContainer());
		if (Type.isFunction(updater.updateSettingsWindow))
		{
			updater.updateSettingsWindow(answer.getContainer());
		}
		updater.updateHeadRows(answer.getHeadRows());
		updater.updateBodyRows(bodyRows);
		this.#nameRowActions();
		updater.updateFootRows(answer.getFootRows());
		updater.updatePagination(answer.getPagination());
		updater.updateMoreButton(answer.getMoreButton());
		updater.updateCounterTotal(answer.getCounterTotal());

		grid.adjustEmptyTable(bodyRows);
		grid.bindOnRowEvents();
		grid.bindOnMoreButtonEvents();
		grid.bindOnClickPaginationLinks();
		grid.bindOnClickHeader();
		grid.bindOnCheckAll();
		grid.updateCounterDisplayed();
		grid.updateCounterSelected();
		grid.disableActionsPanel();
		grid.disableForAllCounter();

		if (grid.getParam('SHOW_ACTION_PANEL'))
		{
			updater.updateGroupActions(answer.getActionPanel());
		}

		this.#reinitSortable();
		this.#rowUpdates.isFadeHeld = false;
		grid.tableUnfade();

		onCustomEvent(window, 'Grid::updated', [grid]);

		if (grid.getParam('ALLOW_PIN_HEADER'))
		{
			// eslint-disable-next-line no-underscore-dangle
			grid.getPinHeader()._onGridUpdate();
		}
	}

	#reinitSortable(): void
	{
		if (this.#grid.getParam('ALLOW_COLUMNS_SORT'))
		{
			this.#grid.colsSortable.reinit();
		}

		if (this.#grid.getParam('ALLOW_ROWS_SORT'))
		{
			this.#grid.rowsSortable.reinit();
		}
	}

	// The failure of a request of ours goes to the visible message of a failed read of the shell, released in the
	// same order: the busy state, then the fade of a read of ours, then the message. Nothing is announced.
	#failOwnOperation(operation: RowOperation, row: ?BX.Grid.Row): void
	{
		if (operation.kind === 'reload')
		{
			this.#setShellBusy(false);
		}

		this.#releaseOwnLoading(operation, row);
		this.#showLoadError();
	}

	// An answer of ours redraws the whole body, so the control the user is on goes whatever row was read: its address
	// is taken right before the body goes. Until the answer has its outcome the focus it takes has one owner, and the
	// platform restoration of a lost focus, which would put it on another control first, is turned down meanwhile.
	#holdRowFocus(): void
	{
		const updates = this.#rowUpdates;
		updates.focusIntent?.release();
		updates.focusIntent = null;

		const address = this.captureRowFocus(document.activeElement);
		if (address === null)
		{
			return;
		}

		const turnDownPlatformRestore = (event: CustomEvent): void => {
			if (this.#isFocusLost(document.activeElement))
			{
				event.preventDefault();
			}
		};
		Event.bind(document, RESTORE_FOCUS_EVENT, turnDownPlatformRestore, true);

		updates.focusIntent = {
			address,
			release: () => Event.unbind(document, RESTORE_FOCUS_EVENT, turnDownPlatformRestore, true),
		};
	}

	// The focus goes back only once the answer is drawn, and only while nothing holds it: a control, a field or
	// a window the user went to meanwhile keeps it, and the surface that holds it decides where it goes later.
	#settleRowFocus(outcome: string): void
	{
		const intent = this.#rowUpdates.focusIntent;
		if (!intent)
		{
			return;
		}

		this.#rowUpdates.focusIntent = null;
		intent.release();

		if (outcome === 'success')
		{
			this.#applyShellFocus(this.resolveRowFocus(intent.address));
		}
	}

	// A row speaks only for the row the user is on, once an answer that changed it is drawn and the focus is back in
	// it. Answers that follow one another speak once, by the last of them, of the state they left; a failure speaks
	// through its visible message alone, and an answer a foreign read overtook leaves the rows to that read.
	#settleRowAnnouncement(outcome: string, focusedFlowId: ?number): void
	{
		const updates = this.#rowUpdates;
		if (outcome === 'success')
		{
			updates.drawnAnswer = { viewEpoch: updates.viewEpoch, flowId: focusedFlowId };
		}

		const drawn = updates.drawnAnswer;
		if (drawn === null || updates.waiting.length > 0)
		{
			return;
		}

		updates.drawnAnswer = null;
		if (outcome === 'failure' || !this.#isViewActual(drawn.viewEpoch))
		{
			return;
		}

		this.#announceFocusedRow(drawn.flowId);
		this.#rememberRowSnapshots();
	}

	// A row that shows what it was last drawn with is not announced, however late an echo of the same state comes; a
	// row that came back to an earlier state is, as any other change.
	#announceFocusedRow(flowId: ?number): void
	{
		const row = this.#getVisibleRows().find((candidate) => this.#readFlowId(candidate) === flowId);
		if (!row || !row.getNode().contains(document.activeElement))
		{
			return;
		}

		const heard = this.#rowUpdates.rowSnapshots?.get(flowId);
		const flowName = this.#readFlowName(row);
		if (heard === undefined || heard === this.#readRowSnapshot(row) || flowName === '')
		{
			return;
		}

		try
		{
			// Two changes in a row may read the same: each is a message of its own, not a repeat to drop.
			const message = Grid.composeAnnouncement({ type: 'rowUpdated', flowName });
			LiveAnnouncer.announce(message, 'polite', { preserveDuplicates: true });
		}
		catch (error)
		{
			this.#consoleError('announcement', error);
		}
	}

	#rememberRowSnapshots(): void
	{
		this.#rowUpdates.rowSnapshots = new Map(
			this.#getVisibleRows().map((row) => [this.#readFlowId(row), this.#readRowSnapshot(row)]),
		);
	}

	// What a user gets from a row: the name of the flow, which controls of ours it offers, and what its cells say and
	// count. The look of a control, a frame of a motion, the time elapsed and the focus are not part of it.
	#readRowSnapshot(row: BX.Grid.Row): string
	{
		const flowId = this.#readFlowId(row);

		return JSON.stringify({
			name: this.#readFlowName(row),
			actions: OWN_ROW_CONTROLS.map(({ action }) => this.#isOffered(this.#findRowControl(row, flowId, action))),
			cells: [...row.getNode().cells].map((cell) => [
				this.#readShownText(cell, ELAPSED_TIME_SELECTOR),
				...[...cell.querySelectorAll('[data-total]')].map((node) => node.dataset.total),
			]),
		});
	}

	#readFlowName(row: BX.Grid.Row): string
	{
		const name = row.getNode().querySelector(FLOW_NAME_SELECTOR);

		return Type.isElementNode(name) ? this.#readShownText(name) : '';
	}

	#readShownText(node: Element, skippedSelector: ?string = null): string
	{
		const texts = [];
		const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
		for (let text = walker.nextNode(); text !== null; text = walker.nextNode())
		{
			const parent = text.parentElement;
			if (
				!UNSHOWN_TEXT_PARENTS.has(parent?.tagName)
				&& (skippedSelector === null || parent?.closest(skippedSelector) === null)
			)
			{
				texts.push(text.data);
			}
		}

		return texts.join(' ').replaceAll(/\s+/g, ' ').trim();
	}

	// A foreign read draws rows the shell or the frame speaks of: what it drew is taken as heard, read once the frame
	// shows the rows. An answer of ours drawn before that reads them itself when it ends.
	#onRowsRedrawn(event: BaseEvent): void
	{
		const updates = this.#rowUpdates;
		if (!this.#isOwnGridEvent(event) || updates.isApplyingOwnAnswer)
		{
			return;
		}

		const shown = this.#whenGridShown();
		if (shown === null)
		{
			this.#rememberRowSnapshots();

			return;
		}

		const ownAnswersDrawn = updates.ownAnswersDrawn;
		// eslint-disable-next-line promise/catch-or-return
		shown.then(() => {
			if (updates.ownAnswersDrawn === ownAnswersDrawn)
			{
				this.#getLiveBinding().#rememberRowSnapshots();
			}
		});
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

			this.#keepFocusInMovedRow(inputRow, () => {
				// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-dom-methods
				this.#grid.getRows().insertBefore(rowId, firstRow.getId());
			});

			// eslint-disable-next-line promise/catch-or-return
			this.#highlightRow(rowId).then(() => {
				resolve();
			});
		});
	}

	// The frame moves the row node itself, and a node taken out of the document drops the focus it holds. The element
	// the user is on takes it back in its new place at once: the focus does not wait on the body for the read of the
	// row, and the platform restoration of a lost focus finds nothing to give back.
	#keepFocusInMovedRow(row: BX.Grid.Row, move: () => void): void
	{
		const active = document.activeElement;
		const focused = row.getNode().contains(active) ? active : null;

		move();

		if (focused?.isConnected)
		{
			this.#applyShellFocus(focused);
		}
	}

	async #highlightRow(rowId: number): Promise
	{
		const rowNode: ?HTMLElement = this.#getRowById(rowId)?.getNode();
		if (!Type.isElementNode(rowNode))
		{
			return;
		}

		Dom.addClass(rowNode, 'tasks-flow__list-flow-highlighted');
		await QueueAnimationHelper.waitForMotionEnd(rowNode, 'animationend');
		Dom.removeClass(rowNode, 'tasks-flow__list-flow-highlighted');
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
	// is moved once, however many times the page built its bindings. A binding rebuilt over the same instance of
	// the grid, as a script of an answer may do it, carries on with what the previous one had going: the requests
	// of the grid in their order, the foreign requests on their way, the focus an answer of ours took from a row with
	// its address, the drawn answer still to be announced with what the rows were last drawn with, and the read of
	// the shell.
	#takePlaceOfPreviousBinding(): void
	{
		const previous = Grid.#bindings.get(this.#params.gridId);
		if (previous && previous.#grid === this.#grid)
		{
			this.#rowUpdates = previous.#rowUpdates;
			this.#shellRead = previous.#shellRead;
			this.#pendingFilterRequests = previous.#pendingFilterRequests;
		}

		previous?.#flowLimitBridge.dispose();
		previous?.#unsubscribeFromEvents();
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
			this.#nameRowActions();
		});
		this.#subscribe('Grid::updated', this.#onRowsRedrawn.bind(this));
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
		if (
			!this.#isOwnGridRequest(config)
			|| this.#isRowRequest(config)
			|| this.#rowUpdates.ownConfigs.has(config)
		)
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

	// Every request of the frame for the grid redraws what an answer of ours would. From its Grid::beforeRequest to
	// its confirmed end no request of ours goes, and the one already on its way becomes obsolete. Only the transport
	// confirms the end: the success finish or the failure of that very request. A request the transport got no answer
	// to, status 0, ends the same way: BX.ajax has closed it by then and nothing of it comes later. An end only
	// releases the barrier and is no outcome of a request of ours. A request whose end never comes keeps the barrier
	// until the page is left.
	#subscribeToForeignRequests(): void
	{
		this.#subscribe('Grid::beforeRequest', this.#onForeignRequestStart.bind(this));
		this.#subscribe('onAjaxSuccess', this.#onForeignRequestAnswer.bind(this));
		this.#subscribe('onAjaxSuccessFinish', this.#onForeignRequestFinish.bind(this));
		this.#subscribe('onAjaxFailure', this.#onForeignRequestFailure.bind(this));
	}

	#onForeignRequestStart(event: BaseEvent): void
	{
		const updates = this.#rowUpdates;
		const eventArgs = this.#getEventArguments(event)[1];
		if (updates.isStartingOwnRequest || !Type.isObject(eventArgs) || eventArgs.gridId !== this.#params.gridId)
		{
			return;
		}

		const request: ForeignRequest = { config: null };
		updates.foreignRequests.push(request);
		updates.viewEpoch += 1;

		// Data.request reads the cancel once every handler of the event has run.
		queueMicrotask(() => {
			if (eventArgs.cancelRequest === true)
			{
				this.#settleForeignRequest(request);
			}
		});
	}

	// The transport reports the answer before the success finish, so the config is tied to its record here: the finish
	// comes later and ends that very record.
	#onForeignRequestAnswer(event: BaseEvent): void
	{
		const config: ?AjaxRequestConfig = this.#getEventArguments(event)[1];
		const request = this.#findForeignRequest(config, true);
		if (request !== null)
		{
			request.config = config;
		}
	}

	#onForeignRequestFinish(event: BaseEvent): void
	{
		const config: ?AjaxRequestConfig = this.#getEventArguments(event)[0];
		const request = this.#findForeignRequest(config, false);
		if (request !== null)
		{
			this.#rowUpdates.settledConfigs.add(config);
			this.#settleForeignRequest(request);
		}
	}

	#onForeignRequestFailure(event: BaseEvent): void
	{
		const config: ?AjaxRequestConfig = this.#getEventArguments(event)[2];
		const request = this.#findForeignRequest(config, true);
		if (request !== null)
		{
			this.#rowUpdates.settledConfigs.add(config);
			this.#settleForeignRequest(request);
		}
	}

	// A record is found by the config the transport reported for it; an answer or a failure without one takes the
	// earliest record still waiting for its config. Requests of ours, of other grids, and an end reported once
	// already, find nothing.
	#findForeignRequest(config: ?AjaxRequestConfig, canTakeWaiting: boolean): ?ForeignRequest
	{
		const updates = this.#rowUpdates;
		if (
			!this.#isOwnGridRequest(config)
			|| updates.ownConfigs.has(config)
			|| updates.settledConfigs.has(config)
		)
		{
			return null;
		}

		const bound = updates.foreignRequests.find((request) => request.config === config);
		if (bound !== undefined)
		{
			return bound;
		}

		return (canTakeWaiting ? updates.foreignRequests.find((request) => request.config === null) : null) ?? null;
	}

	#settleForeignRequest(request: ForeignRequest): void
	{
		const updates = this.#rowUpdates;
		const index = updates.foreignRequests.indexOf(request);
		if (index === -1)
		{
			return;
		}

		updates.foreignRequests.splice(index, 1);

		// The transport reports the end from inside the handlers of the frame: ours go after them.
		queueMicrotask(() => {
			if (updates.foreignRequests.length > 0)
			{
				return;
			}

			const binding = this.#getLiveBinding();
			if (updates.isUnfadeOwed && !updates.isFadeHeld)
			{
				binding.#unfadeOwnRead();
			}

			updates.isUnfadeOwed = false;
			binding.#startNextRowOperation();
		});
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

	// A failed motion does not stop the queue: the read of the row that follows draws the row anyway.
	async #processItemAnimation(item: PullItem): Promise
	{
		const { data: { action, actionParams, id } } = item;

		if (
			action !== 'flow_update'
			|| !('activity' in actionParams)
			|| !this.#isRowExist(id)
		)
		{
			return;
		}

		try
		{
			if (this.#isFirstPage() && !this.#isFirstRow(id))
			{
				await this.#moveRowToFirstPosition(id);
			}

			await (new QueueAnimation(this.#grid, actionParams)).start();
		}
		catch
		{
			// The row is read again right after the motion.
		}
	}

	// A failure rejects, so the batch of the queue ends instead of waiting forever; the queue manager decides
	// whether the batch is tried again.
	#getMapIds(taskIds: Array): Promise
	{
		return ajax.runComponentAction(
			'bitrix:tasks.flow.list',
			'getMapIds',
			{
				mode: 'class',
				data: { taskIds },
			},
		)
			.then((response: AjaxResponse) => (Type.isArray(response.data) ? {} : response.data))
			.catch((error: AjaxError) => {
				this.#consoleError('getMapIds', error);

				throw error;
			})
		;
	}

	#onReload(event) {}

	// The batch ends once every request it started has its outcome: the next batch reads the rows this one drew.
	#executeQueue(items: Array<PullItem>, handlers: {}): Promise
	{
		const operations = items.map((item: PullItem) => {
			const { data: { action, actionParams, id } } = item;

			return handlers[action]?.apply(this, [actionParams, id]);
		});

		return Promise.all(operations).then(() => {});
	}

	#commentReadAll(): Promise<string>
	{
		return this.#reload();
	}

	#onFlowAdd(data, flowId: number): ?Promise<string>
	{
		if (this.#isRowExist(flowId))
		{
			return null;
		}

		if (this.#isFirstPage())
		{
			this.#addedFlowId = flowId;

			return this.#reload();
		}

		return null;
	}

	#onFlowUpdate(data, flowId: number): ?Promise<string>
	{
		if (!this.#isRowExist(flowId))
		{
			return null;
		}

		return this.#updateRow(flowId, 'update');
	}

	#onFlowPinned(data, flowId: number): ?Promise<string>
	{
		if (!this.#isRowExist(flowId))
		{
			return null;
		}

		return this.#updateRow(flowId);
	}

	#onFlowDelete(data, flowId: number): ?Promise<string>
	{
		if (!this.#isRowExist(flowId))
		{
			return null;
		}

		return this.#removeRow(flowId);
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

	// main.ui.grid names the actions button of a row after the title of its default action. A flow row has none, so
	// the button would be read by the id of the row; it is named after its flow on every draw instead.
	#nameRowActions(): void
	{
		if (!Loc.hasMessage(ROW_ACTIONS_PHRASE))
		{
			return;
		}

		const buttonClass = this.#grid.settings.get('classRowActionButton');
		this.#grid.getRows().getBodyChild().forEach((row) => {
			const button = row.getNode().querySelector(`.${buttonClass}`);
			const flowName = this.#readFlowName(row);
			if (!Type.isElementNode(button) || flowName === '')
			{
				return;
			}

			const label = Loc.getMessage(ROW_ACTIONS_PHRASE, { [FLOW_PLACEHOLDER]: flowName });
			if (button.getAttribute('aria-label') !== label)
			{
				Dom.attr(button, 'aria-label', label);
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
