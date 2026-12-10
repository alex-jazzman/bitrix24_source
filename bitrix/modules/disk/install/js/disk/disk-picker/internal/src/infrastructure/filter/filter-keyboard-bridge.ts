import { Dom, Event, Reflection, Type } from 'main.core';

import { FilterPopupDetector } from '../../lib/filter-popup-detector/filter-popup-detector';

// Temporary keyboard bridge between FIND of the picker's legacy main.ui.filter and its settings popup,
// which main mounts in the body outside the picker window. ↓ in FIND moves the focus to the first
// focusable of the popup once it is shown, Tab on the last and Shift+Tab on the first focusable go
// back to FIND, and the close of the popup returns a lost focus to FIND.
//
// TEMPORARY: the whole module is removed in the disk release that depends on main >= the version
// where `main/filter-refactor` is merged. The removal needs no change of the filter adapter or App:
// the bridge duplicates the `--showed` class and the filter lookup on purpose.
//
// Every input (the filter, FIND, the search container, the popup) is resolved on each use and an
// absence is never cached; without `BX`, the filter, its search or popup the bridge does nothing.
// The entry is deferred to a macrotask: main handles the same keydown and `adjustFocus()` would
// otherwise put the focus back into FIND.

export type FilterKeyboardBridgeOptions = {
	filterId: string,
	getFilterHost: () => HTMLElement | null,
	isSearchOpen: () => boolean,
};

type BridgeSearch = {
	getInput?: () => HTMLElement | null,
	getContainer?: () => HTMLElement | null,
};

type BridgePopupListener = (event: unknown) => void;

type BridgePopup = {
	isShown?: () => boolean,
	subscribe?: (eventName: string, listener: BridgePopupListener) => void,
	unsubscribe?: (eventName: string, listener: BridgePopupListener) => void,
	popupContainer?: HTMLElement | null,
};

type BridgeFilter = {
	getSearch?: () => BridgeSearch | null,
	popup?: BridgePopup | null,
};

// Pending entry: `timer` — ↓ was pressed and its macrotask has not run yet; `show` — the task saw the
// show started by main and waits for `onAfterShow`.
type PendingEntry = 'none' | 'timer' | 'show';

// Added by `showPopup()` and removed at once by `closePopup()`, before the close animation.
const SEARCH_SHOWED_CLASS = 'main-ui-filter-search--showed';
const AFTER_SHOW_EVENT = 'onAfterShow';
const AFTER_CLOSE_EVENT = 'onAfterClose';

function getFilterById(filterId: string): BridgeFilter | null
{
	const manager = Reflection.getClass('BX.Main.filterManager') as { getById?: (id: string) => unknown } | null;
	if (manager && Type.isFunction(manager.getById))
	{
		const filter = manager.getById(filterId);

		return Type.isObject(filter) ? filter as BridgeFilter : null;
	}

	return null;
}

function getSearch(filter: BridgeFilter | null): BridgeSearch | null
{
	if (!filter || !Type.isFunction(filter.getSearch))
	{
		return null;
	}

	const search = filter.getSearch();

	return Type.isObject(search) ? search : null;
}

function isElement(node: unknown): node is HTMLElement
{
	return node instanceof HTMLElement;
}

function isPopupShown(popup: BridgePopup): boolean
{
	return Type.isFunction(popup.isShown) && popup.isShown() === true;
}

function isFocusable(node: HTMLElement): boolean
{
	return node.getClientRects().length > 0
		&& (node as HTMLElement & { disabled?: boolean }).disabled !== true
		&& node.tabIndex >= 0;
}

// Computed at the moment of use: the content of the popup changes with presets and fields.
function getFocusables(container: HTMLElement): HTMLElement[]
{
	return [...container.querySelectorAll<HTMLElement>('*')].filter((node) => isFocusable(node));
}

function hasModifiers(event: KeyboardEvent): boolean
{
	return event.altKey || event.ctrlKey || event.metaKey;
}

