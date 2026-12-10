import { Event, Type } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';

import { InputModality } from './input-modality';

type RowTarget = {
	rowId: string,
	groupId?: string,
	role: ?string,
};

type ElementTarget = {
	element: HTMLElement,
};

type FocusTarget = RowTarget | ElementTarget;

type RowKey = {
	rowId: string,
	groupId: string,
};

type FocusDescriptor = {
	rowId?: string,
	groupId?: string,
	role?: ?string,
	element?: HTMLElement,
	neighbours?: Array<RowKey>,
	isExplicit: boolean,
};

type Snapshot = {
	descriptor: FocusDescriptor,
	reason: 'redraw' | 'filter',
};

export type FocusRestoreReason = 'redraw' | 'filter' | 'dialog' | 'slider';

export const ROLE_ACTIONS = 'actions';
// The «+» of the tags is rendered by main.ui.grid without a role of ours, so it is known by its class.
export const ROLE_TAG_ADD = 'tag-add';
const ROLE_RETRY = 'retry';
const ROLE_TITLE = 'title';

// A row is the pair of its id and its group. A report and a group may share an id, so the report list
// keys its rows by both; the rows of datasets and connections have no group attribute, and their id alone
// tells them apart.
const ROW_SELECTOR = 'tr.main-grid-row-body[data-id]';
const ROLE_ATTRIBUTE = 'data-bic-focus-role';
const ACTIONS_BUTTON_SELECTOR = '.main-grid-row-action-button';
// A row added on the client gets a bare span instead of the button; it is not a control and is not a target.
export const TAG_ADD_SELECTOR = 'button.main-grid-tag-add';
const WINDOW_SELECTOR = '.ui-system-dialog, .popup-window';
const SLIDER_OPEN_START_EVENT = 'SidePanel.Slider:onOpenStart';
const SLIDER_CLOSE_COMPLETE_EVENT = 'SidePanel.Slider:onCloseComplete';
// The load animation of the grid lasts 10ms and the transitions of its controls 0.1s: half a second covers both.
const GRID_VISIBILITY_FRAMES = 30;

type DialogFocusOptions = {
	initialFocus?: () => ?HTMLElement,
	getNode?: () => ?HTMLElement,
	opener?: ?HTMLElement,
	shouldRestore?: () => boolean,
};

type FocusKeeperOptions = {
	grid: BX.Main.grid,
	getFilterSearch: () => ?HTMLElement,
	restoreFocusEvent?: string,
};

/**
 * Brings the focus back into a grid of BI Builder after a redraw, a filter, an entry into a group
 * or a window took it away.
 */
export class FocusKeeper
{
	#grid: BX.Main.grid;
	#getFilterSearch: () => ?HTMLElement;
	#target: ?FocusDescriptor = null;
	#snapshot: ?Snapshot = null;
	#isAttached: boolean = false;
	#restoreFocusEvent: ?string;
	#isRestorePending: boolean = false;
	#isWatchingRowMenuSliders: boolean = false;
	#hostSubscriptions: Array<HostSubscription> = [];
	#isPageHideBound: boolean = false;

	/**
	 * The event by which ui.a11y returns a lost focus is passed in by the caller,
	 * so the keeper itself does not depend on ui.a11y.
	 */
	constructor({ grid, getFilterSearch, restoreFocusEvent }: FocusKeeperOptions)
	{
		this.#grid = grid;
		this.#getFilterSearch = Type.isFunction(getFilterSearch) ? getFilterSearch : () => null;
		this.#restoreFocusEvent = Type.isStringFilled(restoreFocusEvent) ? restoreFocusEvent : null;
	}

