/* eslint-disable */
declare namespace BX.Disk.DockedUploaderInternal.Lib {
	/**
	 * Registers the widget container above every open sidepanel slider.
	 *
	 * The container lives on document.body - the same z-index stack the sidepanel
	 * registers its overlays in ({@see main/install/js/main/sidepanel/src/slider.js}
	 * `getOrAddStack(document.body)`). There is no direct "above the top slider" API,
	 * so we use the stack's sort key: sliders register with alwaysOnTop=false, so a
	 * container registered on the widget layer stays sorted above them no matter how
	 * many open. What the widget must not cover - its own popups and its own parameter
	 * drawer - goes a layer higher {@see raiseAboveWidget}.
	 */
	function registerAboveSliders(container: HTMLElement): void;

	/**
	 * Raises the surface that owns `node` above the widget (AC-069). The widget itself is
	 * registered above the sliders, so what it would otherwise cover is drawn under it by
	 * default: its own popups - dismiss confirmation, folder conflict, limit - and its own
	 * parameter drawer, a sidepanel slider {@see disk.docked-uploader.internal.component.bizproc-drawer}.
	 * For a modal popup the dimming (z - 5) leaves the widget bright above the overlay.
	 *
	 * `node` is any element inside the surface, or its container itself - the popup container
	 * for a popup, the overlay for a slider. Nothing is registered here: the surface is already
	 * in the stack (main.popup registers its container, the slider its overlay), only its sort
	 * key changes, which makes a repeated call a no-op. A node outside a stack - popup not
	 * rendered yet, another stack, detached - is left alone.
	 *
	 * The widget container lives in the very same stack, and a popup rendered inside the
	 * widget would resolve to it: raising THAT would put the popup back underneath, so a
	 * component on the widget layer is never touched.
	 */
	function raiseAboveWidget(node: HTMLElement | null | undefined): void;

	/**
	 * Gives the layer back: the surface that owns `node` returns to the ordinary slider layer,
	 * so the widget is the top layer of the page again. The counterpart of {@see raiseAboveWidget}
	 * for a surface that outlives its own showing - a slider is closed before it is destroyed,
	 * unlike a popup, which is unregistered as it goes.
	 *
	 * Only a surface raised by us is lowered: a component on any other layer - the widget
	 * itself, a slider nobody raised, a popup of another module - is left where it is.
	 */
	function lowerBelowWidget(node: HTMLElement | null | undefined): void;
}
