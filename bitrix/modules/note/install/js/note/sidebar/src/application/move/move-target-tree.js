import { Type } from 'main.core';
import { reactive } from 'ui.vue3';

import { type SidebarDocument } from '../../type';

export type MoveTargetDocument = {
	id: number,
	collectionId: number,
	parentId: number | null,
};

export type MoveTargetLink = { id: number, title: string };

export type MoveTargetPlace = { collectionId: number, parentId: number | null };

export type MoveTargetPage = { items: SidebarDocument[], nextCursor: Object | null };

export type MoveTargetDestination = {
	collectionId: number,
	parentId: number | null,
	placement: 'inside',
	targetId: number | null,
	position: null,
};

type Branch = {
	status: 'loading' | 'error' | 'loaded',
	items: SidebarDocument[],
	nextCursor: Object | null,
	// The page the last request asked for: what a retry asks for again.
	cursor: Object | null,
	request: number,
};

const ROOT_KEY = 'root';

function toId(value: mixed): number | null
{
	if (value === null || value === undefined || value === '')
	{
		return null;
	}

	const id = Number(value);

	return Number.isInteger(id) && id > 0 ? id : null;
}

function keyOf(parentId: number | null): string
{
	return parentId === null ? ROOT_KEY : String(parentId);
}

// The places the "Move article" window offers: a base, its root and its articles read a page per level.
// The window draws it with the rows of the sidebar, but the data is its own - the branches of the sidebar
// hold other cursors and other answers, and are never borrowed. Every answer belongs to the base it was
// asked in: once another base is opened, whatever was on its way for the previous one is dropped.
export class MoveTargetTree
{
	state: {
		collectionId: number | null,
		chain: 'ready' | 'loading' | 'failed',
		selection: { parentId: number | null } | null,
		expanded: { [number]: boolean },
		branches: { [string]: Branch },
		pinned: { [string]: SidebarDocument[] },
		// Where the article stands by the chain the window opened on; null until the chain is known.
		origin: MoveTargetPlace | null,
		// The window has just opened: the root and every level of the chain are on their way. The tree is
		// shown once all of them have answered, so that it does not grow level by level under the eye.
		opening: boolean,
	};

	#loadBranch: (collectionId: number, parentId: number | null, cursor: Object | null) => Promise<MoveTargetPage>;
	#documents: MoveTargetDocument[];
	// The articles being moved and the rows the rule of the caller leaves out: none of them is a place, and
	// none of them opens, so nothing nested in them is ever on screen.
	#excluded: Set<number>;
	#excludeRow: (item: SidebarDocument) => boolean;
	// The place all the articles share, when the caller knows it better than the articles do.
	#place: MoveTargetPlace | null;
	#locate: () => MoveTargetPlace | null;
	#generation: number = 0;
	#requests: number = 0;
	// The levels the opening waits for.
	#awaited: Set<string> = new Set();

