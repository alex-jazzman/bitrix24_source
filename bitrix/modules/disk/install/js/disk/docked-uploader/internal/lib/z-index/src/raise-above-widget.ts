import { ABOVE_WIDGET_LAYER, WIDGET_LAYER } from './layers';
import { findRegisteredContainer } from './find-registered-container';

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
export function raiseAboveWidget(node: HTMLElement | null | undefined): void
{
	const component = findRegisteredContainer(node);
	if (!component || Number(component.getAlwaysOnTop()) === WIDGET_LAYER)
	{
		return;
	}

	component.setAlwaysOnTop(ABOVE_WIDGET_LAYER);
	// setAlwaysOnTop() alone changes nothing on the screen: unlike setOverlay(), it does
	// not re-sort the stack the component belongs to.
	component.getStack()?.sort();
}
