import { Dom, Loc, Type } from 'main.core';
import { type FocusKeeper } from 'biconnector.focus-keeper';

type AnnouncedKind = 'loading' | 'ready' | 'failed';

type StatusAnnouncerOptions = {
	windowMs?: number,
	listLimit?: number,
	announce: (message: string) => void,
};

const MESSAGE_PREFIX = 'BICONNECTOR_SUPERSET_DASHBOARD_GRID_';
const TITLE_MESSAGES: { [AnnouncedKind]: string } = {
	loading: `${MESSAGE_PREFIX}ANNOUNCE_LOADING_ARIA`,
	ready: `${MESSAGE_PREFIX}ANNOUNCE_READY_ARIA`,
	failed: `${MESSAGE_PREFIX}ANNOUNCE_FAILED_ARIA`,
};
const COUNT_MESSAGES: { [AnnouncedKind]: string } = {
	ready: `${MESSAGE_PREFIX}ANNOUNCE_READY_COUNT_ARIA`,
	failed: `${MESSAGE_PREFIX}ANNOUNCE_FAILED_COUNT_ARIA`,
};

/**
 * Gathers the changes of report statuses for a short window and says them as one polite record:
 * a mass push must not flood the screen reader. The caller passes only the rows of the current page.
 */
export class StatusAnnouncer
{
	#windowMs: number;
	#listLimit: number;
	#announce: (message: string) => void;
	#pending: Map<string, { title: string, kind: AnnouncedKind }> = new Map();
	#kindOrder: Array<AnnouncedKind> = [];
	#timerId: ?number = null;
	#restartedIds: Set<string> = new Set();
	#supersetFailed: Map<string, string> = new Map();

	constructor({ windowMs = 1000, listLimit = 3, announce }: StatusAnnouncerOptions)
	{
		this.#windowMs = windowMs;
		this.#listLimit = listLimit;
		this.#announce = Type.isFunction(announce) ? announce : () => {};
	}

