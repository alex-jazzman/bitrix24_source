import { DocumentMoveUseCase } from '../use-cases/document-move-use-case';
import { MoveOperationRegistry } from '../use-cases/move-operation-registry';
import { captureRowTravel, markSectionMotion } from '../../utils/drop-motion';
import type { SidebarDocument, Collection } from '../../type';
import type { SidebarApi } from '../../services/sidebar-api';

// The branch of the favorites block a nested row was picked up in: the key of its top-level row, the base
// and the root of the branch (null for a base, the article for an article). A drag of the tree has none.
export type DragBoundary = {
	scope: string,
	collectionId: number,
	parentId: number | null,
};

type DocDragTarget = {
	collectionId: number,
	parentId: number | null,
	targetId: number | null,
	placement: string,
	scope?: string | null,
};

type BranchDragPayload = {
	branchElement: HTMLElement,
	collectionId: number | string,
	parentId: number | string | null,
	nativeEvent: DragEvent,
	scope?: string | null,
};

type CachedRect = {
	docId: number,
	top: number,
	bottom: number,
	height: number,
};

export class DocumentDndService
{
	#dragState: Object;
	#store: Object;
	#onFail: (error: mixed) => void;
	#uiState: Object;
	#moveUseCase: DocumentMoveUseCase;
	#autoExpandDelayMs: number;
	#autoExpandTimer: number | null = null;
	#autoExpandKey: string | null = null;
	#cachedBranchElement: HTMLElement | null = null;
	#cachedRects: CachedRect[] | null = null;

