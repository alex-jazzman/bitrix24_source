import { ABOVE_WIDGET_LAYER, SLIDER_LAYER } from './layers';
import { findRegisteredContainer } from './find-registered-container';

/**
 * Gives the layer back: the surface that owns `node` returns to the ordinary slider layer,
 * so the widget is the top layer of the page again. The counterpart of {@see raiseAboveWidget}
 * for a surface that outlives its own showing - a slider is closed before it is destroyed,
 * unlike a popup, which is unregistered as it goes.
 *
 * Only a surface raised by us is lowered: a component on any other layer - the widget
 * itself, a slider nobody raised, a popup of another module - is left where it is.
 */
export function lowerBelowWidget(node: HTMLElement | null | undefined): void
{
	const component = findRegisteredContainer(node);
	if (!component || Number(component.getAlwaysOnTop()) !== ABOVE_WIDGET_LAYER)
	{
		return;
	}

	component.setAlwaysOnTop(SLIDER_LAYER);
	component.getStack()?.sort();
}