	noteRestart(id: number | string, title: string): void
	{
		const key = String(id);
		if (this.#restartedIds.has(key))
		{
			return;
		}

		this.#restartedIds.add(key);
		this.#add(key, title, 'loading');
	}

	noteStatus(id: number | string, title: string, kind: 'ready' | 'failed'): void
	{
		const key = String(id);
		this.#restartedIds.delete(key);
		this.#add(key, title, kind);
	}

	rememberSupersetFailed(id: number | string, title: string): void
	{
		this.#supersetFailed.set(String(id), title);
	}

	noteSupersetRecovered(): void
	{
		const recovered = [...this.#supersetFailed.entries()];
		this.#supersetFailed.clear();
		for (const [key, title] of recovered)
		{
			this.noteStatus(key, title, 'ready');
		}
	}

	#add(key: string, title: string, kind: AnnouncedKind): void
	{
		// A row is said once per record with its latest status. The start of the load is kept apart from it:
		// a retry that fails at once is heard as started and failed, a new start keeps the status said before it.
		if (kind === 'loading')
		{
			this.#pending.set(`loading:${key}`, { title, kind });
		}
		else
		{
			this.#pending.delete(key);
			this.#pending.set(key, { title, kind });
		}

		if (!this.#kindOrder.includes(kind))
		{
			this.#kindOrder.push(kind);
		}

		if (this.#timerId === null)
		{
			this.#timerId = setTimeout(() => this.#flush(), this.#windowMs);
		}
	}

	#flush(): void
	{
		this.#timerId = null;
		const entries = [...this.#pending.values()];
		const kinds = this.#kindOrder;
		this.#pending = new Map();
		this.#kindOrder = [];

		const parts = kinds
			.map((kind) => this.#formatPart(kind, entries.filter((entry) => entry.kind === kind)))
			.filter((part) => Type.isStringFilled(part))
		;

		if (parts.length > 0)
		{
			this.#announce(parts.join('. '));
		}
	}

	#formatPart(kind: AnnouncedKind, entries: Array<{ title: string }>): string
	{
		if (entries.length === 0)
		{
			return '';
		}

		if (entries.length > this.#listLimit && COUNT_MESSAGES[kind])
		{
			return Loc.getMessagePlural(COUNT_MESSAGES[kind], entries.length, {
				'#COUNT#': String(entries.length),
			}) ?? '';
		}

		return Loc.getMessage(TITLE_MESSAGES[kind], {
			'#TITLES#': entries.map((entry) => entry.title).join(', '),
		}) ?? '';
	}
}

export type DashboardStatusController = {
	findDashboardRow(dashboardId: number | string): ?BX.Grid.Row,
	updateDashboardStatus(dashboardId: number | string, status: string, row?: ?BX.Grid.Row): void,
	restartDashboardLoad(dashboardId: number | string): Promise<void>,
	createReloadBtn(dashboardId: number | string, title?: string): HTMLElement,
	onSupersetStatusChange(status: string): void,
	onGridUpdated(): void,
};

type DashboardStatusControllerOptions = {
	grid: BX.Main.grid,
	dashboardManager: { restartDashboardImport: (dashboardId: number) => Promise<Object> },
	focusKeeper: FocusKeeper,
	// From biconnector.focus-keeper through the caller: the test page of a template loads no extensions.
	isFocusLost: () => boolean,
	announcer: StatusAnnouncer,
	getSupersetStatus: () => string,
};

// The statuses of DashboardManager: the test page of the template has no extensions to read them from.
const STATUS_LOAD = 'L';
const STATUS_READY = 'R';
const STATUS_FAILED = 'F';
const STATUS_DRAFT = 'D';
const STATUS_COMPUTED_NOT_LOAD = 'NL';

const DASHBOARD_ROW_TYPE = 'D';
const READY_REDRAW_DELAY_MS = 500;
const STATUS_WRAPPER_SELECTOR = '.dashboard-status-label-wrapper';
const RETRY_BUTTON_CLASS = 'dashboard-status-label-error-btn';
const RETRY_LOADING_CLASS = 'dashboard-status-label-error-btn__loading';
const READY_LABEL_CLASS = 'dashboard-status-label--ready';
const FAILED_LABEL_CLASS = 'ui-label-danger';
const ROLE_SELECTOR_TITLE = '[data-bic-focus-role="title"]';
const ACTIONS_BUTTON_SELECTOR = '.main-grid-row-action-button';
const LABEL_CLASSES = [
	'ui-label-lightgreen',
	'ui-label-default',
	'ui-label-primary',
	'ui-label-danger',
];
const STATUS_LABELS = {
	[STATUS_DRAFT]: { labelClass: 'ui-label-default', messageId: 'STATUS_DRAFT' },
	[STATUS_LOAD]: { labelClass: 'ui-label-primary', messageId: 'STATUS_LOAD' },
	[STATUS_FAILED]: { labelClass: FAILED_LABEL_CLASS, messageId: 'STATUS_FAILED' },
	[STATUS_COMPUTED_NOT_LOAD]: { labelClass: FAILED_LABEL_CLASS, messageId: 'STATUS_NOT_LOAD' },
};
const SUPERSET_STATUSES = {
	LOAD: STATUS_LOAD,
	ERROR: STATUS_COMPUTED_NOT_LOAD,
	LIMIT_EXCEEDED: STATUS_COMPUTED_NOT_LOAD,
};

const getTitle = (row: ?BX.Grid.Row): string => row?.node?.dataset.bicTitle ?? '';

/**
 * A row added on the page, a copy of a report, lacks the attributes the server puts on report rows:
 * the group tells it from a group row with the same id, the title names it in the status announcements.
 */
export const markDashboardRow = (node: HTMLElement, title: string): void => {
	node.setAttribute('data-group-id', DASHBOARD_ROW_TYPE);
	node.setAttribute('data-bic-title', title ?? '');
};

const focusTitle = (row: BX.Grid.Row): void => {
	const target = row.node.querySelector(ROLE_SELECTOR_TITLE) ?? row.node.querySelector(ACTIONS_BUTTON_SELECTOR);
	target?.focus({ preventScroll: true });
};

const getRetryButton = (row: ?BX.Grid.Row): ?HTMLElement => {
	return row?.node?.querySelector(`${STATUS_WRAPPER_SELECTOR} .${RETRY_BUTTON_CLASS}`) ?? null;
};

const paintLabel = (label: HTMLElement, labelClass: string, labelTitle: string): void => {
	Dom.addClass(label, labelClass);
	Dom.removeClass(label, READY_LABEL_CLASS);
	LABEL_CLASSES.forEach((uiStatus: string) => {
		if (uiStatus !== labelClass)
		{
			Dom.removeClass(label, uiStatus);
		}
	});

	const labelText = label.querySelector('span');
	if (labelText)
	{
		labelText.textContent = labelTitle;
	}
};

export const createReloadBtn = (dashboardId: number | string, title: string = ''): HTMLElement => {
	const id = Number.parseInt(dashboardId, 10);
	const button = document.createElement('button');
	button.setAttribute('type', 'button');
	button.setAttribute('id', `restart-dashboard-load-btn-${id}`);
	button.setAttribute('class', RETRY_BUTTON_CLASS);
	button.setAttribute('data-bic-focus-role', 'retry');
	button.setAttribute('aria-label', Loc.getMessage(`${MESSAGE_PREFIX}RETRY_ARIA`, { '#TITLE#': title }) ?? '');
	button.setAttribute('onclick', `BX.BIConnector.SupersetDashboardGridManager.Instance.restartDashboardLoad(${id})`);

	const icon = document.createElement('span');
	icon.setAttribute('class', 'ui-icon-set --refresh-5 dashboard-status-label-error-icon');
	icon.setAttribute('aria-hidden', 'true');
	button.append(icon);

	return button;
};

type ControllerContext = DashboardStatusControllerOptions & { state: { isSupersetRecoveryPending: boolean } };

const findDashboardRow = (context: ControllerContext, dashboardId: number | string): ?BX.Grid.Row => {
	const id = String(dashboardId);

	return context.grid
		.getRows()
		.getRowsByGroupId(DASHBOARD_ROW_TYPE)
		.find((row) => String(row.getId()) === id) ?? null
	;
};

const redrawReadyRow = (context: ControllerContext, dashboardId: number | string): void => {
	const { grid, focusKeeper } = context;
	const id = String(dashboardId);
	const hasGroupWithSameId = grid
		.getRows()
		.getBodyChild()
		.some((row) => String(row.getId()) === id && row.node?.dataset.groupId !== DASHBOARD_ROW_TYPE)
	;

	focusKeeper.snapshot();
	if (hasGroupWithSameId)
	{
		// updateRow() finds the row by its id alone and could redraw the group instead of the report.
		grid.reload();

		return;
	}

	grid.updateRow(dashboardId, null, null, () => {
		focusKeeper.restore('redraw');
	});
};

// A retry button with the focus is replaced in place: the focus goes to the new one, else along the chain.
const replaceRetryButton = (context: ControllerContext, labelWrapper: HTMLElement, newButton: ?HTMLElement): void => {
	const oldButton = labelWrapper.querySelector(`.${RETRY_BUTTON_CLASS}`);
	const hadFocus = Boolean(oldButton?.contains(document.activeElement));
	if (hadFocus)
	{
		context.focusKeeper.snapshot();
	}

	if (oldButton)
	{
		Dom.remove(oldButton);
	}

	if (newButton)
	{
		Dom.append(newButton, labelWrapper);
	}

	if (hadFocus)
	{
		context.focusKeeper.restore('redraw');
	}
};

const updateDashboardStatus = (
	context: ControllerContext,
	dashboardId: number | string,
	status: string,
	row: ?BX.Grid.Row = null,
): void => {
	const { announcer } = context;
	const dashboardRow = row ?? findDashboardRow(context, dashboardId);
	const labelWrapper = dashboardRow?.node?.querySelector(STATUS_WRAPPER_SELECTOR);
	const label = labelWrapper?.querySelector('.dashboard-status-label');
	if (!label)
	{
		return;
	}

	const title = getTitle(dashboardRow);
	if (status === STATUS_READY)
	{
		if (!Dom.hasClass(label, READY_LABEL_CLASS))
		{
			announcer.noteStatus(dashboardId, title, 'ready');
		}

		setTimeout(() => redrawReadyRow(context, dashboardId), READY_REDRAW_DELAY_MS);

		return;
	}

	const statusLabel = context.getSupersetStatus?.() === 'LIMIT_EXCEEDED'
		? STATUS_LABELS[STATUS_COMPUTED_NOT_LOAD]
		: STATUS_LABELS[status]
	;
	if (!statusLabel)
	{
		return;
	}

	if (statusLabel.labelClass === FAILED_LABEL_CLASS && !Dom.hasClass(label, FAILED_LABEL_CLASS))
	{
		announcer.noteStatus(dashboardId, title, 'failed');
	}

	replaceRetryButton(context, labelWrapper, status === STATUS_FAILED ? createReloadBtn(dashboardId, title) : null);
	paintLabel(label, statusLabel.labelClass, Loc.getMessage(`${MESSAGE_PREFIX}${statusLabel.messageId}`));
};

const failRestart = (context: ControllerContext, dashboardId: number | string, fallbackTitle: string): void => {
	const row = findDashboardRow(context, dashboardId);
	const button = getRetryButton(row);
	if (button)
	{
		button.removeAttribute('aria-disabled');
		Dom.removeClass(button, RETRY_LOADING_CLASS);
	}

	if (row && context.isFocusLost())
	{
		focusTitle(row);
	}

	context.announcer.noteStatus(dashboardId, row ? getTitle(row) : fallbackTitle, 'failed');
};

const restartDashboardLoad = (context: ControllerContext, dashboardId: number | string): Promise<void> => {
	const row = findDashboardRow(context, dashboardId);
	const button = getRetryButton(row);
	if (button?.getAttribute('aria-disabled') === 'true')
	{
		return Promise.resolve();
	}

	if (button)
	{
		button.setAttribute('aria-disabled', 'true');
		Dom.addClass(button, RETRY_LOADING_CLASS);
	}

	const title = getTitle(row);
	context.announcer.noteRestart(dashboardId, title);
	if (row && (!button || button.contains(document.activeElement) || context.isFocusLost()))
	{
		focusTitle(row);
	}

	const id = String(dashboardId);
	const onFailure = () => failRestart(context, dashboardId, title);

	return context.dashboardManager
		.restartDashboardImport(Number(dashboardId))
		.then((response) => {
			// The load status comes with the batch event of the manager; here only a refusal matters.
			const restartedIds = response?.data?.restartedDashboardIds;
			if (!Type.isArray(restartedIds) || !restartedIds.some((restartedId) => String(restartedId) === id))
			{
				onFailure();
			}
		})
		.catch(onFailure)
	;
};

const onSupersetStatusChange = (context: ControllerContext, status: string): void => {
	const { grid, focusKeeper, announcer, state } = context;
	if (status === 'READY')
	{
		state.isSupersetRecoveryPending = true;
		focusKeeper.snapshot();
		grid.reload();

		return;
	}

	const dashboardStatus = SUPERSET_STATUSES[status];
	if (!dashboardStatus)
	{
		return;
	}

	for (const row: BX.Grid.Row of grid.getRows().getBodyChild())
	{
		const label = row.node?.querySelector(`${STATUS_WRAPPER_SELECTOR} .dashboard-status-label`);
		if (!label)
		{
			continue;
		}

		if (dashboardStatus === STATUS_COMPUTED_NOT_LOAD && !Dom.hasClass(label, FAILED_LABEL_CLASS))
		{
			announcer.rememberSupersetFailed(row.getId(), getTitle(row));
		}

		updateDashboardStatus(context, row.getId(), dashboardStatus, row);
	}
};

// Every redraw of the own grid: the reports failed by Superset are ready once the grid is drawn again.
const onGridUpdated = (context: ControllerContext): void => {
	if (!context.state.isSupersetRecoveryPending)
	{
		return;
	}

	context.state.isSupersetRecoveryPending = false;
	context.announcer.noteSupersetRecovered();
};

/**
 * Status cells of the report list: the label, the retry button and what the screen reader hears about them.
 * A report row is the pair of its id and the report group: a group may have the same id.
 */
export function createDashboardStatusController(options: DashboardStatusControllerOptions): DashboardStatusController
{
	const context: ControllerContext = { ...options, state: { isSupersetRecoveryPending: false } };

	return {
		findDashboardRow: (dashboardId) => findDashboardRow(context, dashboardId),
		updateDashboardStatus: (dashboardId, status, row = null) => {
			updateDashboardStatus(context, dashboardId, status, row);
		},
		restartDashboardLoad: (dashboardId) => restartDashboardLoad(context, dashboardId),
		createReloadBtn,
		onSupersetStatusChange: (status) => onSupersetStatusChange(context, status),
		onGridUpdated: () => onGridUpdated(context),
	};
}
