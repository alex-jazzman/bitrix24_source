import { Dom, Event, Reflection } from 'main.core';

// The class of the popup is read off its global when it is needed, not bound by a named import, so the unit
// tests can substitute BX.Main.Popup; the bare import keeps the extension among the dependencies.
import 'main.popup';

const LIST_CLASS = 'bizproc-template-processes-start-points__popup-list';
const LIST_TEST_ID = 'bizproc-template-processes-start-points-popup';

const CONTROL_SELECTOR = [
	'a[href]',
	'button',
	'input',
	'select',
	'textarea',
	'summary',
	'iframe',
	'[contenteditable]:not([contenteditable="false"])',
	'[role="button"]',
	'[role="link"]',
	'[role="checkbox"]',
	'[role="radio"]',
	'[role="switch"]',
	'[role="tab"]',
	'[role="option"]',
	'[role="menuitem"]',
	'[role="menuitemcheckbox"]',
	'[role="menuitemradio"]',
	'[role="textbox"]',
	'[role="searchbox"]',
	'[role="combobox"]',
	'[role="slider"]',
	'[role="spinbutton"]',
	'[role="treeitem"]',
].join(', ');

// the controls of the grid whose clicks come into the cell or the row around them, not into the element itself
const ROW_CONTROL_SELECTOR = [
	CONTROL_SELECTOR,
	'.main-grid-cell-checkbox',
	'.main-grid-row-action-button',
	'.main-grid-cell-content-action',
].join(', ');

const ROW_SELECTOR = '.main-grid-row-body';

// the mark of the link and the list focused after a click of the mouse: the stylesheet draws no ring on them
const POINTER_FOCUS_CLASS = '--pointer-focus';

// the keys that do not take the user to the keyboard: Esc closes the popup, a bare modifier does nothing
const KEEP_POINTER_FOCUS_KEYS = new Set([
	'Escape',
	'Alt',
	'AltGraph',
	'CapsLock',
	'Control',
	'Meta',
	'NumLock',
	'ScrollLock',
	'Shift',
]);

export type StartPointsPopupOptions = {
	gridRoot?: ?HTMLElement,
	openedByPointer?: boolean,
};

/**
 * An element out of the tab order that is no control, as an area of the page focusable by script only:
 * a press on an empty place of it takes the focus there, so the focus counts as lost, like on the body.
 */
function isInertFocusTarget(node: ?Node): boolean
{
	return node instanceof HTMLElement && node.tabIndex < 0 && !node.matches(CONTROL_SELECTOR);
}

function endsPointerFocus(event: KeyboardEvent): boolean
{
	return !KEEP_POINTER_FOCUS_KEYS.has(event.key);
}

/**
 * The link the focus went back to on the close of a popup opened by the mouse. It keeps no ring until the
 * first key or until the focus leaves it; one link of the page is marked at most.
 */
let markedAnchor: ?HTMLButtonElement = null;

function handleMarkedAnchorKeyDown(event: KeyboardEvent): void
{
	if (endsPointerFocus(event))
	{
		clearAnchorMark();
	}
}

function clearAnchorMark(): void
{
	if (!markedAnchor)
	{
		return;
	}

	Dom.removeClass(markedAnchor, POINTER_FOCUS_CLASS);
	Event.unbind(markedAnchor, 'keydown', handleMarkedAnchorKeyDown);
	Event.unbind(markedAnchor, 'blur', clearAnchorMark);
	markedAnchor = null;
}

function markAnchor(anchor: HTMLButtonElement): void
{
	clearAnchorMark();
	markedAnchor = anchor;
	Dom.addClass(anchor, POINTER_FOCUS_CLASS);
	Event.bind(anchor, 'keydown', handleMarkedAnchorKeyDown);
	Event.bind(anchor, 'blur', clearAnchorMark);
}

/**
 * The drop-down of the start points the server has hidden in a cell, bound to the link "show more".
 * The items of the server go in as copies (their labels are already escaped there): no label is read or
 * rebuilt as markup, and the cell keeps its own items as they are. The popup is not modal: Esc, a click
 * outside, Tab and the focus leaving it close it.
 */
class StartPointsPopup
{
	#anchor: HTMLButtonElement;
	#popup: Object;
	#container: HTMLElement;
	#list: HTMLUListElement;
	#keepFocus: boolean = false;
	#closed: boolean = false;
	#onClosed: Function;
	#gridRoot: ?HTMLElement;
	#shield: Function;
	#pointerFocus: boolean;

