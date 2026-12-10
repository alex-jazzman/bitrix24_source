import { createRouter, createWebHistory } from 'ui.vue3.router';
import { createRoutes } from './routes';
import { ROUTE_NAME_TREE } from './route-names';
import { DEFAULT_ROUTER_BASE, resolveRouterBase } from '../public/public-mode';

// The base is a mount parameter, not a constant: the public circuit runs the same application under
// /pub/note/{token}/, and holding the token in the base is what keeps it in the address of every
// internal screen - a reload, a step back through history and a saved bookmark all carry the access
// with them, with no separate store of state.
export function createNoteRouter(
	{
		base = DEFAULT_ROUTER_BASE,
		publicMode = false,
		publicCollectionId = 0,
		isMobileLayout = () => false,
	}: Object = {},
): Object
{
	return createRouter({
		history: createWebHistory(resolveRouterBase(base)),
		routes: createRoutes(publicMode, Number(publicCollectionId) || 0, { isMobileLayout }),
		scrollBehavior(to, from, savedPosition)
		{
			// The tree screen keeps its own scroll positions: the tree and the findings are restored by the
			// screen itself, not by the router.
			if (to.name === ROUTE_NAME_TREE)
			{
				return false;
			}

			if (savedPosition)
			{
				return savedPosition;
			}

			// Hash scrolling is owned by the document page: the target heading may
			// not exist yet (async load) and can live inside a collapsed section
			// that has to be expanded first. See feature.scrollToAnchor().
			if (to.hash)
			{
				return false;
			}

			if (!from || to.path !== from.path)
			{
				// The app's scrollable surface is <main class="content">, not the
				// window — Vue Router's { top: 0 } only resets window scroll, which
				// leaves a previously-scrolled .content stuck on the new page.
				const content = document.querySelector('main.content');
				if (content instanceof HTMLElement)
				{
					content.scrollTop = 0;
				}

				return { top: 0 };
			}

			return false;
		},
	});
}
