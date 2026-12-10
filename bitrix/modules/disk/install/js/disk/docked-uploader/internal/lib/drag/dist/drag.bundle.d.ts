/* eslint-disable */
declare namespace BX.Disk.DockedUploaderInternal.Lib {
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
	function makeDraggable(container: HTMLElement, zoneSelector: string): () => void;
}
