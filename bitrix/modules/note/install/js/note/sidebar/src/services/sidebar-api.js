import { Type } from 'main.core';
import { readPublicTree } from 'note.client';
import type {
	Collection,
	DocumentPath,
	DocumentPathAncestor,
	GlobalPermissions,
	MovedDocumentPath,
	RowRightsFields,
	SidebarDocument,
} from '../type';

const PAGE_SIZE = 50;
// Documents one Shift-click puts on the screen at most, as the server counts them.
const SUBTREE_CAP = 200;
// The public read actions. Neither takes a knowledge base: the link points at exactly
// one, and the pre-filter of the contour has already checked it.
const PUBLIC_ACTION_COLLECTION = 'note.external.CollectionController.get';
const PUBLIC_ACTION_LIST_BY_PARENT = 'note.external.DocumentController.listByParent';
// Mirror of SubscriptionController::MAX_STATES_BATCH - the ceiling the endpoint silently trims to.
const STATES_BATCH_SIZE = 200;

type CollectionCursor = { position: number, id: number };
// `throughId`: the page goes on until that base, so a base far down the list is reached in one read.
type ListCollectionsParams = { limit?: number, cursor?: CollectionCursor | null, throughId?: number | null };
type ListCollectionsResult = {
	items: Collection[],
	hasNextPage: boolean,
	nextCursor: CollectionCursor | null,
	permissions: GlobalPermissions | null,
};

type RawCollectionListResponse = {
	items: Object[],
	nextCursor?: Object | null,
	permissions?: Object,
};

type RawDocumentListResponse = {
	documents: Object[],
	nextOffset?: number,
};

type RawDocumentResponse = {
	id?: number | string,
	collectionId?: number | string,
	parentId?: number | string | null,
	title?: string,
	position?: number | string,
	hasChildren?: boolean,
	isArchived?: boolean,
};

type RawCollectionResponse = {
	id?: number | string,
	name?: string,
	position?: number | string,
	canEditCollection?: boolean,
	canManagePermissions?: boolean,
};

type MoveDocumentResult = {
	id: number,
	position: number,
	affectedPositions: { id: number, position: number }[],
	// Null from a server that does not answer with the path.
	path: MovedDocumentPath | null,
	// The nested articles stayed and rose to the place the article left.
	childrenLifted: boolean,
};

type ApiClient = {
	run(action: string, data?: Object): Promise<mixed>,
};

// Cursor and target of the favorites list. entityType is the server's own wording.
type FavoriteCursor = { position: number, id: number };
type FavoriteTarget = { entityType: string, entityId: number };
export type FavoriteNotifyState = {
	mode: string | null,
	subscribed: boolean,
	muted: boolean,
	inherited: boolean,
	inheritedSource: string | null,
	notified: boolean,
};
type FavoriteRow = {
	id: number,
	entityType: string,
	entityId: number,
	title: string,
	position: number,
	collectionId: number,
	parentId: number | null,
	hasChildren: boolean,
	expandVia: string,
	notify: FavoriteNotifyState,
	...RowRightsFields,
};
// DTO-01. A favorites row minus the position - the list has no order to keep - plus the star of the
// article, which a row of this list cannot be assumed to carry.
type SubscriptionCursor = { id: number };
type SubscriptionRow = {
	id: number,
	entityType: string,
	entityId: number,
	title: string,
	emoji: string | null,
	collectionId: number,
	parentId: number | null,
	hasChildren: boolean,
	expandVia: string,
	isFavorite: boolean,
	notify: FavoriteNotifyState,
	...RowRightsFields,
};
type ListCount = { count: number, cap: number };
// A top-level row of "Shared with me": whether it is new to the reader, who shared it and when.
type SharedRootDocument = SidebarDocument & {
	isUnread: boolean,
	sharedBy: string,
	sharedAt: number | null,
};
type BranchCursor = { position: number, id: number };
type BranchPlace = { collectionId: number, parentId: number | null };
export type BranchesResult = {
	branches: { [key: string]: { documents: SidebarDocument[], nextCursor: BranchCursor | null } },
	gone: number[],
	goneCollections: number[],
	deferred: BranchPlace[],
};
export type SubtreeResult = {
	branches: { [key: string]: { documents: SidebarDocument[], nextCursor: BranchCursor | null } },
	expanded: number[],
};
// Both counters of the mode switch, carried by a page of either list when asked for (withCounts).
type ListCounts = { favorites: ListCount, subscriptions: ListCount };

export class SidebarApi
{
	#client: ApiClient;

	// The circuit is asked of the layer of requests, not of the components: a visitor gets 401 on
	// every combat reading, and a refusal in the middle of the panel reads as a broken list rather
	// than as an absent right.
	#publicMode: boolean = false;
	// The one base of a link, as its reading named it: the tree of the link carries no base on its nodes.
	#publicCollectionId: number | null = null;

	constructor(client: ApiClient, { publicMode = false }: { publicMode?: boolean } = {})
	{
		this.#client = client;
		this.#publicMode = publicMode === true;
	}

