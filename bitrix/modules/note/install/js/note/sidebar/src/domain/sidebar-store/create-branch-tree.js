import { reactive } from 'ui.vue3';

const ROOT_KEY = 'root';

function keyOf(collectionId: ?number, parentId: ?number): string
{
	return `${collectionId ?? 'none'}:${parentId ?? ROOT_KEY}`;
}

/**
 * The live branch as a tree for a list of cards: which nodes are open is the list's business, the
 * documents themselves are the sidebar's. Drawn this way by the block of documents nested in a
 * document and by the list of a knowledge base alike.
 *
 * A list used to pull its deeper levels through an endpoint of its own, so the same branch was
 * read twice - once for the row in the sidebar, once for the card - and a rename or a move applied to
 * one of them left the other showing yesterday. Reading the store makes it one branch: what the
 * sidebar has already loaded opens here without a request, and what opens here is there too.
 *
 * A document reached through a personal grant keeps its children in the accessible-tree namespace,
 * which is why every read comes in two flavours.
 */
export function createSidebarBranchTree(
	{ state, store, isShared = () => false }: {
		state: ?Object,
		store: ?Object,
		isShared?: () => boolean,
	},
): Object
{
	const flags = reactive({ expanded: {} });
	const shared = (): boolean => isShared() === true;

	const itemsOf = (collectionId: ?number, parentId: ?number): Array<Object> => {
		const cid = Number(collectionId) || 0;
		const pid = Number(parentId) || 0;
		if (!state || cid <= 0 || pid <= 0)
		{
			return [];
		}

		const items = shared()
			? state.getSharedChildren?.(cid, pid)
			: state.getChildren?.(cid, pid)
		;

		return Array.isArray(items) ? items : [];
	};

	const loadingOf = (collectionId: ?number, parentId: ?number): boolean => {
		const cid = Number(collectionId) || 0;
		const pid = Number(parentId) || 0;
		if (!state || cid <= 0 || pid <= 0)
		{
			return false;
		}

		return shared()
			? state.isSharedChildrenLoading?.(cid, pid) === true
			: state.isLoadingChildren?.(cid, pid) === true
		;
	};

	const hasNextOf = (collectionId: ?number, parentId: ?number): boolean => {
		const cid = Number(collectionId) || 0;
		const pid = Number(parentId) || 0;
		if (!state || cid <= 0 || pid <= 0)
		{
			return false;
		}

		return shared()
			? state.hasNextSharedChildren?.(cid, pid) === true
			: state.hasNextChildren?.(cid, pid) === true
		;
	};

	const load = (collectionId: ?number, parentId: ?number): void => {
		const cid = Number(collectionId) || 0;
		const pid = Number(parentId) || 0;
		if (!store || cid <= 0 || pid <= 0)
		{
			return;
		}

		if (shared())
		{
			void store.ensureSharedChildrenLoaded?.(cid, pid);

			return;
		}

		void store.ensureChildrenLoaded?.(cid, pid);
	};

	return {
		level(collectionId: ?number, parentId: ?number): Object
		{
			return {
				expanded: flags.expanded[keyOf(collectionId, parentId)] === true,
				loading: loadingOf(collectionId, parentId),
				cursor: hasNextOf(collectionId, parentId) ? { store: true } : null,
				items: itemsOf(collectionId, parentId),
			};
		},
		children(node: Object): Array<Object>
		{
			return itemsOf(node?.collectionId ?? null, node?.documentId ?? null);
		},
		isExpanded(node: Object): boolean
		{
			return flags.expanded[keyOf(node?.collectionId ?? null, node?.documentId ?? null)] === true;
		},
		toggle(node: Object): void
		{
			const collectionId = node?.collectionId ?? null;
			const parentId = node?.documentId ?? null;
			const key = keyOf(collectionId, parentId);
			const open = flags.expanded[key] !== true;
			flags.expanded[key] = open;

			if (open)
			{
				// A no-op on a branch the sidebar already holds.
				load(collectionId, parentId);
			}
		},
		ensure(collectionId: ?number, parentId: ?number = null): void
		{
			if (flags.expanded[keyOf(collectionId, parentId)] === true)
			{
				load(collectionId, parentId);
			}
		},
		loadMore(collectionId: ?number, parentId: ?number = null): void
		{
			const cid = Number(collectionId) || 0;
			const pid = Number(parentId) || 0;
			if (!store || cid <= 0 || pid <= 0 || loadingOf(cid, pid))
			{
				return;
			}

			if (shared())
			{
				void store.loadMoreSharedChildren?.(cid, pid);

				return;
			}

			void store.loadMoreChildren?.(cid, pid);
		},
		reset(): void
		{
			// Only the open flags are ours to drop: the documents belong to the sidebar and stay.
			flags.expanded = {};
		},
	};
}