	// One article (`document`) or many (`documents`). `locate` tells where the one article stands as the
	// page knows it now, if it knows: the sidebar may see it moved while the window is open. `excludeRow`
	// leaves out more rows than the articles themselves; `place` is where all of them stand.
	constructor({ loadBranch, document = null, documents = null, excludeRow = null, place = null, locate = null }: {
		loadBranch: (collectionId: number, parentId: number | null, cursor: Object | null) => Promise<MoveTargetPage>,
		document?: MoveTargetDocument | null,
		documents?: MoveTargetDocument[] | null,
		excludeRow?: ((item: SidebarDocument) => boolean) | null,
		place?: MoveTargetPlace | null,
		locate?: (() => MoveTargetPlace | null) | null,
	})
	{
		this.#loadBranch = loadBranch;
		this.#locate = Type.isFunction(locate) ? locate : () => null;
		this.#excludeRow = Type.isFunction(excludeRow) ? excludeRow : () => false;
		this.#documents = (Type.isArray(documents) ? documents : [document]).map((item) => ({
			id: toId(item?.id),
			collectionId: toId(item?.collectionId),
			parentId: toId(item?.parentId),
		}));
		this.#excluded = new Set(this.#documents.map((item) => item.id).filter((id) => id !== null));
		this.#place = Type.isPlainObject(place)
			? { collectionId: toId(place.collectionId), parentId: toId(place.parentId) }
			: null
		;
		this.state = reactive({
			collectionId: null,
			chain: 'ready',
			selection: null,
			expanded: {},
			branches: {},
			pinned: {},
			origin: null,
			opening: false,
		});
	}

	// Opens a base on the place of the article: the chain of its ancestors (root first, the parent last)
	// is opened and its parent chosen. A chain still on its way closes the choice until it comes; one that
	// never comes leaves the root of the base with nothing chosen, and is not asked for again.
	open(collectionId: number | null, chain: MoveTargetLink[] | Promise<MoveTargetLink[]> | null = null): void
	{
		this.#reset(collectionId);
		this.state.origin = null;
		if (this.state.collectionId === null)
		{
			return;
		}

		this.state.opening = true;
		this.#load(null);

		if (Type.isArray(chain))
		{
			this.#applyChain(chain);

			return;
		}

		if (!chain || !Type.isFunction(chain.then))
		{
			return;
		}

		const generation = this.#generation;
		this.state.chain = 'loading';
		Promise.resolve(chain)
			.then((links) => {
				if (generation !== this.#generation)
				{
					return;
				}

				if (!Type.isArray(links))
				{
					throw new TypeError('No chain of ancestors');
				}

				this.state.chain = 'ready';
				this.#applyChain(links);
			})
			.catch(() => {
				if (generation === this.#generation)
				{
					this.state.chain = 'failed';
					this.#settleOpening();
				}
			})
		;
	}

	// Another base picked in the window: its root, nothing chosen in it yet.
	setCollection(collectionId: number | null): void
	{
		if (toId(collectionId) === this.state.collectionId)
		{
			return;
		}

		this.#reset(collectionId);
		if (this.state.collectionId !== null)
		{
			this.#load(null);
		}
	}

	toggle(doc: SidebarDocument | number): void
	{
		const id = toId(Type.isObject(doc) ? doc.id : doc);
		if (id === null || !this.isSelectable(id))
		{
			return;
		}

		if (this.state.expanded[id])
		{
			delete this.state.expanded[id];

			return;
		}

		this.state.expanded[id] = true;
		if (!this.state.branches[keyOf(id)])
		{
			this.#load(id);
		}
	}

	loadMore(parentId: number | null): void
	{
		const id = toId(parentId);
		const branch = this.state.branches[keyOf(id)];
		if (branch?.status !== 'loaded' || branch.nextCursor === null)
		{
			return;
		}

		this.#load(id, branch.nextCursor);
	}

	// A failed page is asked for again; a level that was read is read anew from its first page.
	retry(parentId: number | null): void
	{
		const id = toId(parentId);
		const branch = this.state.branches[keyOf(id)];
		if (this.state.collectionId === null || branch?.status === 'loading')
		{
			return;
		}

		this.#load(id, branch?.status === 'error' ? branch.cursor : null);
	}

	select(parentId: number | null): boolean
	{
		if (this.state.chain === 'loading' || this.state.collectionId === null)
		{
			return false;
		}

		const id = toId(parentId);
		if (id !== null && !this.isSelectable(id))
		{
			return false;
		}

		this.state.selection = { parentId: id };

		return true;
	}

	// The article itself is no place for it, and neither is anything nested in it: the row of the article
	// never opens, so nothing nested in it is ever on screen. The same goes for every row left out.
	isSelectable(id: number | null): boolean
	{
		return !this.#excluded.has(toId(id));
	}

	canSubmit(place: MoveTargetPlace | null = null): boolean
	{
		const selection = this.state.selection;
		if (this.state.chain === 'loading' || this.state.collectionId === null || selection === null)
		{
			return false;
		}

		const current = this.currentPlace(place);

		return current === null
			|| current.collectionId !== this.state.collectionId
			|| current.parentId !== selection.parentId
		;
	}

	// The place of the article: the one given, else the one the page knows now, else the one of the chain the
	// choice was preselected by, and only without any of them the place the article was opened with. Many
	// articles have a place only when they all stand in one; null otherwise.
	currentPlace(place: MoveTargetPlace | null = null): MoveTargetPlace | null
	{
		if (this.#documents.length !== 1)
		{
			return place ?? this.#place ?? this.#sharedPlace();
		}

		const current = place ?? this.#locate() ?? this.state.origin ?? this.#documents[0];

		return { collectionId: toId(current.collectionId), parentId: toId(current.parentId) };
	}

	isCurrentPlace(parentId: number | null): boolean
	{
		const current = this.currentPlace();

		return this.state.collectionId !== null
			&& current !== null
			&& current.collectionId === this.state.collectionId
			&& current.parentId === toId(parentId)
		;
	}

	// Last among the children of the chosen parent: the server puts it there when no position is given.
	destination(): MoveTargetDestination | null
	{
		const selection = this.state.selection;
		if (selection === null || this.state.collectionId === null)
		{
			return null;
		}

		return {
			collectionId: this.state.collectionId,
			parentId: selection.parentId,
			placement: 'inside',
			targetId: selection.parentId,
			position: null,
		};
	}

	// Forgets the chosen place, saying which level it stood in - the one to read again when the place is gone.
	// A gone place that was a link of the chain is unpinned too: the level read anew no longer brings it.
	dropSelection(): { parentId: number | null } | null
	{
		const selection = this.state.selection;
		this.state.selection = null;
		if (selection === null)
		{
			return null;
		}

		if (selection.parentId === null)
		{
			return { parentId: null };
		}

		const holder = this.#holderOf(selection.parentId);
		this.#forget(selection.parentId);

		return holder === undefined ? null : { parentId: holder };
	}

	// A link of the chain stands in its level from the start, after what was read there, until the page
	// that holds it arrives: then it is drawn in its own place, once.
	childrenOf(parentId: number | null): SidebarDocument[]
	{
		const key = keyOf(toId(parentId));
		const items = this.state.branches[key]?.items ?? [];
		const pinned = this.state.pinned[key] ?? [];
		if (pinned.length === 0)
		{
			return items;
		}

		const present = new Set(items.map((item) => item.id));

		return [...items, ...pinned.filter((link) => !present.has(link.id))];
	}

	isLoading(parentId: number | null): boolean
	{
		return this.state.branches[keyOf(toId(parentId))]?.status === 'loading';
	}

	hasNext(parentId: number | null): boolean
	{
		const branch = this.state.branches[keyOf(toId(parentId))];

		return branch?.status === 'loaded' && branch.nextCursor !== null;
	}

	branchError(parentId: number | null): boolean
	{
		return this.state.branches[keyOf(toId(parentId))]?.status === 'error';
	}

	#sharedPlace(): MoveTargetPlace | null
	{
		const [first] = this.#documents;
		if (!first || first.collectionId === null)
		{
			return null;
		}

		const shared = this.#documents.every((item) => {
			return item.collectionId === first.collectionId && item.parentId === first.parentId;
		});

		return shared ? { collectionId: first.collectionId, parentId: first.parentId } : null;
	}

	#reset(collectionId: number | null): void
	{
		this.#generation += 1;
		this.#awaited = new Set();
		this.state.opening = false;
		this.state.collectionId = toId(collectionId);
		this.state.chain = 'ready';
		this.state.selection = null;
		this.state.expanded = {};
		this.state.branches = {};
		this.state.pinned = {};
	}

	#applyChain(links: MoveTargetLink[]): void
	{
		const collectionId = this.state.collectionId;
		let parentId = null;
		for (const link of links)
		{
			const id = toId(link?.id);
			if (id === null)
			{
				continue;
			}

			const key = keyOf(parentId);
			this.state.pinned[key] = [
				...(this.state.pinned[key] ?? []),
				{ id, collectionId, parentId, title: String(link.title ?? ''), hasChildren: true },
			];
			this.state.expanded[id] = true;
			this.#load(id);
			parentId = id;
		}

		this.state.selection = { parentId };
		this.state.origin = { collectionId, parentId };
		this.#settleOpening();
	}

	// The opening is over once the chain is known (or never will be) and the root and every level of the
	// chain have answered, whether with a page or with an error.
	#settleOpening(): void
	{
		if (!this.state.opening || this.state.chain === 'loading')
		{
			return;
		}

		for (const key of this.#awaited)
		{
			if (this.state.branches[key]?.status === 'loading')
			{
				return;
			}
		}

		this.#awaited = new Set();
		this.state.opening = false;
	}

	#excludeRows(items: SidebarDocument[]): void
	{
		for (const item of items)
		{
			if (this.#excludeRow(item))
			{
				this.#excluded.add(item.id);
			}
		}
	}

	// Takes a gone place out of the chain and closes it, with the links the chain pinned below it.
	#forget(id: number): void
	{
		const key = keyOf(id);
		const below = this.state.pinned[key] ?? [];
		for (const level of Object.keys(this.state.pinned))
		{
			this.state.pinned[level] = this.state.pinned[level].filter((link) => link.id !== id);
		}

		delete this.state.pinned[key];
		delete this.state.branches[key];
		delete this.state.expanded[id];
		for (const link of below)
		{
			this.#forget(link.id);
		}
	}

	#holderOf(id: number): number | null | undefined
	{
		const keys = new Set([...Object.keys(this.state.branches), ...Object.keys(this.state.pinned)]);
		for (const key of keys)
		{
			const parentId = key === ROOT_KEY ? null : Number(key);
			if (this.childrenOf(parentId).some((item) => item.id === id))
			{
				return parentId;
			}
		}

		return undefined;
	}

	#load(parentId: number | null, cursor: Object | null = null): void
	{
		const collectionId = this.state.collectionId;
		const generation = this.#generation;
		const key = keyOf(parentId);
		const previous = this.state.branches[key];
		this.#requests += 1;
		const request = this.#requests;

		if (this.state.opening)
		{
			this.#awaited.add(key);
		}

		this.state.branches[key] = {
			status: 'loading',
			items: cursor === null ? [] : (previous?.items ?? []),
			nextCursor: null,
			cursor,
			request,
		};

		const isCurrent = (): boolean => {
			return generation === this.#generation && this.state.branches[key]?.request === request;
		};

		let answer = null;
		try
		{
			answer = Promise.resolve(this.#loadBranch(collectionId, parentId, cursor));
		}
		catch (error)
		{
			answer = Promise.reject(error);
		}

		answer
			.then((page: MoveTargetPage) => {
				if (!isCurrent())
				{
					return;
				}

				const branch = this.state.branches[key];
				branch.items = mergeItems(branch.items, page?.items, collectionId, parentId);
				this.#excludeRows(branch.items);
				branch.nextCursor = Type.isPlainObject(page?.nextCursor) ? page.nextCursor : null;
				branch.status = 'loaded';
				this.#settleOpening();
			})
			.catch(() => {
				if (isCurrent())
				{
					this.state.branches[key].status = 'error';
					this.#settleOpening();
				}
			})
		;
	}
}

function mergeItems(
	current: SidebarDocument[],
	incoming: mixed,
	collectionId: number,
	parentId: number | null,
): SidebarDocument[]
{
	const merged = [...current];
	const present = new Set(current.map((item) => item.id));
	for (const item of Type.isArray(incoming) ? incoming : [])
	{
		const id = toId(item?.id);
		if (id === null || present.has(id))
		{
			continue;
		}

		present.add(id);
		merged.push({ ...item, id, collectionId, parentId });
	}

	return merged;
}