	async listCollections(
		{ limit = PAGE_SIZE, cursor = null, throughId = null }: ListCollectionsParams = {},
	): Promise<ListCollectionsResult>
	{
		if (this.#publicMode)
		{
			return this.#loadPublicCollection();
		}

		const params: Object = { limit };
		if (cursor !== null && Type.isPlainObject(cursor))
		{
			params.afterPosition = cursor.position;
			params.afterId = cursor.id;
		}

		if (Number.isInteger(throughId) && throughId > 0)
		{
			params.throughId = throughId;
		}

		const data: RawCollectionListResponse = await this.#client.run('note.infrastructure.CollectionController.list', params);
		if (!Type.isPlainObject(data) || !Array.isArray(data.items))
		{
			return { items: [], hasNextPage: false, nextCursor: null, permissions: null };
		}

		const normalizedItems = data.items
			.map((item) => this.#normalizeCollection(item))
			.filter((item) => item !== null)
		;

		const nextCursor = Type.isPlainObject(data.nextCursor) ? data.nextCursor : null;

		return {
			items: normalizedItems,
			hasNextPage: nextCursor !== null,
			nextCursor,
			permissions: this.#normalizeGlobalPermissions(data.permissions),
		};
	}

	// `fallbackToTree: false` - a failed listing is reported as such instead of being answered from
	// the whole tree, for a reader that pages every level on its own.
	async listDocumentsByParent(
		collectionId: number,
		parentId: number | null = null,
		{ limit = PAGE_SIZE, cursor = null, fallbackToTree = true }: {
			limit?: number,
			cursor?: Object | null,
			fallbackToTree?: boolean,
		} = {},
	): Promise<{ items: SidebarDocument[], hasNextPage: boolean, nextCursor: Object | null }>
	{
		try
		{
			// The public action takes no knowledge base - the link points at exactly one - and takes its
			// cursor whole, the way the public list of articles does.
			const params: Object = this.#publicMode
				? { parentId, limit }
				: { collectionId, parentId, limit }
			;
			if (cursor !== null && Type.isPlainObject(cursor))
			{
				if (this.#publicMode)
				{
					params.afterCursor = cursor;
				}
				else
				{
					params.afterPosition = cursor.position;
					params.afterId = cursor.id;
				}
			}

			const data: RawDocumentListResponse = await this.#client.run(
				this.#publicMode
					? PUBLIC_ACTION_LIST_BY_PARENT
					: 'note.infrastructure.DocumentController.listByParent',
				params,
			);

			if (!Type.isPlainObject(data) || !Array.isArray(data.documents))
			{
				throw new TypeError('Invalid listByParent response');
			}

			const nextCursor = Type.isPlainObject(data.nextCursor) ? data.nextCursor : null;

			return {
				items: data.documents
					.map((item) => (
						this.#publicMode ? this.#normalizePublicDocument(item) : this.#normalizeDocument(item)
					))
					.filter((item) => item !== null),
				hasNextPage: nextCursor !== null,
				nextCursor,
			};
		}
		catch (error)
		{
			if (fallbackToTree === false)
			{
				throw error;
			}

			const allDocs = await this.#loadParentFromTree(collectionId, parentId);

			return {
				items: allDocs,
				hasNextPage: false,
				nextCursor: null,
			};
		}
	}

	// The open branches of the tree of bases in one request: the remembered bases and documents, and the keys
	// of the branches already in hand ("<cid>:<pid|root>"), which count as open but are not read again. The
	// server decides what is still visible and where the reader still has the right to look.
	async listBranches(
		{ collectionIds = [], documents = [], loaded = [] }: {
			collectionIds?: number[],
			documents?: Array<{ id: number, collectionId: number }>,
			loaded?: string[],
		} = {},
	): Promise<BranchesResult>
	{
		if (this.#publicMode)
		{
			return this.#listPublicBranches(collectionIds, documents);
		}

		const data: mixed = await this.#client.run('note.infrastructure.DocumentController.listBranches', {
			collectionIds,
			documents,
			loaded,
		});
		if (!Type.isPlainObject(data) || !this.#isBranchMap(data.branches))
		{
			throw new TypeError('Invalid listBranches response');
		}

		return {
			branches: this.#normalizeBranches(data.branches),
			gone: this.#positiveInts(data.gone),
			goneCollections: this.#positiveInts(data.goneCollections),
			deferred: (Array.isArray(data.deferred) ? data.deferred : [])
				.map((place) => ({
					collectionId: this.#toPositiveInt(place?.collectionId),
					parentId: this.#toNullableInt(place?.parentId),
				}))
				.filter((place) => place.collectionId !== null),
		};
	}

	// Shift with the arrow: the branch with everything inside it, as far as the cap reaches. A branch opens only
	// whole within what is left of the cap; deeper ones stay closed. `expanded` - the documents whose branches
	// opened, the root of a base not among them.
	async listSubtree(
		collectionId: number,
		documentId: number | null = null,
	): Promise<SubtreeResult>
	{
		if (this.#publicMode)
		{
			return this.#listPublicSubtree(collectionId, documentId);
		}

		const params: Object = { collectionId };
		if (documentId !== null)
		{
			params.documentId = documentId;
		}
		const data: mixed = await this.#client.run('note.infrastructure.DocumentController.listSubtree', params);
		if (!Type.isPlainObject(data) || !this.#isBranchMap(data.branches))
		{
			throw new TypeError('Invalid listSubtree response');
		}

		return { branches: this.#normalizeBranches(data.branches), expanded: this.#positiveInts(data.expanded) };
	}

	// The whole tree is in hand, so a branch is counted whole: the visitor sees it without pages.
	async #listPublicSubtree(
		collectionId: number,
		documentId: number | null,
	): Promise<SubtreeResult>
	{
		const childrenOf = await this.#readPublicChildren();
		const branches = {};
		const expanded = [];
		let remaining = SUBTREE_CAP;
		let level = [documentId];
		while (level.length > 0 && remaining > 0)
		{
			const next = [];
			for (const parentId of level)
			{
				const rows = (childrenOf.get(parentId) ?? [])
					.map((node) => this.#normalizeTreeNode(node, parentId, collectionId))
					.filter((row) => row !== null)
				;
				if (rows.length === 0 || rows.length > remaining)
				{
					continue;
				}

				this.#sortDocumentsByPosition(rows);
				const key = `${collectionId}:${parentId === null ? 'root' : parentId}`;
				branches[key] = { documents: rows, nextCursor: null };
				remaining -= rows.length;
				if (parentId !== null)
				{
					expanded.push(parentId);
				}
				rows.forEach((row) => next.push(row.id));
			}
			level = next;
		}

		return { branches, expanded };
	}

	// The tree of the base of a link by parent, the roots under null.
	async #readPublicChildren(): Promise<Map<number | null, Object[]>>
	{
		const childrenOf = new Map();
		const stack = [...await this.#readTree(0)];
		while (stack.length > 0)
		{
			const node = stack.pop();
			const parentId = this.#toNullableInt(node?.parentId);
			if (!childrenOf.has(parentId))
			{
				childrenOf.set(parentId, []);
			}
			childrenOf.get(parentId).push(node);
			this.#pushNodeChildren(stack, node);
		}

		return childrenOf;
	}

	// The visitor of a link has the whole tree of its base already - the same one the list of articles and the
	// breadcrumb read - so the branches are cut from it here and no request is made.
	async #listPublicBranches(
		collectionIds: number[],
		documents: Array<{ id: number, collectionId: number }>,
	): Promise<BranchesResult>
	{
		const childrenOf = await this.#readPublicChildren();
		const known = new Set();
		for (const nodes of childrenOf.values())
		{
			nodes.forEach((node) => known.add(Number(node?.id)));
		}

		const open = new Set(documents.map((document) => Number(document.id)));
		const branches = {};
		// The whole tree is in hand, so every open document is an anchor of its own, not only the ones
		// a base leads to.
		const queue = [
			...collectionIds.map((collectionId) => ({ collectionId, parentId: null })),
			...documents
				.filter((document) => known.has(Number(document.id)))
				.map((document) => ({ collectionId: Number(document.collectionId), parentId: Number(document.id) })),
		];
		for (let i = 0; i < queue.length; i++)
		{
			const { collectionId, parentId } = queue[i];
			const key = `${collectionId}:${parentId === null ? 'root' : parentId}`;
			if (branches[key])
			{
				continue;
			}

			const rows = (childrenOf.get(parentId) ?? [])
				.map((node) => this.#normalizeTreeNode(node, parentId, collectionId))
				.filter((row) => row !== null)
			;
			this.#sortDocumentsByPosition(rows);
			branches[key] = { documents: rows, nextCursor: null };
			rows.filter((row) => open.has(row.id)).forEach((row) => queue.push({ collectionId, parentId: row.id }));
		}

		return {
			branches,
			gone: [...open].filter((id) => !known.has(id)),
			goneCollections: [],
			deferred: [],
		};
	}

	// PHP sends an empty map as [].
	#isBranchMap(value: mixed): boolean
	{
		return Type.isPlainObject(value) || (Array.isArray(value) && value.length === 0);
	}

	#normalizeBranches(
		branches: Object,
	): { [key: string]: { documents: SidebarDocument[], nextCursor: Object | null } }
	{
		const result = {};
		for (const [key, page] of Object.entries(branches))
		{
			if (!Type.isPlainObject(page) || !Array.isArray(page.documents))
			{
				continue;
			}

			result[key] = {
				documents: page.documents.map((item) => this.#normalizeDocument(item)).filter((item) => item !== null),
				nextCursor: Type.isPlainObject(page.nextCursor) ? page.nextCursor : null,
			};
		}

		return result;
	}

	#positiveInts(values: mixed): number[]
	{
		return (Array.isArray(values) ? values : [])
			.map((value) => this.#toPositiveInt(value))
			.filter((value) => value !== null)
		;
	}

	// Flat top level of the section, newest grant first; children are read per parent. The cursor is
	// {sharedAt, id}. The count of new rows comes with the first page only.
	async listAccessibleTree(
		{ limit = PAGE_SIZE, afterCursor = null }: { limit?: number, afterCursor?: Object | null } = {},
	): Promise<{ documents: SharedRootDocument[], nextCursor: Object | null, unread: ListCount | null }>
	{
		const params: Object = { limit };
		const isFirstPage = !Type.isPlainObject(afterCursor);
		if (!isFirstPage)
		{
			params.afterCursor = afterCursor;
		}

		const data: mixed = await this.#client.run('note.infrastructure.DocumentController.listAccessibleTree', params);
		if (!Type.isPlainObject(data) || !Array.isArray(data.documents))
		{
			return { documents: [], nextCursor: null, unread: null };
		}

		const documents = data.documents
			.map((row) => this.#normalizeSharedRootDocument(row))
			.filter((row) => row !== null)
		;

		return {
			documents,
			nextCursor: this.#normalizeSharedCursor(data.nextCursor),
			unread: isFirstPage && Type.isPlainObject(data.unread) ? this.#normalizeCount(data.unread) : null,
		};
	}

	async markAllSharedSeen(): Promise<void>
	{
		await this.#client.run('note.infrastructure.DocumentController.markAccessibleTreeSeen', {});
	}

	#normalizeSharedRootDocument(row: mixed): SharedRootDocument | null
	{
		const document = this.#normalizeDocument(row);
		if (document === null)
		{
			return null;
		}

		return {
			...document,
			isUnread: row.isUnread === true,
			sharedBy: Type.isString(row.sharedBy) ? row.sharedBy : '',
			sharedAt: this.#toNullableInt(row.sharedAt),
		};
	}

	// Direct children of one node of the accessible tree. Separate from listByParent,
	// which gates on collection VIEW — a right this section's users do not hold by definition.
	// The cursor is per-parent {position, id}, exactly like the collection tree's.
	async listAccessibleChildren(
		collectionId: number,
		parentId: number,
		{ limit = PAGE_SIZE, cursor = null }: { limit?: number, cursor?: Object | null } = {},
	): Promise<{ items: SidebarDocument[], hasNextPage: boolean, nextCursor: Object | null }>
	{
		const params: Object = { collectionId, parentId, limit };
		if (cursor !== null && Type.isPlainObject(cursor))
		{
			params.afterCursor = cursor;
		}

		const data: mixed = await this.#client.run('note.infrastructure.DocumentController.listAccessibleChildren', params);
		if (!Type.isPlainObject(data) || !Array.isArray(data.documents))
		{
			return { items: [], hasNextPage: false, nextCursor: null };
		}

		const nextCursor = Type.isPlainObject(data.nextCursor) ? data.nextCursor : null;

		return {
			items: data.documents
				.map((item) => this.#normalizeSharedChild(item))
				.filter((item) => item !== null),
			hasNextPage: nextCursor !== null,
			nextCursor,
		};
	}

	// Only a top-level row of the section can be new: the flag is dropped below it.
	#normalizeSharedChild(row: mixed): SidebarDocument | null
	{
		const document = this.#normalizeDocument(row);
		if (document !== null)
		{
			delete document.isUnread;
		}

		return document;
	}

	// The remembered open branches of "Shared with me", keyed as the section stores them (sharedKey).
	async listAccessibleBranches(documentIds: number[]): Promise<{
		branches: { [key: string]: { documents: SidebarDocument[], nextCursor: BranchCursor | null } },
		gone: number[],
		deferred: Array<{ collectionId: number, parentId: number }>,
	}>
	{
		const data: mixed = await this.#client.run(
			'note.infrastructure.DocumentController.listAccessibleBranches',
			{ documentIds },
		);
		if (!Type.isPlainObject(data) || !this.#isBranchMap(data.branches))
		{
			throw new TypeError('Invalid listAccessibleBranches response');
		}

		return {
			branches: this.#normalizeBranches(data.branches),
			gone: this.#positiveInts(data.gone),
			deferred: (Array.isArray(data.deferred) ? data.deferred : [])
				.map((place) => ({
					collectionId: this.#toPositiveInt(place?.collectionId),
					parentId: this.#toPositiveInt(place?.parentId),
				}))
				.filter((place) => place.collectionId !== null && place.parentId !== null),
		};
	}

	#normalizeSharedCursor(cursor: mixed): { sharedAt: number, id: number } | null
	{
		if (!Type.isPlainObject(cursor))
		{
			return null;
		}

		const sharedAt = this.#toInt(cursor.sharedAt);
		const id = this.#toPositiveInt(cursor.id);
		if (sharedAt === null || id === null)
		{
			return null;
		}

		return { sharedAt, id };
	}

	// One page of the personal favorites list. The end of the list is nextCursor === null:
	// the server refills a page whose rows the access filter dropped, so a short page is not the end.
	// `counts` is there only when asked for and answered: a server without it gets separate count reads.
	async listFavorites(
		{ limit = PAGE_SIZE, afterCursor = null, withCounts = false }: {
			limit?: number,
			afterCursor?: FavoriteCursor | null,
			withCounts?: boolean,
		} = {},
	): Promise<{
		items: FavoriteRow[],
		hasNextPage: boolean,
		nextCursor: FavoriteCursor | null,
		counts?: ListCounts,
	}>
	{
		const params: Object = { limit };
		if (Type.isPlainObject(afterCursor))
		{
			params.afterCursor = afterCursor;
		}

		if (withCounts === true)
		{
			params.withCounts = 1;
		}

		const data: mixed = await this.#client.run('note.infrastructure.FavoriteController.list', params);

		return this.#withCounts(this.normalizeFavoritePage(data), data);
	}

	// One page of the personal subscriptions list (API-01). A separate list, not a filtered view of
	// the favorites: it has no order of its own, so its cursor is the row id alone and the rows carry no
	// position. The end of the list is nextCursor === null, for the same reason it is above.
	async listSubscriptions(
		{ limit = PAGE_SIZE, afterCursor = null, withCounts = false }: {
			limit?: number,
			afterCursor?: SubscriptionCursor | null,
			withCounts?: boolean,
		} = {},
	): Promise<{ items: SubscriptionRow[], nextCursor: SubscriptionCursor | null, counts?: ListCounts }>
	{
		const params: Object = { limit };
		const cursor = this.#normalizeSubscriptionCursor(afterCursor);
		if (cursor !== null)
		{
			params.afterCursor = cursor;
		}

		if (withCounts === true)
		{
			params.withCounts = 1;
		}

		const data: mixed = await this.#client.run('note.infrastructure.SubscriptionController.list', params);
		if (!Type.isPlainObject(data) || !Array.isArray(data.items))
		{
			return { items: [], nextCursor: null };
		}

		return this.#withCounts({
			items: data.items
				.map((item) => this.#normalizeSubscriptionRow(item))
				.filter((item) => item !== null),
			nextCursor: this.#normalizeSubscriptionCursor(data.nextCursor),
		}, data);
	}

	#withCounts(page: Object, data: mixed): Object
	{
		const counts = Type.isPlainObject(data) ? data.counts : null;
		if (
			!Type.isPlainObject(counts)
			|| !Type.isPlainObject(counts.favorites)
			|| !Type.isPlainObject(counts.subscriptions)
		)
		{
			return page;
		}

		return {
			...page,
			counts: {
				favorites: this.#normalizeCount(counts.favorites),
				subscriptions: this.#normalizeCount(counts.subscriptions),
			},
		};
	}

	// Separate requests so the counters show before the lists are read. Failures throw rather than
	// return zero, so the caller keeps its previous count.
	async countFavorites(): Promise<{ count: number, cap: number }>
	{
		return this.#readCount('note.infrastructure.FavoriteController.count');
	}

	async countSubscriptions(): Promise<{ count: number, cap: number }>
	{
		return this.#readCount('note.infrastructure.SubscriptionController.count');
	}

	async #readCount(action: string): Promise<{ count: number, cap: number }>
	{
		const data: mixed = await this.#client.run(action, {});
		if (!Type.isPlainObject(data))
		{
			throw new TypeError(`${action} answered something other than a count`);
		}

		return this.#normalizeCount(data);
	}

	#normalizeCount(data: Object): ListCount
	{
		return {
			count: Math.max(0, Number(data.count) || 0),
			// Needed to tell "N" from "N+".
			cap: Math.max(0, Number(data.cap) || 0),
		};
	}

	// One mapper for both sources of a page: the list action and the payload the page carries
	// for the first one. Public because the store hydrates from the second without going through here.
	normalizeFavoritePage(
		data: mixed,
	): { items: FavoriteRow[], hasNextPage: boolean, nextCursor: FavoriteCursor | null }
	{
		if (!Type.isPlainObject(data) || !Array.isArray(data.items))
		{
			return { items: [], hasNextPage: false, nextCursor: null };
		}

		const nextCursor = this.#normalizeFavoriteCursor(data.nextCursor);

		return {
			items: data.items
				.map((item) => this.#normalizeFavoriteRow(item))
				.filter((item) => item !== null),
			hasNextPage: nextCursor !== null,
			nextCursor,
		};
	}

	// position is the ordinal of the insertion point (1 - first row); null puts the row first.
	// `item` is the finished row, in the shape `list` hands out - null when the object is not visible to
	// the caller any more (no rights, trashed, deleted), which is the caller's cue to re-read the list.
	async addFavorite(
		target: FavoriteTarget,
		position: number | null = null,
	): Promise<{
		id: number | null,
		position: number | null,
		affectedPositions: { id: number, position: number }[],
		item: FavoriteRow | null,
	}>
	{
		const data: mixed = await this.#client.run('note.infrastructure.FavoriteController.add', {
			entityType: target.entityType,
			entityId: target.entityId,
			position: this.#toNullableInt(position),
		});
		if (!Type.isPlainObject(data))
		{
			return { id: null, position: null, affectedPositions: [], item: null };
		}

		return {
			id: this.#toPositiveInt(data.id),
			position: this.#toInt(data.position),
			affectedPositions: this.#normalizeAffectedPositions(data.affectedPositions),
			item: this.normalizeFavoriteItem(data.item),
		};
	}

	// One row of the block from a source other than a page of the list: the answer to an add and the
	// push of one. Public for the same reason normalizeFavoritePage is - the store applies both.
	normalizeFavoriteItem(item: mixed): FavoriteRow | null
	{
		return this.#normalizeFavoriteRow(item);
	}

	// Reports the state that was taken away: the position the row stood at. A subscription is no
	// longer among it - taking a star off leaves the subscription alone (EVENT-01).
	async removeFavorite(target: FavoriteTarget): Promise<{ position: number | null } | null>
	{
		const data: mixed = await this.#client.run('note.infrastructure.FavoriteController.remove', {
			entityType: target.entityType,
			entityId: target.entityId,
		});
		if (!Type.isPlainObject(data) || !Type.isPlainObject(data.removed))
		{
			return null;
		}

		return { position: this.#toInt(data.removed.position) };
	}

	// Reorders one row of the personal list; the response carries the recomputed positions.
	async moveFavorite(
		target: FavoriteTarget,
		position: number | null,
	): Promise<{ position: number | null, affectedPositions: { id: number, position: number }[] }>
	{
		const data: mixed = await this.#client.run('note.infrastructure.FavoriteController.move', {
			entityType: target.entityType,
			entityId: target.entityId,
			position: this.#toNullableInt(position),
		});
		if (!Type.isPlainObject(data))
		{
			return { position: null, affectedPositions: [] };
		}

		return {
			position: this.#toInt(data.position),
			affectedPositions: this.#normalizeAffectedPositions(data.affectedPositions),
		};
	}

	// Subscription depth. Independent of the favorites list: the server accepts a depth on any
	// object the caller can read, whether or not it has a favorites row.
	setSubscription(target: FavoriteTarget, mode: string): Promise<mixed>
	{
		return this.#client.run('note.infrastructure.SubscriptionController.set', {
			scope: target.entityType,
			entityId: target.entityId,
			mode,
		});
	}

	// Removes the caller's own subscription row - both "off" and lifting a mute.
	removeSubscription(target: FavoriteTarget): Promise<mixed>
	{
		return this.#client.run('note.infrastructure.SubscriptionController.remove', {
			scope: target.entityType,
			entityId: target.entityId,
		});
	}

