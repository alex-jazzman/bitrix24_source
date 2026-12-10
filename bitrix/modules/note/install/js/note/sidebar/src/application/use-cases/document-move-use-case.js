import { EventEmitter, BaseEvent } from 'main.core.events';

import { NoteEvent } from '../../services/note-events';
import { type MoveOperationRegistry } from './move-operation-registry';
import { type MovedDocumentPath, type SidebarDocument } from '../../type';
import { type SidebarApi } from '../../services/sidebar-api';
import { positionAmong, type Recorder } from '../undo/last-action';

export type DocumentMoveDestination = {
	collectionId: number,
	// The new parent of the article; null is the root of the knowledge base.
	parentId: number | null,
	placement: string,
	targetId: number | null,
	position: number | null,
	// The key of the top-level favorites row whose branch the move stays in; none for a move of the tree.
	scope?: string | null,
};

export type DocumentMoveResult = { moved: true, path: MovedDocumentPath | null } | { moved: false, error: mixed };

// The pages of a level read at most after its first while looking for a row in it: a row further down is
// not waited for, the focus goes to the parent or the base it went to instead.
const MAX_REVEAL_PAGES = 5;

// One move of an article for every way to ask for it: the drag, the keys and the dialog. The request,
// the patch of the loaded branches and the events after it are the same; where the article lands
// among its new neighbours is the caller's to say.
export class DocumentMoveUseCase
{
	#api: SidebarApi;
	#store: Object;
	#uiState: Object;
	#operations: MoveOperationRegistry;
	#prepareChildren: Function | null;

	constructor({ api, store, uiState, operations, prepareChildren = null }: {
		api: SidebarApi,
		store: Object,
		uiState: Object,
		operations: MoveOperationRegistry,
		// `LastActionService.prepareChildren`: reads the nested articles a move without them leaves behind.
		prepareChildren?: Function | null,
	})
	{
		this.#api = api;
		this.#store = store;
		this.#uiState = uiState;
		this.#operations = operations;
		this.#prepareChildren = prepareChildren;
	}

	// `onApplied` runs right after the store is patched and before anyone is told: the drag measures the
	// rows there, ahead of the reloads the events set off. `withNested: false` leaves the nested articles
	// behind: they rise to the place the article left. `recorder` keeps the move for "Undo": the place the
	// article leaves is read before the request, the record appears once the server has moved it.
	async moveTo(
		doc: SidebarDocument,
		destination: DocumentMoveDestination,
		{ onApplied = null, withNested = true, recorder = null }: {
			onApplied?: (() => void) | null,
			withNested?: boolean,
			recorder?: Recorder | null,
		} = {},
	): Promise<DocumentMoveResult>
	{
		if (recorder === null)
		{
			return this.#move(doc, destination, { onApplied, withNested });
		}

		await this.#recordFrom(doc, withNested !== false, recorder);
		const result = await this.#move(doc, destination, { onApplied, withNested });
		if (result.moved)
		{
			recorder.commit({
				collectionId: Number(destination.collectionId),
				parentId: toNullableInt(destination.parentId),
			});
		}
		else
		{
			recorder.discard();
		}

		return result;
	}