	constructor(
		anchor: HTMLButtonElement,
		points: HTMLElement[],
		options: StartPointsPopupOptions,
		onClosed: Function,
	)
	{
		this.#anchor = anchor;
		this.#onClosed = onClosed;
		this.#gridRoot = options.gridRoot ?? null;
		this.#shield = (event: MouseEvent) => this.#shieldRow(event);
		this.#list = this.#renderList(points);
		this.#pointerFocus = options.openedByPointer === true;

		if (this.#pointerFocus)
		{
			Dom.addClass(this.#list, POINTER_FOCUS_CLASS);
		}

		const { Popup } = Reflection.getClass('BX.Main');
		this.#popup = new Popup({
			bindElement: anchor,
			content: this.#list,
			autoHide: true,
			// the own handler replaces the check of a click inside the popup, so the popup is left out here too;
			// the link is left out, since its click closes the popup by itself
			autoHideHandler: (event: MouseEvent) => !anchor.contains(event.target) && !this.contains(event.target),
			closeByEsc: true,
			cacheable: false,
			// a drop-down closed by Tab: a trap would loop Tab inside and give the focus back on its own
			focusTrap: false,
			ariaLabelledBy: anchor.id,
			events: {
				onClose: () => this.#handleClose(),
			},
		});
		this.#container = this.#popup.getPopupContainer();

		Event.bind(this.#container, 'keydown', (event: KeyboardEvent) => this.#handleKeyDown(event));
		Event.bind(this.#container, 'focusout', (event: FocusEvent) => this.#handleFocusOut(event));
	}

	getAnchor(): HTMLButtonElement
	{
		return this.#anchor;
	}

	contains(node: ?Node): boolean
	{
		return Boolean(node) && this.#container.contains(node);
	}

	show(): void
	{
		this.#popup.show();

		if (this.#gridRoot)
		{
			Event.bind(document, 'click', this.#shield, true);
		}

		Dom.attr(this.#anchor, 'aria-expanded', 'true');
		Dom.attr(this.#anchor, 'aria-controls', this.#container.id);
		this.#list.focus();
	}

	close(): void
	{
		this.#popup.close();
		// a popup that was not shown closes silently, so the state does not wait for its event
		this.#handleClose();
	}

	#renderList(points: HTMLElement[]): HTMLUListElement
	{
		const list = document.createElement('ul');
		Dom.addClass(list, LIST_CLASS);
		list.dataset.testid = LIST_TEST_ID;
		Dom.attr(list, 'tabindex', '-1');
		points.forEach((point) => {
			const copy = point.cloneNode(true);
			Dom.attr(copy, 'hidden', null);
			list.append(copy);
		});

		return list;
	}

	/**
	 * A click in a row of the own grid while the popup is open only closes the popup: the grid would take it
	 * as the selection of the row. The auto hide of the popup listens to the same document in the same phase,
	 * so it still gets the click whatever order the listeners were bound in; the default is kept. A click on
	 * a control of the row passes as usual.
	 */
	#shieldRow(event: MouseEvent): void
	{
		const target = event.target;
		const gridRoot = this.#gridRoot;

		if (!(target instanceof Element) || !gridRoot.isConnected || !gridRoot.contains(target))
		{
			return;
		}

		const row = target.closest(ROW_SELECTOR);

		if (!row || !gridRoot.contains(row))
		{
			return;
		}

		const control = target.closest(ROW_CONTROL_SELECTOR);

		if (!control || !row.contains(control))
		{
			event.stopPropagation();
		}
	}

	#handleKeyDown(event: KeyboardEvent): void
	{
		if (this.#closed)
		{
			return;
		}

		// the ring shows up before the focus moves, so Tab takes it to the link already drawn
		if (this.#pointerFocus && endsPointerFocus(event))
		{
			this.#pointerFocus = false;
			Dom.removeClass(this.#list, POINTER_FOCUS_CLASS);
		}

		if (event.key !== 'Tab')
		{
			return;
		}

		// the container lies at the end of the page, so Tab would take the focus off the grid
		event.preventDefault();
		this.close();
		this.#anchor.focus();
	}

	#handleFocusOut(event: FocusEvent): void
	{
		const target = event.relatedTarget;

		// an inert area keeps the popup open: the click that follows closes it by the auto hide
		if (
			!this.#closed
			&& target
			&& target !== this.#anchor
			&& !this.contains(target)
			&& !isInertFocusTarget(target)
		)
		{
			this.#keepFocus = true;
			this.close();
		}
	}

	#handleClose(): void
	{
		if (this.#closed)
		{
			return;
		}

		this.#closed = true;
		Event.unbind(document, 'click', this.#shield, true);
		this.#onClosed(this);

		const anchor = this.#anchor;
		Dom.attr(anchor, 'aria-expanded', 'false');
		Dom.attr(anchor, 'aria-controls', null);

		// The focus goes back to the link, unless it has already left for another control of the page.
		const active = document.activeElement;
		const focusIsLost = (
			!active
			|| active === document.body
			|| active === anchor
			|| this.contains(active)
			|| isInertFocusTarget(active)
		);

		if (!this.#keepFocus && focusIsLost && anchor.isConnected)
		{
			// the link loses the focus to the list on the open, so it is marked only now
			if (this.#pointerFocus)
			{
				markAnchor(anchor);
			}

			anchor.focus();
		}
	}
}

// one popup of the start points is open on the page at most
let current: ?StartPointsPopup = null;

export function openStartPointsPopup(
	anchor: HTMLButtonElement,
	points: HTMLElement[],
	options: StartPointsPopupOptions = {},
): void
{
	closeStartPointsPopup();
	clearAnchorMark();

	const popup = new StartPointsPopup(anchor, points, options, (closed: StartPointsPopup) => {
		if (current === closed)
		{
			current = null;
		}
	});
	current = popup;
	popup.show();
}

/**
 * Closes the open popup and tells whether the focus was inside it before; false when no popup is open.
 */
export function closeStartPointsPopup(): boolean
{
	const popup = current;

	if (!popup)
	{
		return false;
	}

	const focusWasInside = popup.contains(document.activeElement);
	popup.close();

	return focusWasInside;
}

export function getOpenStartPointsAnchor(): HTMLButtonElement | null
{
	return current?.getAnchor() ?? null;
}

export function isStartPointsPopupOpenFor(anchor: HTMLElement): boolean
{
	return current !== null && current.getAnchor() === anchor;
}