	// Coverage states of the documents of one knowledge base. Documents the user cannot see are
	// absent from the answer, so an absent key means "no bell", not "no coverage".
	//
	// Asked in batches: the endpoint answers for STATES_BATCH_SIZE ids and drops the rest without saying
	// so. A branch is read whole on every page it grows by, so past that many rows the tail would keep
	// its bells hidden - and nothing on either side would report it.
	async getSubscriptionStates(
		collectionId: number,
		documentIds: number[],
	): Promise<{ [string]: FavoriteNotifyState }>
	{
		const ids = (Array.isArray(documentIds) ? documentIds : [])
			.map((id) => this.#toPositiveInt(id))
			.filter((id) => id !== null)
		;
		if (ids.length === 0)
		{
			return {};
		}

		const batches = [];
		for (let offset = 0; offset < ids.length; offset += STATES_BATCH_SIZE)
		{
			batches.push(ids.slice(offset, offset + STATES_BATCH_SIZE));
		}

		const answers = await Promise.all(batches.map((batch) => this.#client.run(
			'note.infrastructure.SubscriptionController.getStates',
			{ collectionId, documentIds: batch },
		)));

		const states = {};
		for (const data: mixed of answers)
		{
			if (!Type.isPlainObject(data) || !Type.isPlainObject(data.states))
			{
				continue;
			}

			for (const [rawId, rawState] of Object.entries(data.states))
			{
				const id = this.#toPositiveInt(rawId);
				if (id !== null)
				{
					states[String(id)] = this.#normalizeNotifyState(rawState);
				}
			}
		}

		return states;
	}