	attach(): void
	{
		if (this.#isAttached)
		{
			return;
		}

		this.#isAttached = true;
		Event.bind(document, 'focusin', this.#onFocusIn.bind(this));
		if (this.#restoreFocusEvent)
		{
			Event.bind(document, this.#restoreFocusEvent, this.#onPlatformRestore.bind(this), true);
		}

		EventEmitter.subscribe('Grid::updated', this.#onGridUpdated.bind(this));
	}

	/**
	 * An element of a row of the grid is remembered as its row and role: when the row is deleted, the focus
	 * goes to the neighbour instead of the search of the filter.
	 */
	setTarget(target: FocusTarget): void
	{
		if (Type.isDomNode(target?.element))
		{
			const rowTarget = this.#describeElement(target.element);
			this.#target = rowTarget
				? { ...rowTarget, isExplicit: true }
				: { element: target.element, isExplicit: true }
			;

			return;
		}

		if (!Type.isPlainObject(target) || !target.rowId)
		{
			return;
		}

		const key = { rowId: String(target.rowId), groupId: String(target.groupId ?? '') };
		this.#target = {
			...key,
			role: target.role ?? null,
			neighbours: this.#getNeighbours(key),
			isExplicit: true,
		};
	}

	/**
	 * The «...» button of the row is where the focus goes back after the action started from its menu.
	 */
	setRowActionsTarget(rowId: string, groupId: string = ''): void
	{
		this.setTarget({ rowId, groupId, role: ROLE_ACTIONS });
	}

	/**
	 * Remembers where the focus is before the grid redraws: the row and the role under the focus,
	 * or the target of the running action. The reason tells the redraw that follows a filter.
	 */
	snapshot(reason: 'redraw' | 'filter' = 'redraw'): void
	{
		const descriptor = this.#describeActiveElement() ?? this.#refreshTarget();
		this.#snapshot = descriptor ? { descriptor, reason } : null;
	}

	/**
	 * A window or a slider gives no snapshot: the focus goes to the target of the action. A list under an open slider
	 * is left alone, the focus belongs to the slider; the target waits for the slider to close (restoreAfterSlider).
	 */
	restore(reason: FocusRestoreReason, dialogNode: ?HTMLElement = null): boolean
	{
		const isWindowReason = reason === 'dialog' || reason === 'slider';
		const snapshot = isWindowReason ? null : this.#snapshot;
		if (!isWindowReason)
		{
			this.#isRestorePending = false;
			this.#snapshot = null;
		}

		if (!canTakeFocus(reason))
		{
			return false;
		}

		if (!isFocusLost(dialogNode) && !this.#isTakenByFilter(snapshot))
		{
			return false;
		}

		const source = snapshot?.descriptor ?? this.#target;
		const isFilter = reason === 'filter' || snapshot?.reason === 'filter';
		if (!source && !isFilter)
		{
			return false;
		}

		for (const candidate of this.#getCandidates(source, isFilter))
		{
			if (this.#focus(candidate))
			{
				this.#target = null;

				return true;
			}
		}

		return false;
	}

	static isFocusLost(dialogNode: ?HTMLElement = null): boolean
	{
		return isFocusLost(dialogNode);
	}

	/**
	 * The action of a slider redraws the list while the slider is still open, and the slider closes after.
	 * The focus goes back to the target once the slider over the list has closed; with no slider over the list,
	 * at once.
	 */
	restoreAfterSlider(): void
	{
		const { manager, emitter } = getSidePanelHost();
		const slider = manager?.getTopSlider?.() ?? null;
		if (!emitter || !slider || slider === getOwnSlider(manager))
		{
			this.restore('slider');

			return;
		}

		const onCloseComplete = (event: BaseEvent): void => {
			const [sliderEvent] = event.getData() ?? [];
			if (sliderEvent?.getSlider?.() !== slider)
			{
				return;
			}

			this.#unsubscribeHost(emitter, SLIDER_CLOSE_COMPLETE_EVENT, onCloseComplete);
			this.restore('slider');
		};
		this.#subscribeHost(emitter, SLIDER_CLOSE_COMPLETE_EVENT, onCloseComplete);
	}

	/**
	 * Some items of the menu of a row open their slider by themselves, past the page of the list. A slider that
	 * opens while the menu of a row of the grid is shown makes «...» of that row the target.
	 */
	watchRowMenuSliders(): void
	{
		const { emitter } = getSidePanelHost();
		if (this.#isWatchingRowMenuSliders || !emitter)
		{
			return;
		}

		this.#isWatchingRowMenuSliders = true;
		this.#subscribeHost(emitter, SLIDER_OPEN_START_EVENT, () => {
			this.setRowActionsTargetFromShownMenu();
		});
	}

	/**
	 * The emitter of the sliders may belong to the top window and outlive the list in a slider:
	 * its handlers are taken off when the page of the list goes away, or they would hold the closed document.
	 */
	#subscribeHost(emitter: Object, eventName: string, handler: Function): void
	{
		emitter.subscribe(eventName, handler);
		this.#hostSubscriptions.push({ emitter, eventName, handler });

		if (!this.#isPageHideBound)
		{
			this.#isPageHideBound = true;
			Event.bind(window, 'pagehide', this.#onPageHide.bind(this));
		}
	}

	#unsubscribeHost(emitter: Object, eventName: string, handler: Function): void
	{
		emitter.unsubscribe(eventName, handler);
		this.#hostSubscriptions = this.#hostSubscriptions.filter((subscription) => {
			return subscription.handler !== handler;
		});
	}

	/**
	 * A page kept in the back-forward cache comes back with its handlers, so they stay.
	 */
	#onPageHide(event: PageTransitionEvent): void
	{
		if (event.persisted)
		{
			return;
		}

		for (const { emitter, eventName, handler } of this.#hostSubscriptions)
		{
			emitter.unsubscribe(eventName, handler);
		}

		this.#hostSubscriptions = [];
		this.#isWatchingRowMenuSliders = false;
	}

	/**
	 * An item of the menu of a row runs its action while the menu is shown: «...» of that row becomes the target.
	 * Tells whether the grid has a row with its menu shown.
	 */
	setRowActionsTargetFromShownMenu(): boolean
	{
		const row = this.#getRows().find((node) => {
			return Boolean(node.querySelector(`${ACTIONS_BUTTON_SELECTOR}[aria-expanded="true"]`));
		});
		if (!row)
		{
			return false;
		}

		const { rowId, groupId } = this.#getRowKey(row);
		this.setRowActionsTarget(rowId, groupId);

		return true;
	}

	/**
	 * main.ui.filter puts the focus on its own search when it applies a filter, the one started from a row included.
	 * The focus did not leave the row by the will of the user then, so the row gets it back.
	 */
	#isTakenByFilter(snapshot: ?Snapshot): boolean
	{
		if (snapshot?.reason !== 'filter' || !snapshot.descriptor)
		{
			return false;
		}

		const search = this.#getFilterSearch();

		return Type.isDomNode(search) && document.activeElement === search;
	}

	#onFocusIn(event: FocusEvent): void
	{
		const descriptor = this.#describeElement(event.target);
		if (descriptor)
		{
			this.#target = descriptor;

			return;
		}

		if (this.#target && !this.#target.isExplicit)
		{
			this.#target = null;
		}
	}

	#onGridUpdated(event: BaseEvent): void
	{
		const data = event.getData();
		const grid = Type.isArray(data) ? data[0] : null;
		if (!grid || grid.getId?.() !== this.#grid.getId())
		{
			return;
		}

		// A redraw nobody remembered the focus for, sorting or paging of the grid, is left to the platform:
		// the target of an action that ended without a restore must not pull the focus to its row.
		if (!this.#snapshot)
		{
			return;
		}

		this.#isRestorePending = true;
		this.#restoreWhenVisible(this.#snapshot.reason, GRID_VISIBILITY_FRAMES);
	}

	/**
	 * ui.a11y returns a focus lost by the redraw to the root of the page before the grid of the first reload has
	 * finished its load animation. The redraw has its own place for the focus, so the return to the root waits out.
	 */
	#onPlatformRestore(event: CustomEvent): void
	{
		if (this.#isRestorePending && isFocusLost())
		{
			event.preventDefault();
		}
	}

	/**
	 * A grid redrawn by the filter keeps visibility:hidden for the first moment of its load animation, and a control
	 * with a transition on all of its properties stays hidden a little longer.
	 * A hidden control does not take the focus.
	 */
	#restoreWhenVisible(reason: FocusRestoreReason, framesLeft: number): void
	{
		const isFilter = reason === 'filter' || this.#snapshot?.reason === 'filter';
		const source = this.#snapshot?.descriptor ?? this.#target;
		const target = this.#getCandidates(source, isFilter)
			.map((getElement) => getElement())
			.find((element) => Type.isDomNode(element) && element.isConnected)
		;
		if (framesLeft > 0 && target && getComputedStyle(target).visibility === 'hidden')
		{
			requestAnimationFrame(() => this.#restoreWhenVisible(reason, framesLeft - 1));

			return;
		}

		this.restore(reason);
	}

	#describeActiveElement(): ?FocusDescriptor
	{
		const activeElement = document.activeElement;
		if (activeElement && activeElement !== document.body && activeElement.isConnected)
		{
			return this.#describeElement(activeElement);
		}

		return null;
	}

	#describeElement(element: ?HTMLElement): ?FocusDescriptor
	{
		const row = Type.isDomNode(element) ? element.closest(ROW_SELECTOR) : null;
		if (!row)
		{
			return null;
		}

		const rows = this.#getRows();
		if (!rows.includes(row))
		{
			return null;
		}

		const key = this.#getRowKey(row);

		return {
			...key,
			role: this.#getRole(element, row),
			neighbours: this.#getNeighbours(key, rows),
			isExplicit: false,
		};
	}

	#refreshTarget(): ?FocusDescriptor
	{
		const target = this.#target;
		if (!target || target.element)
		{
			return target;
		}

		const neighbours = this.#getNeighbours(target);
		if (neighbours.length > 0)
		{
			target.neighbours = neighbours;
		}

		return target;
	}

	#getRole(element: HTMLElement, row: HTMLElement): ?string
	{
		const roleNode = element.closest(`[${ROLE_ATTRIBUTE}]`);
		if (roleNode && row.contains(roleNode))
		{
			return roleNode.getAttribute(ROLE_ATTRIBUTE);
		}

		const actionsButton = element.closest(ACTIONS_BUTTON_SELECTOR);
		if (actionsButton && row.contains(actionsButton))
		{
			return ROLE_ACTIONS;
		}

		const tagAddButton = element.closest(TAG_ADD_SELECTOR);
		if (tagAddButton && row.contains(tagAddButton))
		{
			return ROLE_TAG_ADD;
		}

		return null;
	}

	#getRows(): Array<HTMLElement>
	{
		const container = this.#grid.getContainer?.();
		if (!Type.isDomNode(container))
		{
			return [];
		}

		return [...container.querySelectorAll(ROW_SELECTOR)].filter((row) => {
			return !row.dataset.id.startsWith('template');
		});
	}

	#getRowKey(row: HTMLElement): RowKey
	{
		return { rowId: row.dataset.id, groupId: row.dataset.groupId ?? '' };
	}

	#isSameRow(row: HTMLElement, key: RowKey): boolean
	{
		const rowKey = this.#getRowKey(row);

		return rowKey.rowId === key.rowId && rowKey.groupId === key.groupId;
	}

	#findRow(key: RowKey): ?HTMLElement
	{
		return this.#getRows().find((row) => this.#isSameRow(row, key)) ?? null;
	}

	#getNeighbours(key: RowKey, rows: Array<HTMLElement> = this.#getRows()): Array<RowKey>
	{
		const index = rows.findIndex((row) => this.#isSameRow(row, key));
		if (index === -1)
		{
			return [];
		}

		return [rows[index + 1], rows[index - 1]]
			.filter(Boolean)
			.map((row) => this.#getRowKey(row))
		;
	}

	/**
	 * The chain of the places the focus may go to. After a filter or an entry into a group the rows around are
	 * a matter of chance, so the first row of the new page stands for the lost row instead of its neighbours.
	 */
	#getCandidates(source: ?FocusDescriptor, isFilter: boolean): Array<() => ?HTMLElement>
	{
		const candidates = [];

		if (source?.element)
		{
			candidates.push(() => source.element);
		}
		else if (source)
		{
			const row = () => this.#findRow(source);
			if (source.role && source.role !== ROLE_ACTIONS)
			{
				candidates.push(() => this.#getRoleNode(row(), source.role));
			}

			if (source.role === ROLE_RETRY)
			{
				candidates.push(() => this.#getRoleNode(row(), ROLE_TITLE));
			}

			candidates.push(() => this.#getActionsButton(row()));

			if (!isFilter)
			{
				for (const neighbour of source.neighbours ?? [])
				{
					candidates.push(() => this.#getActionsButton(this.#findRow(neighbour)));
				}
			}
		}

		if (isFilter)
		{
			candidates.push(() => this.#getActionsButton(this.#getRows()[0]));
		}

		candidates.push(() => this.#getFilterSearch());

		return candidates;
	}

	#getRoleNode(row: ?HTMLElement, role: string): ?HTMLElement
	{
		if (role === ROLE_TAG_ADD)
		{
			return row?.querySelector(TAG_ADD_SELECTOR) ?? null;
		}

		return row?.querySelector(`[${ROLE_ATTRIBUTE}="${CSS.escape(role)}"]`) ?? null;
	}

	#getActionsButton(row: ?HTMLElement): ?HTMLElement
	{
		return row?.querySelector(ACTIONS_BUTTON_SELECTOR) ?? null;
	}

	#focus(getElement: () => ?HTMLElement): boolean
	{
		const element = getElement();
		if (!Type.isDomNode(element) || !element.isConnected || element.getClientRects().length === 0)
		{
			return false;
		}

		element.focus({ preventScroll: true });
		if (document.activeElement !== element)
		{
			return false;
		}

		if (InputModality.get() === 'keyboard')
		{
			element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
		}

		return true;
	}
}

type HostSubscription = {
	emitter: Object,
	eventName: string,
	handler: Function,
};

type SidePanelHost = {
	manager: ?Object,
	emitter: ?Object,
};

/**
 * The sliders live in the top window: a list inside a slider reaches their manager and their events there.
 */
function getSidePanelHost(): SidePanelHost
{
	let root = window;
	try
	{
		root = window.top?.BX ? window.top : window;
	}
	catch
	{
		root = window;
	}

	return {
		manager: root.BX?.SidePanel?.Instance ?? null,
		emitter: root.BX?.Event?.EventEmitter ?? null,
	};
}

function getOwnSlider(manager: ?Object): ?Object
{
	return manager?.getSliderByWindow?.(window) ?? null;
}

/**
 * A list under a slider leaves the focus to the slider; a window of the list itself is not a slider. After a window
 * or a slider the mouse keeps the page as is, while a screen reader in its browse mode leaves the input unknown.
 */
function canTakeFocus(reason: FocusRestoreReason): boolean
{
	if (reason !== 'dialog' && isCoveredBySlider())
	{
		return false;
	}

	const isWindowReason = reason === 'dialog' || reason === 'slider';

	return !isWindowReason || InputModality.get() !== 'pointer';
}

/**
 * A slider opened over the list holds the focus: the list does not take it into its own document.
 */
function isCoveredBySlider(): boolean
{
	const { manager } = getSidePanelHost();
	const slider = manager?.getTopSlider?.() ?? null;

	return Boolean(slider) && slider !== getOwnSlider(manager);
}

/**
 * The focus counts as lost when nobody holds it, its holder has left the page or sits inside a window
 * that is closing or closed. A given window counts as closing: the focus inside it is lost as well.
 */
export function isFocusLost(container: ?HTMLElement = null): boolean
{
	const activeElement = document.activeElement;
	if (!activeElement || activeElement === document.body || !activeElement.isConnected)
	{
		return true;
	}

	if (Type.isDomNode(container))
	{
		const dialogContainer = container.closest(WINDOW_SELECTOR) ?? container;
		if (dialogContainer.contains(activeElement))
		{
			return true;
		}
	}

	const windowNode = activeElement.closest(WINDOW_SELECTOR);

	return Boolean(windowNode) && windowNode.getClientRects().length === 0;
}

/**
 * A window of a list gives the focus back to its opener when it closes and the focus is lost. The opener is
 * a target of the keeper, so a deleted row hands the focus on. With initialFocus the window starts on its safe
 * answer; getNode is any element inside the window, for a window that places the focus itself.
 */
export function bindDialogFocus(dialog: EventEmitter, keeper: FocusKeeper, options: DialogFocusOptions): void
{
	const { initialFocus = null, getNode = null, opener = null, shouldRestore = () => true } = options;
	if (Type.isDomNode(opener))
	{
		keeper.setTarget({ element: opener });
	}

	if (Type.isFunction(initialFocus))
	{
		dialog.subscribe('onAfterShow', () => {
			initialFocus()?.focus({ preventScroll: true });
		});
	}

	const getDialogNode = Type.isFunction(initialFocus) ? initialFocus : getNode;
	dialog.subscribe('onAfterHide', () => {
		if (shouldRestore())
		{
			keeper.restore('dialog', getDialogNode?.() ?? null);
		}
	});
}

export { InputModality };