	async #move(
		doc: SidebarDocument,
		destination: DocumentMoveDestination,
		{ onApplied, withNested }: { onApplied: (() => void) | null, withNested: boolean },
	): Promise<DocumentMoveResult>
	{
		const id = Number(doc.id);
		const fromCollectionId = Number(doc.collectionId);
		const stored = this.#store.queries.findLoadedDocument?.(fromCollectionId, id) ?? null;
		const fromParentId = toNullableInt(stored ? stored.parentId : doc.parentId);
		const toCollectionId = Number(destination.collectionId);
		const toParentId = toNullableInt(destination.parentId);

		let response = null;
		let operationId = null;
		try
		{
			if (this.#isExpandedUnloaded(toCollectionId, toParentId, destination.scope ?? null))
			{
				await this.#store.actions.ensureChildrenLoaded(toCollectionId, toParentId);
			}

			operationId = this.#operations.issue();
			response = await this.#api.moveDocument(
				id,
				toCollectionId,
				toParentId,
				destination.position ?? null,
				{ operationId, withNested: withNested !== false },
			);
		}
		catch (error)
		{
			this.#operations.forget(operationId);

			return { moved: false, error };
		}

		this.#operations.settle(operationId);
		const childrenLifted = response.childrenLifted === true;
		// The level the article leaves closes once it holds nothing loaded; the nested articles that rise
		// into it open it again.
		const fromParentOpen = fromParentId !== null && Boolean(this.#store.state.expandedDocs?.[fromParentId]);
		const fromParentScopes = this.#scopesOpenWith(fromParentId);

		this.#store.actions.moveDocumentLocal({
			docId: id,
			fromCollectionId,
			fromParentId,
			toCollectionId,
			toParentId,
			placement: destination.placement,
			targetId: toNullableInt(destination.targetId),
			fallbackDoc: {
				id,
				collectionId: toCollectionId,
				parentId: toParentId,
				title: String(doc.title ?? ''),
				hasChildren: childrenLifted ? false : Boolean(doc.hasChildren),
				position: Number(doc.position || 0),
			},
		});
		this.#store.actions.applyDocumentPositions(response.affectedPositions);
		if (childrenLifted)
		{
			this.#liftChildren(id, { fromCollectionId, fromParentId, fromParentOpen, fromParentScopes, toCollectionId });
		}

		onApplied?.();

		const changedParents = new Map();
		if (fromParentId !== null)
		{
			changedParents.set(`${fromCollectionId}:${fromParentId}`, {
				parentId: fromParentId,
				collectionId: fromCollectionId,
			});
		}

		if (toParentId !== null)
		{
			changedParents.set(`${toCollectionId}:${toParentId}`, {
				parentId: toParentId,
				collectionId: toCollectionId,
			});
		}

		if (childrenLifted)
		{
			changedParents.set(`${toCollectionId}:${id}`, { parentId: id, collectionId: toCollectionId });
		}

		for (const data of changedParents.values())
		{
			EventEmitter.emit(NoteEvent.DOCUMENT_CHILDREN_CHANGED, new BaseEvent({ data }));
		}

		const path = response.path ?? null;
		EventEmitter.emit(NoteEvent.DOCUMENT_MOVED, new BaseEvent({
			data: {
				documentId: id,
				collectionId: toCollectionId,
				parentId: toParentId,
				fromCollectionId,
				source: 'local',
				operationId,
				path,
				withNested: !childrenLifted,
			},
		}));

		return { moved: true, path };
	}

	// The place the article leaves, read from the store as the move itself reads it.
	async #recordFrom(doc: SidebarDocument, withNested: boolean, recorder: Recorder): Promise<void>
	{
		const stored = this.#store.queries.findLoadedDocument?.(Number(doc.collectionId), Number(doc.id)) ?? doc;
		const hasChildren = Boolean(stored.hasChildren);
		recorder.capture({
			parentId: toNullableInt(stored.parentId),
			position: positionAmong(this.#store.queries, stored),
			title: String(stored.title ?? ''),
			hasChildren,
			withNested,
		});
		await this.#prepareChildren?.({ ...stored, hasChildren }, withNested, recorder);
	}

	// The nested articles stayed and rose to the place the article left: the article holds nothing now,
	// and the level it left is read again to show them. A parent that was open stays open - in the tree and
	// in the branches of the favorites block it was open in - and whether it holds anything is what the
	// reading says.
	#liftChildren(
		id: number,
		{ fromCollectionId, fromParentId, fromParentOpen, fromParentScopes, toCollectionId }: {
			fromCollectionId: number,
			fromParentId: number | null,
			fromParentOpen: boolean,
			fromParentScopes: string[],
			toCollectionId: number,
		},
	): void
	{
		const { actions, state, queries } = this.#store;
		actions.invalidateBranch(fromCollectionId, id);
		if (toCollectionId !== fromCollectionId)
		{
			actions.invalidateBranch(toCollectionId, id);
		}

		actions.updateDocumentLocal(id, { hasChildren: false, childCount: 0 }, { collectionId: toCollectionId });
		delete state.expandedDocs?.[id];
		actions.invalidateBranch(fromCollectionId, fromParentId);
		if (fromParentId !== null)
		{
			actions.setParentHasChildrenLocal?.(fromCollectionId, fromParentId, true);
			if (fromParentOpen)
			{
				state.expandedDocs[fromParentId] = true;
			}

			for (const scope of fromParentScopes)
			{
				void actions.expandFavoriteNested(this.#favoriteTarget(fromCollectionId, fromParentId, scope));
			}
		}

		void Promise.resolve(actions.loadDocuments(fromCollectionId, fromParentId, false)).then(() => {
			if (fromParentId === null || !queries.isBranchLoaded(fromCollectionId, fromParentId))
			{
				return;
			}

			const holds = queries.getChildren(fromCollectionId, fromParentId).length > 0;
			actions.setParentHasChildrenLocal?.(fromCollectionId, fromParentId, holds);
			if (!holds)
			{
				delete state.expandedDocs?.[fromParentId];
				for (const scope of fromParentScopes.filter((key) => this.#isExpandedInScope(fromParentId, key)))
				{
					void actions.toggleFavoriteExpanded(this.#favoriteTarget(fromCollectionId, fromParentId, scope));
				}
			}
		});
	}

	// The scopes of the favorites block the article is open in, read before a move closes it there.
	#scopesOpenWith(docId: number | null): string[]
	{
		const byScope = this.#store.state.favoritesExpandedDocs?.value ?? {};

		return docId === null ? [] : Object.keys(byScope).filter((scope) => byScope[scope]?.[docId] === true);
	}

	#favoriteTarget(collectionId: number, docId: number, scope: string): Object
	{
		return { entityType: 'document', entityId: docId, collectionId, expandVia: 'tree', scope };
	}

	// The article moved from the window is shown where it went when the row of the base it went to is in
	// the sidebar, open or closed: the base and the chain of its new parent are opened and every level read
	// the way the sidebar reads it, page after page until the row stands in it. A base the list of bases
	// has not reached is not looked for. The chain is the one of the answer to the move, else the one the
	// sidebar holds; true once the row is drawn in its place.
	async reveal(
		docId: number,
		destination: { collectionId: number, parentId: number | null },
		path: MovedDocumentPath | null = null,
	): Promise<boolean>
	{
		const id = Number(docId);
		const collectionId = Number(destination?.collectionId);
		const parentId = toNullableInt(destination?.parentId);
		if (!Number.isInteger(id) || id <= 0 || !this.#store.queries.findCollection?.(collectionId))
		{
			return false;
		}

		const chain = this.#chainTo(id, parentId, path);
		if (chain === null)
		{
			return false;
		}

		this.#uiState.expandedCollections[collectionId] = true;
		for (const ancestorId of chain)
		{
			this.#store.state.expandedDocs[ancestorId] = true;
		}

		const levels = [null, ...chain];
		const rows = [...chain, id];
		const reached = await Promise.all(levels.map((levelId, index) => {
			return this.#reachRow(collectionId, levelId, rows[index]);
		}));

		return reached.every(Boolean);
	}

	// The ancestors of the new parent, root first, the parent last; null when neither knows it whole.
	#chainTo(docId: number, parentId: number | null, path: MovedDocumentPath | null): number[] | null
	{
		if (parentId === null)
		{
			return [];
		}

		const known = this.#store.queries.getAncestorChain?.(docId) ?? null;
		const candidates = [
			path?.ancestors,
			known?.complete === true ? known.ancestors : null,
		];
		for (const ancestors of candidates)
		{
			const ids = (Array.isArray(ancestors) ? ancestors : [])
				.map((ancestor) => toNullableInt(ancestor?.id))
				.filter((ancestorId) => ancestorId !== null)
			;
			if (ids.length > 0 && ids[ids.length - 1] === parentId)
			{
				return ids;
			}
		}

		return null;
	}

	async #reachRow(collectionId: number, parentId: number | null, rowId: number): Promise<boolean>
	{
		await this.#store.actions.ensureChildrenLoaded(collectionId, parentId);
		for (let page = 0; ; page++)
		{
			const present = this.#store.queries.getChildren(collectionId, parentId)
				.some((item) => Number(item.id) === rowId)
			;
			if (present)
			{
				return true;
			}

			if (page >= MAX_REVEAL_PAGES || !this.#store.queries.hasNextChildren(collectionId, parentId))
			{
				return false;
			}

			// eslint-disable-next-line no-await-in-loop
			await this.#store.actions.loadDocuments(collectionId, parentId, true);
		}
	}

	// An open branch that was never read would be read after the move and show the article twice, or
	// not at all where it was put; it is read first. A branch of the favorites block opens in its own scope.
	#isExpandedUnloaded(collectionId: number, parentId: number | null, scope: string | null = null): boolean
	{
		if (!Number.isFinite(collectionId) || collectionId <= 0)
		{
			return false;
		}

		const expanded = parentId === null
			? Boolean(this.#uiState?.expandedCollections?.[collectionId])
			: Boolean(this.#store.state.expandedDocs?.[parentId]) || this.#isExpandedInScope(parentId, scope)
		;

		return expanded && !this.#store.queries.isBranchLoaded(collectionId, parentId);
	}

	#isExpandedInScope(parentId: number, scope: string | null): boolean
	{
		if (!scope)
		{
			return false;
		}

		return this.#store.state.favoritesExpandedDocs?.value?.[scope]?.[parentId] === true;
	}
}

function toNullableInt(value: mixed): number | null
{
	if (value === null || value === undefined || value === '')
	{
		return null;
	}

	const parsed = Number(value);

	return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}