	#normalizeFavoriteRow(row: mixed): FavoriteRow | null
	{
		if (!Type.isPlainObject(row))
		{
			return null;
		}

		const id = this.#toPositiveInt(row.id);
		const entityId = this.#toPositiveInt(row.entityId);
		const collectionId = this.#toPositiveInt(row.collectionId);
		const entityType = row.entityType === 'collection' || row.entityType === 'document' ? row.entityType : null;
		if (id === null || entityId === null || collectionId === null || entityType === null)
		{
			return null;
		}

		return {
			...row,
			id,
			entityType,
			entityId,
			title: String(row.title ?? ''),
			position: this.#toInt(row.position) ?? 0,
			collectionId,
			parentId: this.#toNullableInt(row.parentId),
			hasChildren: Boolean(row.hasChildren),
			expandVia: row.expandVia === 'accessibleTree' ? 'accessibleTree' : 'tree',
			notify: this.#normalizeNotifyState(row.notify),
			...this.#normalizeRowRights(row),
		};
	}

	// C1. A field the server did not send is a refusal: the row menu offers nothing it cannot back.
	// The pending mark is the client's own and never comes from a read.
	#normalizeRowRights(row: Object): RowRightsFields
	{
		return {
			canEditCollection: row.canEditCollection === true,
			canManagePermissions: row.canManagePermissions === true,
			canEdit: row.canEdit === true,
			isArchived: row.isArchived === true,
			collectionArchived: row.collectionArchived === true,
			rightsPending: false,
		};
	}