export class FilterKeyboardBridge
{
	#filterId: string;
	#getFilterHost: () => HTMLElement | null;
	#isSearchOpen: () => boolean;
	#detector: FilterPopupDetector;
	#subscribed: boolean = false;
	#disposed: boolean = false;
	#pending: PendingEntry = 'none';
	#timer: ReturnType<typeof setTimeout> | null = null;
	#boundPopup: BridgePopup | null = null;
	#boundContainer: HTMLElement | null = null;
	#onDocumentKeydown: (event: KeyboardEvent) => void;
	#onDocumentFocusin: (event: FocusEvent) => void;
	#onEdgeKeydown: (event: KeyboardEvent) => void;
	#onAfterShow: () => void;
	#onAfterClose: () => void;

	constructor(options: FilterKeyboardBridgeOptions)
	{
		this.#filterId = options.filterId;
		this.#getFilterHost = options.getFilterHost;
		this.#isSearchOpen = options.isSearchOpen;
		this.#detector = new FilterPopupDetector(options.getFilterHost);
		this.#onDocumentKeydown = (event: KeyboardEvent): void => this.#handleDocumentKeydown(event);
		this.#onDocumentFocusin = (event: FocusEvent): void => this.#handleFocusin(event);
		this.#onEdgeKeydown = (event: KeyboardEvent): void => this.#handleEdgeKeydown(event);
		this.#onAfterShow = (): void => this.#handleAfterShow();
		this.#onAfterClose = (): void => this.#handleAfterClose();
	}

