import { nextTick } from 'ui.vue3';

export type TreeRowKey = {
	section: 'favorites' | 'shared' | 'collections',
	path: number[],
};

export type TreeScreenMemory = {
	rememberRow(key: TreeRowKey): void,
	dispose(): void,
};

// The list each section draws its rows in: the same article may stand in the favorites and in the tree.
const SECTION_LISTS = {
	favorites: '.favorites-list',
	shared: '.shared-list',
	collections: '.tree-scroll--collections',
};

function isBareTree(route: ?Object, treeRouteName: string): boolean
{
	return route?.name === treeRouteName && !route.query?.q && !route.query?.doc;
}

function isTreeView(route: ?Object, treeRouteName: string): boolean
{
	return route?.name === treeRouteName && !route.query?.q;
}

function nextFrame(): Promise<void>
{
	return new Promise((resolve) => {
		requestAnimationFrame(() => resolve());
	});
}

function findRow(scroller: HTMLElement, key: TreeRowKey): ?HTMLElement
{
	const list = scroller.querySelector(SECTION_LISTS[key.section] ?? SECTION_LISTS.collections);
	const docId = Number(key.path[key.path.length - 1]);
	if (!list || !Number.isInteger(docId) || docId <= 0)
	{
		return null;
	}

	return list.querySelector(`[data-tree-row][data-doc-id="${docId}"]`);
}

function isInView(scroller: HTMLElement, row: HTMLElement): boolean
{
	const view = scroller.getBoundingClientRect();
	const box = row.getBoundingClientRect();

	return box.top >= view.top && box.bottom <= view.bottom;
}

// The tree screen of the phone is hidden, not unmounted, while an article or the findings are shown, and a
// hidden box loses its scroll offset. The offset of the tree is taken while it is still shown and given back
// once the bare tree is shown again; the row the article was opened from is kept in sight. The findings keep
// their own memory (note.app), the article always opens at the top.
export function createTreeScreenMemory({ router, routeNames = {}, getScroller, relayout = () => {} }: {
	router: Object,
	routeNames?: { tree?: string },
	getScroller: () => ?HTMLElement,
	relayout?: () => void,
}): TreeScreenMemory
{
	const treeRouteName = routeNames.tree || 'tree';
	let savedOffset = null;
	let rememberedRow = null;
	// The row pressed on the way out; a leave by any other way (a favorite, the plus) keeps no row.
	let pressedRow = null;
	let generation = 0;

	const restore = async (): Promise<void> => {
		const pass = ++generation;
		await nextTick();
		await nextFrame();
		const scroller = getScroller();
		if (pass !== generation || !scroller || !isBareTree(router.currentRoute?.value, treeRouteName))
		{
			return;
		}

		// The offset first: the window of branches decides what to draw by the part of the tree in sight.
		scroller.scrollTop = savedOffset;
		relayout();
		const row = rememberedRow === null ? null : findRow(scroller, rememberedRow);
		if (row && !isInView(scroller, row))
		{
			row.scrollIntoView({ block: 'nearest' });
		}
	};

	const removeBefore = router.beforeEach((to, from) => {
		if (isTreeView(from, treeRouteName) && !isTreeView(to, treeRouteName))
		{
			const scroller = getScroller();
			if (scroller && scroller.clientHeight > 0)
			{
				savedOffset = scroller.scrollTop;
				rememberedRow = pressedRow;
			}
		}
		pressedRow = null;
	});
	const removeAfter = router.afterEach((to, from) => {
		if (savedOffset === null || !isBareTree(to, treeRouteName) || isBareTree(from, treeRouteName))
		{
			return;
		}

		void restore();
	});

	return {
		rememberRow: (key: TreeRowKey): void => {
			pressedRow = { section: key.section, path: [...key.path] };
		},
		dispose: (): void => {
			generation++;
			removeBefore?.();
			removeAfter?.();
		},
	};
}