	// Coverage state of one row. Absent state reads as "no notifications" - the safe default.
	#normalizeNotifyState(notify: mixed): FavoriteNotifyState
	{
		const source = Type.isPlainObject(notify) ? notify : {};
		const inheritedSource = source.inheritedSource === 'subtree' || source.inheritedSource === 'collection'
			? source.inheritedSource
			: null
		;

		return {
			mode: this.#normalizeNotifyMode(source.mode),
			subscribed: Boolean(source.subscribed),
			muted: Boolean(source.muted),
			inherited: Boolean(source.inherited),
			inheritedSource,
			notified: Boolean(source.notified),
		};
	}

	#normalizeNotifyMode(mode: mixed): string | null
	{
		return ['self', 'subtree', 'all', 'muted'].includes(mode) ? mode : null;
	}

	// DTO-01 as the server hands it over: validated, never widened. The favorites normalizer is not
	// reused because it fills in a `position`, and a subscription row has none.
	#normalizeSubscriptionRow(row: mixed): SubscriptionRow | null
	{
		if (!Type.isPlainObject(row))
		{
			return null;
		}

		const id = this.#toPositiveInt(row.id);
		const entityId = this.#toPositiveInt(row.entityId);
		const collectionId = this.#toPositiveInt(row.collectionId);
		if (id === null || entityId === null || collectionId === null || row.entityType !== 'document')
		{
			return null;
		}

		return {
			id,
			entityType: row.entityType,
			entityId,
			title: String(row.title ?? ''),
			emoji: Type.isStringFilled(row.emoji) ? row.emoji : null,
			collectionId,
			parentId: this.#toNullableInt(row.parentId),
			hasChildren: Boolean(row.hasChildren),
			expandVia: row.expandVia === 'accessibleTree' ? 'accessibleTree' : 'tree',
			// The other fact about the article, carried by the row so its star is drawn from the server's
			// answer instead of from whichever favorites pages happen to be loaded.
			isFavorite: row.isFavorite === true,
			notify: this.#normalizeNotifyState(row.notify),
			...this.#normalizeRowRights(row),
		};
	}

	#normalizeSubscriptionCursor(cursor: mixed): SubscriptionCursor | null
	{
		if (!Type.isPlainObject(cursor))
		{
			return null;
		}

		const id = this.#toPositiveInt(cursor.id);

		return id === null ? null : { id };
	}

	#normalizeFavoriteCursor(cursor: mixed): FavoriteCursor | null
	{
		if (!Type.isPlainObject(cursor))
		{
			return null;
		}

		const position = this.#toInt(cursor.position);
		const id = this.#toPositiveInt(cursor.id);
		if (position === null || id === null)
		{
			return null;
		}

		return { position, id };
	}

	#normalizeAffectedPositions(rawList: mixed): { id: number, position: number }[]
	{
		const entries = [];
		for (const entry of Array.isArray(rawList) ? rawList : [])
		{
			if (!Type.isPlainObject(entry))
			{
				continue;
			}

			const entryId = this.#toPositiveInt(entry.id);
			const entryPosition = this.#toInt(entry.position);
			if (entryId === null || entryPosition === null)
			{
				continue;
			}

			entries.push({ id: entryId, position: entryPosition });
		}

		return entries;
	}

