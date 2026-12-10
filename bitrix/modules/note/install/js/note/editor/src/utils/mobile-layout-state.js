import { Type } from 'main.core';
import { reactive } from 'ui.vue3';

import { isMobileLayout } from './open-link';

// The note-mobile class follows the window width on a page that is already open, so a mounted node that
// changes its shape with the layout has to follow it too. One observer of the class for the whole page.
const layout = reactive({ mobile: false });
let observer: ?MutationObserver = null;

function watchLayout(): void
{
	const root = document.documentElement;
	if (observer || !root || !Type.isFunction(globalThis.MutationObserver))
	{
		return;
	}

	layout.mobile = isMobileLayout();
	observer = new MutationObserver(() => {
		layout.mobile = isMobileLayout();
	});
	observer.observe(root, { attributes: true, attributeFilter: ['class'] });
}

/**
 * The layout as isMobileLayout() tells it, for a Vue computed: the computed is evaluated again once the
 * class of the page changes.
 */
export function isMobileLayoutReactive(): boolean
{
	watchLayout();
	// Read for the dependency; the class itself is the answer, so a computed made before the observer
	// reported a change still sees the layout the page has.
	void layout.mobile;

	return isMobileLayout();
}