	constructor({
		dragState,
		store,
		api,
		onFail,
		uiState,
		moveUseCase = null,
		autoExpandDelayMs = 500,
	}: {
		dragState: Object,
		store: Object,
		api: SidebarApi,
		onFail: (error: mixed) => void,
		uiState: Object,
		// The move of the page, shared with the dialog and the store; a service of its own otherwise.
		moveUseCase?: DocumentMoveUseCase | null,
		autoExpandDelayMs?: number,
	})
	{
		this.#dragState = dragState;
		this.#store = store;
		this.#onFail = onFail;
		this.#uiState = uiState;
		this.#moveUseCase = moveUseCase ?? new DocumentMoveUseCase({
			api,
			store,
			uiState,
			operations: new MoveOperationRegistry(),
		});
		this.#autoExpandDelayMs = autoExpandDelayMs;
	}

	startDrag(doc: SidebarDocument, event: DragEvent, boundary: DragBoundary | null = null): void
	{
		this.#clearAutoExpand();
		this.#invalidateRectCache();
		this.#dragState.docItem = {
			id: Number(doc.id),
			collectionId: Number(doc.collectionId),
			parentId: this.#toNullableInt(doc.parentId),
			title: String(doc.title || ''),
			hasChildren: Boolean(doc.hasChildren),
			position: Number(doc.position || 0),
			boundary: this.#normalizeBoundary(boundary),
		};
		this.#dragState.docTarget = null;

		const transfer = event.dataTransfer;
		if (transfer)
		{
			transfer.effectAllowed = 'move';
			transfer.setData('text/plain', String(doc.id));
		}
	}

	onBranchDragEnter(payload: BranchDragPayload): void
	{
		if (!this.#dragState.docItem)
		{
			return;
		}

		if (!this.#acceptsScope(payload.scope))
		{
			this.#refuseTarget();

			return;
		}

		payload.nativeEvent.preventDefault();
		this.#cacheBranchRects(payload.branchElement);
	}

	onBranchDragOver(payload: BranchDragPayload): void
	{
		if (!this.#dragState.docItem)
		{
			return;
		}

		if (!this.#acceptsScope(payload.scope))
		{
			this.#refuseTarget();

			return;
		}

		if (this.#cachedBranchElement !== payload.branchElement)
		{
			this.#cacheBranchRects(payload.branchElement);
		}

		const collectionId = Number(payload.collectionId);
		const parentId = this.#toNullableInt(payload.parentId);
		const target = this.#resolveGapTarget(collectionId, parentId, payload.nativeEvent);
		if (this.#isOutOfBoundary(target))
		{
			this.#refuseTarget();

			return;
		}

		payload.nativeEvent.preventDefault();

		if (!target)
		{
			return;
		}

		const current = this.#dragState.docTarget;
		if (
			current
			&& Number(current.targetId) === Number(target.targetId)
			&& current.placement === target.placement
			&& Number(current.collectionId) === Number(target.collectionId)
			&& current.parentId === target.parentId
		)
		{
			return;
		}

		this.#dragState.docTarget = target;

		if (target.placement === 'inside' && target.targetId !== null)
		{
			const doc = this.#store.queries.findLoadedDocument(collectionId, target.targetId);
			if (doc)
			{
				this.#scheduleDocAutoExpand(doc);
			}
			else
			{
				this.#clearAutoExpand();
			}
		}
		else if (target.placement === 'inside' && target.targetId === null)
		{
			this.#scheduleCollectionAutoExpand(collectionId);
		}
		else
		{
			this.#clearAutoExpand();
		}
	}

	async onBranchDrop(payload: BranchDragPayload): Promise<void>
	{
		if (!this.#dragState.docItem)
		{
			return;
		}

		if (!this.#acceptsScope(payload.scope))
		{
			this.#refuseTarget();

			return;
		}

		payload.nativeEvent.preventDefault();
		payload.nativeEvent.stopPropagation();
		this.#clearAutoExpand();

		const target = this.#dragState.docTarget;
		if (!target)
		{
			this.clearDrag();

			return;
		}

		await this.#moveDocumentWithTarget(target);
	}

	onViewportDragOver(event: DragEvent): void
	{
		if (!this.#dragState.docItem)
		{
			return;
		}

		// Here only from outside of its own branch, a foreign one included: its own stops the event.
		if (this.#isBounded())
		{
			this.#refuseTarget();

			return;
		}

		if (event.target instanceof HTMLElement && event.target.closest('.tree-branch'))
		{
			return;
		}

		if (event.target instanceof HTMLElement && event.target.closest('.collection-row'))
		{
			return;
		}

		event.preventDefault();

		const currentTarget = this.#dragState.docTarget;
		if (!currentTarget)
		{
			return;
		}

		const collectionId = Number(currentTarget.collectionId);
		const rootDocs = this.#store.queries.getChildren(collectionId, null);
		if (rootDocs.length === 0)
		{
			return;
		}

		const lastDoc = rootDocs[rootDocs.length - 1];
		const lastDocId = Number(lastDoc.id);
		const newTarget = {
			collectionId,
			parentId: null,
			targetId: lastDocId,
			placement: 'after',
		};

		if (
			Number(currentTarget.targetId) === lastDocId
			&& currentTarget.placement === 'after'
			&& currentTarget.parentId === null
		)
		{
			return;
		}

		this.#dragState.docTarget = newTarget;
		this.#clearAutoExpand();
	}

	async onViewportDrop(event: DragEvent): Promise<void>
	{
		if (!this.#dragState.docItem)
		{
			return;
		}

		if (this.#isBounded())
		{
			this.#refuseTarget();

			return;
		}

		if (event.target instanceof HTMLElement && event.target.closest('.tree-branch'))
		{
			return;
		}

		event.preventDefault();
		event.stopPropagation();
		this.#clearAutoExpand();

		const target = this.#dragState.docTarget;
		if (!target)
		{
			this.clearDrag();

			return;
		}

		await this.#moveDocumentWithTarget(target);
	}

	onCollectionDragOver(collection: Collection | null, event: DragEvent): void
	{
		if (!this.#dragState.docItem || !collection)
		{
			return;
		}

		if (this.#isBounded())
		{
			this.#refuseTarget();

			return;
		}

		event.preventDefault();

		const current = this.#dragState.docTarget;
		if (
			current
			&& current.placement === 'inside'
			&& current.targetId === null
			&& Number(current.collectionId) === Number(collection.id)
		)
		{
			return;
		}

		this.#dragState.docTarget = {
			collectionId: Number(collection.id),
			parentId: null,
			targetId: null,
			placement: 'inside',
		};

		this.#scheduleCollectionAutoExpand(Number(collection.id));
	}

	async onCollectionDrop(collection: Collection | null, event: DragEvent): Promise<void>
	{
		if (!this.#dragState.docItem || !collection)
		{
			return;
		}

		if (this.#isBounded())
		{
			this.#refuseTarget();

			return;
		}

		event.preventDefault();
		event.stopPropagation();
		this.#clearAutoExpand();
		const target = {
			collectionId: Number(collection.id),
			parentId: null,
			targetId: null,
			placement: 'inside',
		};

		await this.#moveDocumentWithTarget(target);
	}

	#isBounded(): boolean
	{
		return Boolean(this.#dragState.docItem?.boundary);
	}

	// The one gate of the drag: a place is taken only by a drag of its scope - a branch of the tree and a drag
	// of the tree have none.
	#acceptsScope(scope: string | null | undefined): boolean
	{
		return (this.#dragState.docItem?.boundary?.scope ?? null) === (scope ?? null);
	}

	// Inside the root of a branch of the block is a drop on its top-level row, which is not in the branch.
	#isOutOfBoundary(target: DocDragTarget | null): boolean
	{
		return Boolean(target)
			&& this.#isBounded()
			&& target.placement === 'inside'
			&& target.targetId === null
		;
	}

	// A refused place takes no drop: the event is not claimed, so the browser shows no drop there.
	#refuseTarget(): void
	{
		this.#dragState.docTarget = null;
		this.#clearAutoExpand();
	}

	#normalizeBoundary(boundary: DragBoundary | null): DragBoundary | null
	{
		if (!boundary)
		{
			return null;
		}

		return {
			scope: String(boundary.scope),
			collectionId: Number(boundary.collectionId),
			parentId: this.#toNullableInt(boundary.parentId),
		};
	}

	clearDrag(): void
	{
		this.#clearAutoExpand();
		this.#invalidateRectCache();
		this.#dragState.docItem = null;
		this.#dragState.docTarget = null;
	}

	// The branch a bounded drag came from is unmounted with the favorites mode and sends no dragend.
	// A drag of the tree keeps its rows and is not touched.
	resetBoundedDrag(): boolean
	{
		if (!this.#isBounded())
		{
			return false;
		}

		this.clearDrag();

		return true;
	}

	async #moveDocumentWithTarget(target: DocDragTarget): Promise<void>
	{
		const dragItem = this.#dragState.docItem;
		if (!dragItem)
		{
			return;
		}

		try
		{
			await this.moveDocument(dragItem, target);
		}
		finally
		{
			this.clearDrag();
		}
	}

	// The move itself, told apart from the gesture that asks for it: the mouse comes here with the
	// row it dragged, the keyboard with the row the focus stands on, and both get the same checks,
	// the same request and the same repair of the state.
	async moveDocument(dragItem: Object, target: DocDragTarget): Promise<boolean>
	{
		if (target.targetId === dragItem.id)
		{
			return false;
		}

		if (this.#isInvalidDocMoveTarget(dragItem, target))
		{
			return false;
		}

		// Read while the row still stands where it was picked up, before anything is awaited: the move is a
		// request away and the branch it lands in may have to be loaded first, and both take frames the row
		// spends where it was.
		const travel = captureRowTravel(dragItem.id);

		const destination = {
			collectionId: target.collectionId,
			parentId: target.placement === 'inside' ? target.targetId : target.parentId,
			placement: target.placement,
			targetId: target.targetId,
			position: this.#resolveDocumentPosition(dragItem, target),
		};
		if (target.scope)
		{
			destination.scope = target.scope;
		}

		try
		{
			const result = await this.#moveUseCase.moveTo(
				dragItem,
				destination,
				{
					// After the patch, before the reloads the events of the move set off: what the row has to
					// travel is the distance to where the move itself put it, and what the sections have to move
					// by is what the two branches now hold.
					onApplied: () => {
						travel?.play();
						markSectionMotion(document.querySelector('.sidebar'));
					},
				},
			);
			if (!result.moved)
			{
				this.#onFail(result.error);

				return false;
			}
		}
		catch (error)
		{
			this.#onFail(error);

			return false;
		}

		return true;
	}

	#resolveDocumentPosition(dragItem: Object, target: DocDragTarget): number | null
	{
		if (target.placement === 'root' || target.placement === 'inside')
		{
			return null;
		}

		const siblings = this.#store.queries.getChildren(target.collectionId, target.parentId);
		const siblingIds = siblings.map((item) => Number(item.id)).filter((id) => id !== dragItem.id);
		const targetIndex = siblingIds.indexOf(target.targetId);
		if (targetIndex < 0)
		{
			return null;
		}

		const insertIndex = target.placement === 'before' ? targetIndex : targetIndex + 1;

		return insertIndex + 1;
	}

	#cacheBranchRects(branchElement: HTMLElement): void
	{
		if (this.#cachedBranchElement === branchElement)
		{
			return;
		}

		const rows = [...branchElement.querySelectorAll(':scope > li > .tree-row')];
		this.#cachedRects = rows.map((row) => {
			const rect = row.getBoundingClientRect();

			return {
				docId: Number(row.dataset.docId),
				top: rect.top,
				bottom: rect.bottom,
				height: rect.height,
			};
		});
		this.#cachedBranchElement = branchElement;
	}

	#invalidateRectCache(): void
	{
		this.#cachedBranchElement = null;
		this.#cachedRects = null;
	}

	invalidateDragRectCache(): void
	{
		this.#invalidateRectCache();
	}

	#resolveGapTarget(
		collectionId: number,
		parentId: number | null,
		event: DragEvent,
	): DocDragTarget | null
	{
		const rects = this.#cachedRects;
		if (!rects || rects.length === 0)
		{
			return this.#withDragScope({
				collectionId,
				parentId,
				targetId: null,
				placement: 'inside',
			});
		}

		const result = this.#findGapPlacement(rects, event.clientY);

		return this.#withDragScope({
			collectionId,
			parentId,
			targetId: result.docId,
			placement: result.placement,
		});
	}

	#withDragScope(target: DocDragTarget): DocDragTarget
	{
		const scope = this.#dragScope();

		return scope === null ? target : { ...target, scope };
	}

	#dragScope(): string | null
	{
		return this.#dragState.docItem?.boundary?.scope ?? null;
	}

	// A drag of the tree measures with the expansion of the tree, a drag bounded by a branch of the block with
	// the expansion of that branch's scope: the same article may be open in one and closed in the other.
	#isDocExpanded(docId: number): boolean
	{
		const scope = this.#dragScope();
		if (scope === null)
		{
			return Boolean(this.#store.state.expandedDocs[docId]);
		}

		return this.#store.state.favoritesExpandedDocs.value[scope]?.[docId] === true;
	}

	#findGapPlacement(
		rects: CachedRect[],
		pointerY: number,
	): { docId: number, placement: string }
	{
		for (let i = 0; i < rects.length; i++)
		{
			const { docId, top, height } = rects[i];

			if (pointerY < top + height * 0.25)
			{
				if (i === 0)
				{
					return { docId, placement: 'before' };
				}

				return { docId: rects[i - 1].docId, placement: 'after' };
			}

			if (pointerY < top + height * 0.75)
			{
				return { docId, placement: 'inside' };
			}

			if (this.#isDocExpanded(docId) && pointerY < top + height)
			{
				return { docId, placement: 'inside' };
			}

			const nextTop = (i < rects.length - 1) ? rects[i + 1].top : null;
			if (nextTop === null || pointerY < nextTop)
			{
				return { docId, placement: 'after' };
			}
		}

		return { docId: rects[rects.length - 1].docId, placement: 'after' };
	}

	#scheduleDocAutoExpand(doc: SidebarDocument | null): void
	{
		if (!doc)
		{
			return;
		}

		const collectionId = Number(doc.collectionId);
		const docId = Number(doc.id);
		if (
			!Number.isFinite(collectionId)
			|| collectionId <= 0
			|| !Number.isFinite(docId)
			|| docId <= 0
		)
		{
			return;
		}

		if (!doc.hasChildren)
		{
			this.#clearAutoExpand();

			return;
		}

		if (this.#isDocExpanded(docId))
		{
			this.#clearAutoExpand();

			return;
		}

		const scope = this.#dragScope();
		const keyScope = scope === null ? '' : `${scope}/`;
		this.#scheduleAutoExpand(`doc:${keyScope}${collectionId}:${docId}`, async () => {
			const target = this.#dragState.docTarget;
			if (
				!target
				|| target.placement !== 'inside'
				|| Number(target.collectionId) !== collectionId
				|| Number(target.targetId) !== docId
				|| (target.scope ?? null) !== scope
			)
			{
				return;
			}

			if (this.#isDocExpanded(docId))
			{
				return;
			}

			if (scope === null)
			{
				this.#store.state.expandedDocs[docId] = true;
				this.#invalidateRectCache();
				await this.#store.actions.ensureChildrenLoaded(collectionId, docId);

				return;
			}

			// Opened in the block alone: the tree keeps its own expansion of the same article.
			const opening = this.#store.actions.expandFavoriteNested({
				entityType: 'document',
				entityId: docId,
				collectionId,
				expandVia: 'tree',
				scope,
			});
			this.#invalidateRectCache();
			await opening;
		});
	}

	#scheduleCollectionAutoExpand(collectionId: number): void
	{
		if (!Number.isFinite(collectionId) || collectionId <= 0)
		{
			return;
		}

		if (this.#uiState.expandedCollections[collectionId])
		{
			this.#clearAutoExpand();

			return;
		}

		this.#scheduleAutoExpand(`collection:${collectionId}`, async () => {
			const target = this.#dragState.docTarget;
			if (
				!target
				|| target.placement !== 'inside'
				|| Number(target.collectionId) !== collectionId
				|| !(target.targetId === null || target.targetId === undefined)
			)
			{
				return;
			}

			const shouldExpandImmediately = this.#store.queries.isLoadingChildren(collectionId, null)
				|| this.#store.queries.getChildren(collectionId, null).length > 0
				|| this.#store.queries.hasNextChildren(collectionId, null)
				;
			if (shouldExpandImmediately)
			{
				this.#uiState.expandedCollections[collectionId] = true;
			}

			await this.#store.actions.ensureChildrenLoaded(collectionId, null);
			const hasChildren = this.#store.queries.getChildren(collectionId, null).length > 0
				|| this.#store.queries.hasNextChildren(collectionId, null)
				;
			if (!hasChildren)
			{
				return;
			}

			this.#uiState.expandedCollections[collectionId] = true;
			this.#invalidateRectCache();
		});
	}

	#scheduleAutoExpand(key: string, callback: () => Promise<void>): void
	{
		if (this.#autoExpandKey === key)
		{
			return;
		}

		this.#clearAutoExpand();
		this.#autoExpandKey = key;
		this.#autoExpandTimer = setTimeout(() => {
			if (this.#autoExpandKey !== key)
			{
				return;
			}

			this.#autoExpandTimer = null;
			this.#autoExpandKey = null;
			void callback();
		}, this.#autoExpandDelayMs);
	}

	#clearAutoExpand(): void
	{
		if (this.#autoExpandTimer !== null)
		{
			clearTimeout(this.#autoExpandTimer);
			this.#autoExpandTimer = null;
		}

		this.#autoExpandKey = null;
	}

	#isInvalidDocMoveTarget(dragItem: Object, target: DocDragTarget): boolean
	{
		if (!target || target.targetId === null || target.targetId === undefined)
		{
			return false;
		}

		if (Number(dragItem.id) === Number(target.targetId))
		{
			return true;
		}

		if (Number(dragItem.collectionId) !== Number(target.collectionId))
		{
			return false;
		}

		let currentId = Number(target.targetId);
		let guard = 0;
		while (currentId > 0 && guard < 200)
		{
			guard += 1;
			if (currentId === Number(dragItem.id))
			{
				return true;
			}

			const loadedDoc = this.#store.queries.findLoadedDocument(target.collectionId, currentId);
			if (!loadedDoc)
			{
				return false;
			}

			const nextParent = this.#toNullableInt(loadedDoc.parentId);
			if (nextParent === null)
			{
				return false;
			}

			currentId = Number(nextParent);
		}

		return false;
	}

	#toNullableInt(value: mixed): number | null
	{
		if (value === null || value === undefined || value === '')
		{
			return null;
		}

		return Number(value);
	}
}