	async createCollection(name: string): Promise<Collection>
	{
		const data: RawCollectionResponse = await this.#client.run('note.infrastructure.CollectionController.create', { name, position: 0 });
		const normalized = this.#normalizeCollection(data);
		if (normalized)
		{
			return normalized;
		}

		const id = this.#toPositiveInt(data?.id);

		return {
			id: id ?? 0,
			name: String(name || ''),
			position: 0,
		};
	}

	updateCollection(id: number, name: string): Promise<mixed>
	{
		return this.#client.run('note.infrastructure.CollectionController.update', { id, name });
	}

	async setCollectionEmoji(id: number, emoji: ?string): Promise<{ id: number, emoji: ?string }>
	{
		const data: Object = await this.#client.run('note.infrastructure.CollectionController.setEmoji', { id, emoji });
		const answered = Type.isPlainObject(data) && Type.isStringFilled(data.emoji) ? data.emoji : null;

		return { id: this.#toPositiveInt(data?.id) ?? id, emoji: answered };
	}

	deleteCollection(id: number): Promise<mixed>
	{
		return this.#client.run('note.infrastructure.CollectionController.delete', { id });
	}

	archiveCollection(id: number): Promise<mixed>
	{
		return this.#client.run('note.infrastructure.CollectionController.archive', { id });
	}

	async getMyCollectionAccess(id: number): Promise<{
		collectionId: number,
		level: string,
		policyLevel: string,
		canEditCollection: boolean,
		canManagePermissions: boolean,
	} | null>
	{
		const data: mixed = await this.#client.run('note.infrastructure.CollectionController.getMyAccess', { id });
		if (!Type.isPlainObject(data))
		{
			return null;
		}

		return {
			collectionId: Number(data.collectionId) || id,
			level: typeof data.level === 'string' ? data.level : 'none',
			policyLevel: typeof data.policyLevel === 'string' ? data.policyLevel : 'none',
			canEditCollection: Boolean(data.canEditCollection),
			canManagePermissions: Boolean(data.canManagePermissions),
		};
	}

	async moveCollection(
		id: number,
		targetId: number,
		placement: 'before' | 'after',
	): Promise<{ position: number | null, affectedPositions: { id: number, position: number }[] }>
	{
		const data: mixed = await this.#client.run(
			'note.infrastructure.CollectionController.move',
			{ id, targetId, placement },
		);
		if (!Type.isPlainObject(data))
		{
			return { position: null, affectedPositions: [] };
		}

		return {
			position: this.#toInt(data.position),
			affectedPositions: this.#normalizeAffectedPositions(data.affectedPositions),
		};
	}

	async listManageableCollections(limit: number = 2): Promise<{ items: { id: number, name: string }[], hasMore: boolean }>
	{
		const data: mixed = await this.#client.run(
			'note.infrastructure.CollectionController.listManageableShort',
			{ limit },
		);

		if (!Type.isPlainObject(data) || !Array.isArray(data.items))
		{
			return { items: [], hasMore: false };
		}

		const items = data.items
			.map((item) => {
				if (!Type.isPlainObject(item))
				{
					return null;
				}
				const id = this.#toPositiveInt(item.id);
				if (id === null)
				{
					return null;
				}

				return { id, name: String(item.name ?? '') };
			})
			.filter((item) => item !== null)
		;

