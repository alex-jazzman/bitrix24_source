import { Dom, Event } from 'main.core';

const DRAGGING_CLASS = '--dragging';

// Anything inside the grab zone that answers a press on its own. `tabindex="-1"` is not that:
// it only makes a node focusable from code, and the widget sets it on its own container.
const INTERACTIVE_SELECTOR = 'button, a, input, select, textarea, [role="button"], [tabindex]:not([tabindex="-1"])';

// Where the container sits when the drag starts, and how big it is. Both are read in one
// go on pointerdown: the size cannot change while a drag is running, so re-reading it per
// move would only force the layout the previous move's own writes had invalidated.
type Grab = { right: number; bottom: number; width: number; height: number };

type Placement = { right: number; bottom: number };

/**
 * Makes a fixed-positioned floating container draggable by a grab zone inside it
 * (UX: `drag-widget` on the widget header).
 *
 * One rule decides a press: it starts a drag when it lands inside the zone and not
 * on a control of that zone. So the handle, the free space of the header and the
 * title all move the widget, while its buttons keep their own click.
 *
 * A control of the zone is a native control (button, a, input, select, textarea), an
 * element with role="button", or one carrying a tabindex other than -1. A tabindex of
 * -1 is focus management, not a control, and does not take the press from the drag.
 * An element the consumer puts in the zone to answer a press of its own has to carry
 * such markup, or the drag takes that press.
 *
 * The container is anchored bottom-right in CSS, and dragging keeps that anchor
 * instead of switching to left/top: the widget then stays visually pinned by the
 * same corner when its size changes (expanded <-> collapsed), and the CSS position
 * remains the single source of truth for where it starts.
 *
 * The anchor the user dropped the widget at is kept apart from the one on screen. When the
 * viewport shrinks (a browser zoom, a narrower window) or the widget grows (collapsed ->
 * expanded), the widget is clamped back inside the viewport, and once there is room again it
 * returns to the place the user chose instead of staying pressed against the edge. A widget
 * that was never dragged has no inline anchor at all and is left to its CSS.
 *
 * The zone is matched by selector on every pointerdown rather than bound once,
 * so re-renders of the header (collapse / expand / restore) never lose the drag.
 * The move itself is tracked on the window: the pointer regularly leaves the
 * widget while dragging, and window listeners follow it without relying on
 * pointer capture.
 */
export function makeDraggable(container: HTMLElement, zoneSelector: string): () => void
{
	let dragging = false;
	let startX = 0;
	let startY = 0;
	let grab: Grab = { right: 0, bottom: 0, width: 0, height: 0 };
	let placement: Placement | null = null;

	const applyAnchor = (anchor: Placement): void => {
		Dom.style(container, 'right', `${anchor.right}px`);
		Dom.style(container, 'bottom', `${anchor.bottom}px`);
	};

	const onPointerDown = (event: PointerEvent): void => {
		if (dragging || !event.isPrimary || event.button !== 0)
		{
			return;
		}

		const target = event.target as HTMLElement | null;
		if (target === null)
		{
			return;
		}

		const zone = target.closest(zoneSelector);
		if (zone === null || startsOnControl(target, zone))
		{
			return;
		}

		dragging = true;
		startX = event.clientX;
		startY = event.clientY;
		grab = readGrab(container);

		// The zone carries no editable text and no link, so the default drag-select and
		// the native image drag would only fight the move.
		event.preventDefault();
		Dom.addClass(container, DRAGGING_CLASS);
		Event.bind(window, 'pointermove', onPointerMove);
		Event.bind(window, 'pointerup', stop);
		Event.bind(window, 'pointercancel', stop);
	};

	const onPointerMove = (event: PointerEvent): void => {
		// The button may have been released outside the window, where pointerup never
		// reaches us - the next move without a pressed button ends the drag.
		if (event.buttons === 0)
		{
			stop();

			return;
		}

		placement = {
			right: clamp(grab.right - (event.clientX - startX), window.innerWidth - grab.width),
			bottom: clamp(grab.bottom - (event.clientY - startY), window.innerHeight - grab.height),
		};
		applyAnchor(placement);
	};

	// Re-fits the chosen place into the current viewport at the current widget size, without
	// overwriting the place itself: the next, larger viewport gets the chosen one back.
	const fit = (): void => {
		if (placement === null)
		{
			return;
		}

		const rect = container.getBoundingClientRect();
		applyAnchor({
			right: clamp(placement.right, window.innerWidth - rect.width),
			bottom: clamp(placement.bottom, window.innerHeight - rect.height),
		});
	};

	const stop = (): void => {
		dragging = false;
		Dom.removeClass(container, DRAGGING_CLASS);
		Event.unbind(window, 'pointermove', onPointerMove);
		Event.unbind(window, 'pointerup', stop);
		Event.unbind(window, 'pointercancel', stop);
	};

	Event.bind(container, 'pointerdown', onPointerDown);
	Event.bind(window, 'resize', fit);
	// Only the size of the widget is watched: fit() writes right / bottom, which never change
	// it, so the observer does not feed itself.
	const sizeObserver = new ResizeObserver(fit);
	sizeObserver.observe(container);

	return (): void => {
		stop();
		Event.unbind(container, 'pointerdown', onPointerDown);
		Event.unbind(window, 'resize', fit);
		sizeObserver.disconnect();
	};
}

// A press on a control of the zone belongs to that control: the buttons of the header
// stay clickable even though the header as a whole moves the widget.
function startsOnControl(target: HTMLElement, zone: Element): boolean
{
	const control = target.closest(INTERACTIVE_SELECTOR);

	return control !== null && zone.contains(control);
}

// Distance from the container edges to the viewport ones, plus the size the edge clamp
// measures against - read live on the press, so a drag started after a collapse / expand
// continues from where the widget actually is and at the size it actually has.
function readGrab(container: HTMLElement): Grab
{
	const rect = container.getBoundingClientRect();

	return {
		right: window.innerWidth - rect.right,
		bottom: window.innerHeight - rect.bottom,
		width: rect.width,
		height: rect.height,
	};
}

// Keeps the widget fully inside the viewport. A container larger than the viewport
// gives a negative maximum - it is pinned to the top-left edge instead.
function clamp(value: number, max: number): number
{
	return Math.max(0, Math.min(value, Math.max(0, max)));
}
