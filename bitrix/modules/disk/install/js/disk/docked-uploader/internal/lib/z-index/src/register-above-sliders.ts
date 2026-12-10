import { ZIndexManager } from 'main.core.z-index-manager';

import { WIDGET_LAYER } from './layers';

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
export function registerAboveSliders(container: HTMLElement): void
{
	ZIndexManager.register(container, { alwaysOnTop: WIDGET_LAYER });
}