	subscribe(): void
	{
		if (this.#subscribed || this.#disposed)
		{
			return;
		}

		this.#subscribed = true;
		Event.bind(document, 'keydown', this.#onDocumentKeydown);
		Event.bind(document, 'focusin', this.#onDocumentFocusin);
	}

	dispose(): void
	{
		if (this.#disposed)
		{
			return;
		}

		this.#disposed = true;
		this.#resetPending();
		if (this.#subscribed)
		{
			Event.unbind(document, 'keydown', this.#onDocumentKeydown);
			Event.unbind(document, 'focusin', this.#onDocumentFocusin);
			this.#subscribed = false;
		}
		this.#unbindPopup();
		this.#detector.dispose();
	}

	#resolveFilter(): BridgeFilter | null
	{
		return getFilterById(this.#filterId);
	}

	#resolveFind(): HTMLElement | null
	{
		const search = getSearch(this.#resolveFilter());
		if (!search || !Type.isFunction(search.getInput))
		{
			return null;
		}

		const input = search.getInput();
		const host = this.#getFilterHost();

		return isElement(input) && host && host.contains(input) ? input : null;
	}

	#isSearchShowed(): boolean
	{
		const search = getSearch(this.#resolveFilter());
		const container = search && Type.isFunction(search.getContainer) ? search.getContainer() : null;

		return isElement(container) && Dom.hasClass(container, SEARCH_SHOWED_CLASS);
	}

	// Reads the `popup` field only: `getPopup()` of main would create the popup as a side effect.
	#resolvePopup(): BridgePopup | null
	{
		const filter = this.#resolveFilter();
		const popup = filter ? filter.popup : null;
		if (!Type.isObject(popup))
		{
			return null;
		}

		this.#bindPopup(popup);

		return popup;
	}

	#bindPopup(popup: BridgePopup): void
	{
		if (popup === this.#boundPopup)
		{
			return;
		}

		this.#unbindPopup();
		if (!Type.isFunction(popup.subscribe) || !Type.isFunction(popup.unsubscribe))
		{
			return;
		}

		this.#boundPopup = popup;
		popup.subscribe(AFTER_SHOW_EVENT, this.#onAfterShow);
		popup.subscribe(AFTER_CLOSE_EVENT, this.#onAfterClose);
		const container = popup.popupContainer;
		if (isElement(container))
		{
			this.#boundContainer = container;
			Event.bind(container, 'keydown', this.#onEdgeKeydown);
		}
	}

	#unbindPopup(): void
	{
		const popup = this.#boundPopup;
		if (popup && Type.isFunction(popup.unsubscribe))
		{
			popup.unsubscribe(AFTER_SHOW_EVENT, this.#onAfterShow);
			popup.unsubscribe(AFTER_CLOSE_EVENT, this.#onAfterClose);
		}

		if (this.#boundContainer)
		{
			Event.unbind(this.#boundContainer, 'keydown', this.#onEdgeKeydown);
		}
		this.#boundPopup = null;
		this.#boundContainer = null;
	}

	#resetPending(): void
	{
		if (this.#timer !== null)
		{
			clearTimeout(this.#timer);
			this.#timer = null;
		}
		this.#pending = 'none';
	}

	#handleDocumentKeydown(event: KeyboardEvent): void
	{
		if (this.#disposed || event.key !== 'ArrowDown' || hasModifiers(event) || event.shiftKey)
		{
			return;
		}

		const find = this.#resolveFind();
		if (!find || event.target !== find)
		{
			return;
		}

		this.#resolvePopup();
		this.#resetPending();
		this.#pending = 'timer';
		this.#timer = setTimeout(() => this.#runEntryTask(), 0);
	}

	#runEntryTask(): void
	{
		this.#timer = null;
		if (this.#disposed || this.#pending !== 'timer')
		{
			return;
		}

		const popup = this.#resolvePopup();
		if (!popup)
		{
			this.#resetPending();

			return;
		}

		const showed = this.#isSearchShowed();
		if (isPopupShown(popup) && showed)
		{
			this.#enter(popup);
		}
		else if (!isPopupShown(popup) && showed)
		{
			this.#pending = 'show';
		}
		else
		{
			// Closing (shown without the mark) or no show started at all.
			this.#resetPending();
		}
	}

	#handleAfterShow(): void
	{
		if (this.#disposed)
		{
			return;
		}

		// Keeps the detector's memory of the edition fresh for the return after the close.
		this.#detector.getVersion();
		if (this.#pending !== 'show')
		{
			// Before the timer (a synchronous show inside the keydown) the timer decides.
			return;
		}

		const popup = this.#boundPopup;
		if (popup && isPopupShown(popup) && this.#isSearchShowed())
		{
			this.#enter(popup);
		}
		else
		{
			this.#resetPending();
		}
	}

	// Ends the pending entry; moves the focus only into the shown legacy popup of the own filter and
	// only while the focus is still in FIND.
	#enter(popup: BridgePopup): void
	{
		this.#resetPending();
		const container = popup.popupContainer;
		if (!isElement(container) || this.#detector.getPopup() !== container)
		{
			return;
		}

		if (this.#detector.getVersion() !== 'legacy')
		{
			return;
		}

		const find = this.#resolveFind();
		if (!find || document.activeElement !== find)
		{
			return;
		}

		getFocusables(container)[0]?.focus();
	}

	#handleEdgeKeydown(event: KeyboardEvent): void
	{
		const container = this.#boundContainer;
		if (this.#disposed || !container || event.key !== 'Tab' || hasModifiers(event))
		{
			return;
		}

		if (this.#detector.getPopup() !== container || this.#detector.getVersion() !== 'legacy')
		{
			return;
		}

		const focusables = getFocusables(container);
		const edge = event.shiftKey ? focusables[0] : focusables[focusables.length - 1];
		if (!edge || event.target !== edge)
		{
			return;
		}

		const find = this.#resolveFind();
		if (!find)
		{
			return;
		}

		event.preventDefault();
		find.focus();
	}

	#handleFocusin(event: FocusEvent): void
	{
		if (this.#disposed || !(event.target instanceof Node))
		{
			return;
		}

		const target = event.target;
		const popupNode = this.#detector.getPopup();
		if ((popupNode && popupNode.contains(target)) || target === this.#resolveFind())
		{
			this.#resolvePopup();
		}
	}

	#handleAfterClose(): void
	{
		if (this.#disposed)
		{
			return;
		}

		this.#resetPending();
		// The node is gone by now: the version is the one the detector remembered at the show.
		if (this.#detector.getVersion() !== 'legacy' || !this.#isSearchOpen())
		{
			return;
		}

		const active = document.activeElement;
		const container = this.#boundContainer;
		const lost = !active
			|| active === document.body
			|| !active.isConnected
			|| (container !== null && container.contains(active));
		if (!lost)
		{
			return;
		}

		this.#resolveFind()?.focus();
	}
}