		return { items, hasMore: Boolean(data.hasMore) };
	}

	// The answer of the creation, made by note.core. The place asked for stands in for what the server
	// left out.
	static normalizeCreatedDocument(
		data: RawDocumentResponse,
		collectionId: number,
		parentId: number | null = null,
	): SidebarDocument
	{
		return new SidebarApi(null).#normalizeCreatedDocument(data, collectionId, parentId);
	}

	#normalizeCreatedDocument(
		data: RawDocumentResponse,
		collectionId: number,
		parentId: number | null,
	): SidebarDocument
	{
		const normalized = this.#normalizeDocument(Type.isPlainObject(data) ? { collectionId, parentId, ...data } : null);
		if (normalized)
		{
			return normalized;
		}

		const id = this.#toPositiveInt(data?.id);

		return {
			id: id ?? 0,
			collectionId: this.#toPositiveInt(collectionId) ?? 0,
			parentId: this.#toNullableInt(parentId),
			title: String(data?.title || ''),
			position: 0,
			hasChildren: false,
			isArchived: false,
		};
	}

	updateDocument(id: number, title: string): Promise<mixed>
	{
		return this.#client.run('note.infrastructure.DocumentController.update', { id, title });
	}

	deleteDocument(id: number, withNested: boolean = true): Promise<mixed>
	{
		return this.#client.run('note.infrastructure.DocumentController.delete', {
			id,
			withNested: withNested ? 1 : 0,
		});
	}

	archiveDocument(id: number, withNested: boolean = true): Promise<mixed>
	{
		return this.#client.run('note.infrastructure.DocumentController.archive', {
			id,
			withNested: withNested ? 1 : 0,
		});
	}

	restoreDocument(id: number): Promise<mixed>
	{
		return this.#client.run('note.infrastructure.DocumentController.restore', { id });
	}

	restoreAllDocuments(): Promise<mixed>
	{
		return this.#client.run('note.infrastructure.DocumentController.restoreAll', {});
	}

	// Archived articles back to the tree; with `withNested` their archived branch comes back with them.
	async restoreArchivedDocuments(documentIds: number[], withNested: boolean): Promise<{ processedCount: number }>
	{
		const data: Object = await this.#client.run('note.infrastructure.DocumentController.restoreMany', {
			documentIds,
			withNested: withNested ? 1 : 0,
		});

		return { processedCount: processedCountOf(data) };
	}

	// The roots of the deletions in the bin of a base, the freshest first. Every deleted article whose
	// parent is alive is the root of its own deletion, so the nested articles of a big one never push it out.
	async listRecycleBinRoots(
		{ collectionId, cursor = null, limit = PAGE_SIZE }: {
			collectionId: number,
			cursor?: Object | null,
			limit?: number,
		},
	): Promise<{
		items: Array<{ documentId: number, recycleBinEntryId: number, canRestore: boolean }>,
		nextCursor: Object | null,
	}>
	{
		const data: Object = await this.#client.run('note.infrastructure.RecycleBinController.level', {
			collectionId,
			parentId: null,
			cursor,
			limit,
		});
		const items = Type.isPlainObject(data) && Array.isArray(data.items) ? data.items : [];

		return {
			items: items.map((item) => ({
				documentId: Number(item?.documentId) || 0,
				recycleBinEntryId: Number(item?.recycleBinEntryId) || 0,
				canRestore: item?.canRestore === true,
			})),
			nextCursor: Type.isPlainObject(data?.nextCursor) ? data.nextCursor : null,
		};
	}

	// Deleted articles back from the bin to where they were.
	async restoreRecycledDocuments(recycleBinIds: number[], withNested: boolean): Promise<{ processedCount: number }>
	{
		const data: Object = await this.#client.run('note.infrastructure.RecycleBinController.restoreMany', {
			recycleBinIds,
			withNested: withNested ? 1 : 0,
		});

		return { processedCount: processedCountOf(data) };
	}

	async listArchivedDocuments(
		{ limit = PAGE_SIZE, cursor = null }: { limit?: number, cursor?: Object | null } = {},
	): Promise<{ items: Object[], hasNextPage: boolean, nextCursor: Object | null }>
	{
		const params: Object = { limit };
		if (cursor !== null && Type.isPlainObject(cursor))
		{
			params.afterCursor = cursor;
		}

		const data: Object = await this.#client.run('note.infrastructure.DocumentController.listArchived', params);
		if (!Type.isPlainObject(data) || !Array.isArray(data.items))
		{
			return { items: [], hasNextPage: false, nextCursor: null };
		}

		const nextCursor = Type.isPlainObject(data.nextCursor) ? data.nextCursor : null;

		return {
			items: data.items,
			hasNextPage: nextCursor !== null,
			nextCursor,
		};
	}

	// `operationId` names the move for the push that describes it, so the tab that asked can tell its
	// own move from one made elsewhere.
	async moveDocument(
		id: number,
		collectionId: number,
		parentId: number | null,
		position: number | null,
		{ operationId = null, withNested = true }: { operationId?: string | null, withNested?: boolean } = {},
	): Promise<MoveDocumentResult>
	{
		const params: Object = {
			id,
			collectionId,
			parentId,
			position: this.#toNullableInt(position),
		};
		if (Type.isStringFilled(operationId))
		{
			params.operationId = operationId;
		}

		// The nested articles travel unless told otherwise; only the exception is sent.
		if (withNested === false)
		{
			params.withNested = 0;
		}

		const data: mixed = await this.#client.run('note.infrastructure.DocumentController.move', params);
		if (!Type.isPlainObject(data))
		{
			throw new TypeError('Invalid moveDocument response');
		}

		const responseId = this.#toPositiveInt(data.id);
		const persistedPosition = this.#toInt(data.position);
		const affectedPositions = this.#normalizeAffectedPositions(data.affectedPositions);
		const movedDocumentPosition = affectedPositions.find((entry) => entry.id === responseId)?.position ?? null;
		if (
			responseId !== id
			|| persistedPosition === null
			|| !Array.isArray(data.affectedPositions)
			|| affectedPositions.length !== data.affectedPositions.length
			|| movedDocumentPosition !== persistedPosition
		)
		{
			throw new TypeError('Invalid moveDocument response');
		}

		const path = Array.isArray(data.ancestors)
			? {
				ancestors: this.#normalizeAncestors(data.ancestors),
				collectionTitle: String(data.collectionTitle ?? ''),
				collectionEmoji: Type.isStringFilled(data.collectionEmoji) ? data.collectionEmoji : null,
				collectionState: Type.isString(data.collectionState) ? data.collectionState : '',
			}
			: null
		;

		return {
			id: responseId,
			position: persistedPosition,
			affectedPositions,
			path,
			childrenLifted: data.childrenLifted === true,
		};
	}

	// C3. The path of a document read without its content; null when there is none (no such document,
	// or it is in the recycle bin). A refusal arrives as an error.
	async getDocumentPath(id: number): Promise<DocumentPath | null>
	{
		if (this.#publicMode)
		{
			return this.#getPublicDocumentPath(id);
		}

		const data: mixed = await this.#client.run('note.infrastructure.DocumentController.getPath', { id });
		if (!Type.isPlainObject(data))
		{
			return null;
		}

		return {
			collectionId: this.#toPositiveInt(data.collectionId),
			sharedCollectionId: this.#toPositiveInt(data.sharedCollectionId),
			collectionTitle: String(data.collectionTitle ?? ''),
			collectionEmoji: Type.isStringFilled(data.collectionEmoji) ? data.collectionEmoji : null,
			collectionState: Type.isString(data.collectionState) ? data.collectionState : '',
			parentId: this.#toNullableInt(data.parentId),
			ancestors: this.#normalizeAncestors(data.ancestors),
		};
	}

	// A visitor is refused the combat path, and the whole tree of the link is already in hand - the same one the
	// branches and the breadcrumb of the editor read - so the chain is climbed in it by parent.
	async #getPublicDocumentPath(id: number): Promise<DocumentPath | null>
	{
		const targetId = this.#toPositiveInt(id);
		const nodes = new Map();
		const stack = [...await this.#readTree(0)];
		while (stack.length > 0)
		{
			const node = stack.pop();
			const nodeId = Type.isPlainObject(node) ? this.#toPositiveInt(node.id) : null;
			if (nodeId !== null)
			{
				nodes.set(nodeId, node);
			}
			this.#pushNodeChildren(stack, node);
		}

		if (targetId === null || !nodes.has(targetId))
		{
			return null;
		}

		const parentId = this.#toNullableInt(nodes.get(targetId).parentId);
		const ancestors = [];
		const visited = new Set([targetId]);
		let currentId = parentId;
		while (currentId !== null && nodes.has(currentId) && !visited.has(currentId))
		{
			visited.add(currentId);
			const node = nodes.get(currentId);
			ancestors.unshift({ id: currentId, title: String(node.title ?? '') });
			currentId = this.#toNullableInt(node.parentId);
		}

		return {
			collectionId: this.#publicCollectionId,
			sharedCollectionId: null,
			collectionTitle: '',
			collectionState: '',
			parentId,
			ancestors,
		};
	}

	// Root first, the parent last; a rung without an id is dropped rather than drawn as a dead link.
	#normalizeAncestors(rawList: mixed): DocumentPathAncestor[]
	{
		const ancestors = [];
		for (const entry of Array.isArray(rawList) ? rawList : [])
		{
			const ancestorId = Type.isPlainObject(entry) ? this.#toPositiveInt(entry.id) : null;
			if (ancestorId !== null)
			{
				ancestors.push({
					id: ancestorId,
					title: String(entry.title ?? ''),
					emoji: Type.isStringFilled(entry.emoji) ? entry.emoji : null,
				});
			}
		}

		return ancestors;
	}

	async #loadParentFromTree(collectionId: number, parentId: number | null): Promise<SidebarDocument[]>
	{
		const tree = await this.#readTree(collectionId);
		const docs = this.#collectTreeDocumentsByParent(tree, parentId ?? null, collectionId);
		this.#sortDocumentsByPosition(docs);

		return docs;
	}

	// The answer is the name of one knowledge base and nothing else. The two rights the panel reads
	// are substituted false instead of being guessed from a missing field - the dictionary of a
	// visitor is all-false - and there is no page after this one.
	async #loadPublicCollection(): Promise<ListCollectionsResult>
	{
		const data: mixed = await this.#client.run(PUBLIC_ACTION_COLLECTION, {});
		const collection = Type.isPlainObject(data)
			? this.#normalizeCollection({
				id: data.id,
				name: data.title,
				emoji: Type.isStringFilled(data.emoji) ? data.emoji : null,
				position: 0,
				canEditCollection: false,
				canManagePermissions: false,
			})
			: null
		;
		this.#publicCollectionId = collection === null ? null : this.#toPositiveInt(collection.id);

		return {
			items: collection === null ? [] : [collection],
			hasNextPage: false,
			nextCursor: null,
			permissions: null,
		};
	}

	// The tree of the panel: a plain array of nodes in the combat circuit, `{items, truncated}` in the
	// public one. `truncated` is read and deliberately dropped: there is no second page to ask for -
	// the contract carries no cursor in any shape - and the combat circuit on the same budget of 5000
	// nodes tells the user nothing either.
	async #readTree(collectionId: number): Promise<Object[]>
	{
		if (!this.#publicMode)
		{
			const tree = await this.#client.run('note.infrastructure.DocumentController.getTree', { collectionId });

			return Array.isArray(tree) ? tree : [];
		}

		// One tree of the link serves every parent the panel opens, and the same one serves the list of
		// articles and the breadcrumb of the editor: the memory of it belongs to the circuit, not to
		// this service.
		return readPublicTree(this.#client);
	}

	#collectTreeDocumentsByParent(
		tree: Object[],
		targetParentId: number | null,
		collectionId: number,
	): SidebarDocument[]
	{
		const docs = [];
		const stack = [...tree];
		while (stack.length > 0)
		{
			const node = stack.pop();
			const normalizedNode = this.#normalizeTreeNode(node, targetParentId, collectionId);
			if (normalizedNode)
			{
				docs.push(normalizedNode);
			}

			this.#pushNodeChildren(stack, node);
		}

		return docs;
	}

	#normalizeTreeNode(
		node: mixed,
		targetParentId: number | null,
		collectionId: number,
	): SidebarDocument | null
	{
		if (!Type.isPlainObject(node))
		{
			return null;
		}

		const nodeParentId = node.parentId ?? null;
		if (nodeParentId !== targetParentId)
		{
			return null;
		}

		const children = Array.isArray(node.children) ? node.children : [];

		return this.#normalizeDocument({
			...node,
			// The node of the public answer carries no knowledge base: the only one it
			// can be is the base of the link, which the panel already knows.
			collectionId: node.collectionId ?? collectionId,
			hasChildren: children.length > 0,
		});
	}

	#pushNodeChildren(stack: Object[], node: mixed): void
	{
		if (!Type.isPlainObject(node))
		{
			return;
		}

		const children = Array.isArray(node.children) ? node.children : [];
		for (let i = children.length - 1; i >= 0; i -= 1)
		{
			stack.push(children[i]);
		}
	}

	#sortDocumentsByPosition(documents: SidebarDocument[]): void
	{
		documents.sort((a, b) => {
			const leftPos = Number(a.position || 0);
			const rightPos = Number(b.position || 0);
			if (leftPos !== rightPos)
			{
				return rightPos - leftPos;
			}

			return Number(b.id || 0) - Number(a.id || 0);
		});
	}

	#normalizeCollection(row: mixed): Collection | null
	{
		if (!Type.isPlainObject(row))
		{
			return null;
		}

		const id = this.#toPositiveInt(row.id);
		if (id === null)
		{
			return null;
		}

		return {
			...row,
			id,
			name: String(row.name ?? ''),
			position: this.#toInt(row.position) ?? 0,
			canEditCollection: Boolean(row.canEditCollection),
			canManagePermissions: Boolean(row.canManagePermissions),
		};
	}

	#normalizeDocument(row: mixed): SidebarDocument | null
	{
		if (!Type.isPlainObject(row))
		{
			return null;
		}

		const id = this.#toPositiveInt(row.id);
		const collectionId = this.#toPositiveInt(row.collectionId);
		if (id === null || collectionId === null)
		{
			return null;
		}

		return {
			...row,
			id,
			collectionId,
			parentId: this.#toNullableInt(row.parentId),
			title: String(row.title ?? ''),
			position: this.#toInt(row.position) ?? 0,
			hasChildren: Boolean(row.hasChildren),
			isArchived: Boolean(row.isArchived),
		};
	}

	// The public card has no date of the text of its own on an older server: the structural date stands
	// in for it, as it does for the card inside the portal.
	#normalizePublicDocument(row: mixed): SidebarDocument | null
	{
		const document = this.#normalizeDocument(row);
		if (document === null)
		{
			return null;
		}

		document.changedAt = row.changedAt ?? row.updatedAt ?? null;
		if (row.childCount !== undefined && row.childCount !== null)
		{
			document.childCount = this.#toInt(row.childCount) ?? 0;
		}

		return document;
	}

	#toPositiveInt(value: mixed): number | null
	{
		const normalized = this.#toInt(value);
		if (normalized === null || normalized <= 0)
		{
			return null;
		}

		return normalized;
	}

	#toNullableInt(value: mixed): number | null
	{
		if (value === null || value === undefined || value === '')
		{
			return null;
		}

		return this.#toInt(value);
	}

	#toInt(value: mixed): number | null
	{
		const parsed = Number(value);
		if (!Number.isFinite(parsed))
		{
			return null;
		}

		return Math.trunc(parsed);
	}

	#normalizeGlobalPermissions(rawPermissions: mixed): GlobalPermissions | null
	{
		if (!Type.isPlainObject(rawPermissions))
		{
			return null;
		}

		return {
			canEditCollections: Boolean(rawPermissions.canEditCollections),
			canEditGlobalPermissions: Boolean(rawPermissions.canEditGlobalPermissions),
			canImport: Boolean(rawPermissions.canImport),
			hasManageableCollection: Boolean(rawPermissions.hasManageableCollection),
		};
	}
}

// The count a bulk restore applied; zero when the answer carries none.
function processedCountOf(data: mixed): number
{
	const outcome = Type.isPlainObject(data) ? data.outcome : null;

	return Number(outcome?.processedCount) || 0;
}
