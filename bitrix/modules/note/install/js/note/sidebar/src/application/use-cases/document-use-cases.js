import { Type } from 'main.core';
import { EventEmitter, BaseEvent } from 'main.core.events';
import { NoteAnalytics } from 'note.analytics';
import { createDocument } from 'note.core';
import { NoteEvent } from '../../services/note-events';
import { openPickCollectionPopup } from '../../components/pick-collection-popup';
import { captureRowArrival, markSectionMotion } from '../../utils/drop-motion';
import { positionAmong, type Recorder } from '../undo/last-action';
import type { SidebarDocument } from '../../type';
import { SidebarApi } from '../../services/sidebar-api';

export class DocumentUseCases
{
	#api: SidebarApi;
	#dialog: Object;
	#store: Object;
	#uiState: Object;
	#messages: Object;
	#onFail: (error: mixed) => void;
	#router: Object;
	#documentRouteName: string;
	#homeRouteName: string;
	#workspaceRouteName: string;
	#isDragging: () => boolean;
	#getRouteDocumentContext: () => Object | null;
	#reloadRouteDocumentContext: (() => Promise<void>) | null;
	#openingDocumentId: number = 0;
	#handleExternalDocRenamed: Function;
	#handleExternalDocEmojiChanged: Function;
	#handleExternalFavoriteChanged: Function;
	#handleExternalNotifyChanged: Function;
	#handleBulkDocumentsRestored: Function;
	#handleBulkDocumentsChanged: Function;
	#handleDocumentMoved: Function;
	#prefetchTimer: ?TimeoutID = null;
	#treeExpansion: Object | null;
	#renameChannel: BroadcastChannel | null;
	#layers: Object | null;
	#handleChannelMessage: Function | null = null;
	#prepareChildren: Function | null;

	constructor({
		api,
		dialog,
		store,
		uiState,
		messages,
		onFail,
		router,
		routeNames = {},
		isDragging = () => false,
		getRouteDocumentContext,
		reloadRouteDocumentContext = null,
		// The record of the open branches; absent with the feature off.
		treeExpansion = null,
		// Other tabs of this browser hear a rename here; the server does not push it back to the one who made it.
		renameChannel = null,
		// The registry of layers of the page: a back press closes the base picker.
		layers = null,
		// `LastActionService.prepareChildren`: reads the nested articles an action without them leaves behind.
		prepareChildren = null,
	}: Object)
	{
		this.#layers = layers;
		this.#prepareChildren = prepareChildren;
		this.#treeExpansion = treeExpansion;
		this.#renameChannel = renameChannel;
		this.#api = api;
		this.#dialog = dialog;
		this.#store = store;
		this.#uiState = uiState;
		this.#messages = messages;
		this.#onFail = onFail;
		this.#router = router;
		this.#documentRouteName = routeNames.document || 'document';
		this.#homeRouteName = routeNames.home || 'home';
		this.#workspaceRouteName = routeNames.workspace || 'workspace';
		this.#isDragging = isDragging;
		this.#getRouteDocumentContext = getRouteDocumentContext || (() => null);
		this.#reloadRouteDocumentContext = reloadRouteDocumentContext;

		this.#handleExternalDocRenamed = (event) => {
			const { id, title, collectionId } = event.getData();
			this.#store.actions.updateDocumentLocal(
				Number(id),
				{ title },
				{ collectionId: Number(collectionId) },
			);
		};
		EventEmitter.subscribe(NoteEvent.DOCUMENT_RENAMED, this.#handleExternalDocRenamed);
		if (this.#renameChannel !== null)
		{
			this.#handleChannelMessage = (event) => {
				const { type, id, title, collectionId } = event.data ?? {};
				if (type === 'documentRenamed' && Number(id) > 0 && typeof title === 'string')
				{
					EventEmitter.emit(NoteEvent.DOCUMENT_RENAMED, new BaseEvent({
						data: { id: Number(id), title, collectionId: Number(collectionId) },
					}));
				}
			};
			this.#renameChannel.addEventListener('message', this.#handleChannelMessage);
		}

		// The initiator tab gets no pull for its own change, so the tree, the shared section and the favorites
		// copy are patched from the local event.
		this.#handleExternalDocEmojiChanged = (event) => {
			const { id, collectionId, emoji } = event?.getData?.() ?? {};
			const documentId = Number(id);
			if (!Number.isInteger(documentId) || documentId <= 0)
			{
				return;
			}

			const normalized = Type.isStringFilled(emoji) ? emoji : null;
			this.#store.actions.updateDocumentLocal(
				documentId,
				{ emoji: normalized },
				{ collectionId: Number(collectionId) },
			);
			this.#store.actions.applySharedDocumentUpdate?.({ documentId, emoji: normalized });
		};
		EventEmitter.subscribe(NoteEvent.DOCUMENT_EMOJI_CHANGED, this.#handleExternalDocEmojiChanged);

		// A star pressed outside the sidebar (activity line of the editor, knowledge base page): adopt the
		// flag now instead of waiting for the pull round-trip, the same way a rename is adopted.
		this.#handleExternalFavoriteChanged = (event) => {
			this.#store.actions.applyExternalFavorite(event.getData() || {});
		};
		EventEmitter.subscribe(NoteEvent.FAVORITE_CHANGED, this.#handleExternalFavoriteChanged);

		// Same for the bell: pressed in the editor or on the knowledge base page, it has to reach the row
		// of the block now rather than on the pull round-trip.
		this.#handleExternalNotifyChanged = (event) => {
			this.#store.actions.applyExternalNotify(event?.getData?.() ?? {});
		};
		EventEmitter.subscribe(NoteEvent.SUBSCRIPTION_CHANGED, this.#handleExternalNotifyChanged);

		this.#handleBulkDocumentsRestored = async (event) => {
			const data = event.getData() || {};
			const restoredCollections = Array.isArray(data.restoredCollections) ? data.restoredCollections : [];
			restoredCollections.forEach((collection) => this.#ensureCollectionInStore(collection));

			await this.#refreshLoadedBranches();
		};
		EventEmitter.subscribe(NoteEvent.DOCUMENTS_BULK_RESTORED, this.#handleBulkDocumentsRestored);

		this.#handleBulkDocumentsChanged = async () => {
			// Bulk archive/delete/move on the workspace page: same broad refresh as a
			// restore — the initiator never receives the corresponding pull payload.
			await this.#refreshLoadedBranches();
		};
		EventEmitter.subscribe(NoteEvent.DOCUMENTS_BULK_CHANGED, this.#handleBulkDocumentsChanged);

		// A move of this page or one learned from pull: the rows of the lists follow the article.
		this.#handleDocumentMoved = (event) => {
			this.#store.actions.applyDocumentMoved(event?.getData?.() ?? {});
		};
		EventEmitter.subscribe(NoteEvent.DOCUMENT_MOVED, this.#handleDocumentMoved);
	}

	// Every subscription of the constructor, undone. The sidebar is mounted more than once in a session,
	// and these listeners are global: one left behind keeps the store of the dead mount alive and goes on
	// answering into it, so a single star pressed elsewhere costs a reactive update - and, for the bulk
	// events, a full re-read of every loaded branch - once per mount there has ever been.
	destroy(): void
	{
		clearTimeout(this.#prefetchTimer);
		this.#prefetchTimer = null;

		EventEmitter.unsubscribe(NoteEvent.DOCUMENT_RENAMED, this.#handleExternalDocRenamed);
		EventEmitter.unsubscribe(NoteEvent.DOCUMENT_EMOJI_CHANGED, this.#handleExternalDocEmojiChanged);
		EventEmitter.unsubscribe(NoteEvent.FAVORITE_CHANGED, this.#handleExternalFavoriteChanged);
		EventEmitter.unsubscribe(NoteEvent.SUBSCRIPTION_CHANGED, this.#handleExternalNotifyChanged);
		EventEmitter.unsubscribe(NoteEvent.DOCUMENTS_BULK_RESTORED, this.#handleBulkDocumentsRestored);
		EventEmitter.unsubscribe(NoteEvent.DOCUMENTS_BULK_CHANGED, this.#handleBulkDocumentsChanged);
		EventEmitter.unsubscribe(NoteEvent.DOCUMENT_MOVED, this.#handleDocumentMoved);
		if (this.#renameChannel !== null)
		{
			this.#renameChannel.removeEventListener('message', this.#handleChannelMessage);
			this.#renameChannel.close();
			this.#renameChannel = null;
		}
	}

	// Invalidate every hydrated branch and eagerly reload the expanded collections so the
	// user sees the new tree state without having to re-interact.
	async #refreshLoadedBranches(): Promise<void>
	{
		this.#store.actions.invalidateAllChildren();

		const expandedCollectionIds = Object.keys(this.#uiState.expandedCollections)
			.filter((id) => this.#uiState.expandedCollections[id])
			.map((id) => Number(id))
			.filter((id) => Number.isInteger(id) && id > 0)
		;
		await Promise.all(
			expandedCollectionIds.map((id) => this.#store.actions.ensureChildrenLoaded(id, null)),
		);
	}

	// A row reached through a grant on the document carries the right from the server: its base is not in the store.
	canEditDocument(doc: SidebarDocument): boolean
	{
		const collectionId = Number(doc?.collectionId);

		return this.#canEditCollection(collectionId) || doc?.canEdit === true;
	}

	canManageDocument(doc: SidebarDocument): boolean
	{
		const collectionId = Number(doc?.collectionId);
		if (this.#canEditCollection(collectionId))
		{
			return true;
		}

		// archived/shared docs: collection isn't in sidebar store, trust the per-doc flag from backend
		return Boolean(doc?.canEditCollection);
	}

	canManageDocumentPermissions(doc: SidebarDocument): boolean
	{
		const collectionId = Number(doc?.collectionId);

		return this.#canManagePermissionsInCollection(collectionId);
	}

	// [P2] Accessible-tree ("Shared with me") section. DnD is forced off here; TreeNode couples the
	// create-child affordance to the same canManage gate, so with DnD off create-child is off in this
	// section too — a deliberate trade-off since TreeNode must stay untouched (only props change).
	async toggleSharedSection(): Promise<void>
	{
		await this.#store.actions.toggleSharedSection();
	}

	async ensureSharedLoaded(): Promise<void>
	{
		await this.#store.actions.ensureSharedLoaded();
	}

	// The one item of the "..." of the header: every new article of the section seen at once.
	async markAllSharedSeen(): Promise<void>
	{
		await this.#store.actions.markAllSharedSeen();
	}

	async loadMoreSharedTree(): Promise<void>
	{
		await this.#store.actions.loadMoreSharedTree();
	}

	toggleSharedDoc(doc: SidebarDocument): void
	{
		this.#treeExpansion?.recordSharedDocument(doc, !this.#store.state.expandedDocs[Number(doc?.id)]);
		this.#store.actions.toggleSharedDocExpanded(doc);
	}

	// Same debounce as prefetchDocumentChildren: a hover across the tree must not fire a request
	// per row, and an already-loaded branch is served from the namespace.
	prefetchSharedDocumentChildren(doc: SidebarDocument | null): void
	{
		clearTimeout(this.#prefetchTimer);

		if (!doc)
		{
			return;
		}

		const collectionId = Number(doc.collectionId);
		const parentId = Number(doc.id);
		const hasLoadedChildren = this.#store.queries.getSharedChildren(collectionId, parentId).length > 0;
		if (!doc.hasChildren && !hasLoadedChildren)
		{
			return;
		}

		this.#prefetchTimer = setTimeout(() => {
			void this.#store.actions.prefetchSharedChildren(doc);
		}, 300);
	}

	async loadMoreSharedChildren(doc: SidebarDocument): Promise<void>
	{
		await this.#store.actions.loadMoreSharedChildren(doc);
	}

	// `origin` is the pressed row's section: route sync knows only the document, and pressing the
	// already open document does not navigate at all.
	async openDocument(doc: SidebarDocument, origin: string | void): Promise<void>
	{
		const documentId = Number(doc.id);
		if (!Number.isInteger(documentId) || documentId <= 0)
		{
			return;
		}

		this.#store.actions.selectDocument(documentId, { origin });

		if (this.#openingDocumentId === documentId)
		{
			return;
		}

		if (this.#getRouteDocumentId() === documentId)
		{
			return;
		}

		this.#openingDocumentId = documentId;
		try
		{
			await this.#router.push({
				name: this.#documentRouteName,
				params: { id: documentId },
			});
		}
		finally
		{
			if (this.#openingDocumentId === documentId)
			{
				this.#openingDocumentId = 0;
			}
		}
	}

	prefetchDocumentChildren(doc: SidebarDocument | null): void
	{
		clearTimeout(this.#prefetchTimer);

		if (!doc || this.#isDragging())
		{
			return;
		}

		const collectionId = Number(doc.collectionId);
		const parentId = Number(doc.id);
		const hasLoadedChildren = this.#store.queries.getChildren(collectionId, parentId).length > 0;
		if (!doc.hasChildren && !hasLoadedChildren)
		{
			return;
		}

		this.#prefetchTimer = setTimeout(() => {
			this.#store.actions.prefetchChildren(collectionId, parentId);
		}, 300);
	}

	// `deep` - Shift with the arrow: the row opens or closes with everything inside it.
	async toggleDoc(doc: SidebarDocument, { deep = false }: { deep?: boolean } = {}): Promise<void>
	{
		const expanded = this.#store.state.expandedDocs[Number(doc?.id)] === true;
		this.#treeExpansion?.recordDocument(doc, !expanded);
		if (deep && this.#treeExpansion)
		{
			if (expanded)
			{
				this.#treeExpansion.collapseDeep(Number(doc.collectionId), Number(doc.id));
			}
			else
			{
				await this.#treeExpansion.expandDeep(Number(doc.collectionId), Number(doc.id));
			}

			return;
		}

		await this.#store.actions.toggleDocExpanded(doc);
	}

	async loadMoreChildren(doc: SidebarDocument): Promise<void>
	{
		await this.#store.actions.loadDocuments(
			Number(doc.collectionId),
			doc.id === null || doc.id === undefined ? null : Number(doc.id),
			true,
		);
	}

	async createDocument(): Promise<void>
	{
		const collectionId = this.#store.state.selectedCollectionId.value;
		if (!collectionId)
		{
			return;
		}

		if (!this.#canEditCollection(collectionId))
		{
			return;
		}

		await this.confirmCreateDocument(collectionId, null);
	}

	async createDocumentFromSidebar(): Promise<boolean>
	{
		try
		{
			const collectionId = await this.#pickCollection();

			return collectionId === null ? false : await this.#createDocumentInCollection(collectionId);
		}
		catch (error)
		{
			this.#onFail(error);

			return false;
		}
	}

	/**
	 * The base a new article goes to, asked the way "Create" asks it: the only base the person may write
	 * to is taken outright, else they pick one. Null when they pick none or the list was not read.
	 */
	async pickCollectionForDocument(): Promise<number | null>
	{
		try
		{
			return await this.#pickCollection();
		}
		catch (error)
		{
			this.#onFail(error);

			return null;
		}
	}

	async #pickCollection(): Promise<number | null>
	{
		const { items, hasMore } = await this.#api.listManageableCollections(2);
		if (Array.isArray(items) && items.length === 1 && !hasMore)
		{
			return Number(items[0].id);
		}

		const canCreateCollection = !this.#uiState.isMobile && Boolean(
			this.#store.state.globalPermissions?.canEditCollections,
		);
		const picked = await openPickCollectionPopup({
			api: this.#api,
			store: this.#store,
			canCreateCollection,
			onFail: this.#onFail,
			layers: this.#layers,
		});

		return picked ? Number(picked.collectionId) : null;
	}

	async #createDocumentInCollection(collectionId: number): Promise<boolean>
	{
		if (!Number.isInteger(collectionId) || collectionId <= 0)
		{
			return false;
		}

		await this.#store.actions.selectCollection(collectionId);
		this.#uiState.expandedCollections[collectionId] = true;

		return this.confirmCreateDocument(collectionId, null);
	}

	async createDocumentForCollection(collection: Object | null): Promise<void>
	{
		if (!collection)
		{
			return;
		}

		if (!this.#canEditCollection(Number(collection.id)))
		{
			return;
		}

		await this.#store.actions.selectCollection(collection.id);
		this.#uiState.expandedCollections[Number(collection.id)] = true;
		await this.confirmCreateDocument(Number(collection.id), null);
	}

	// `fromNativeSheet`: chosen in the sheet of the application, the title of the new article waits for a touch.
	async createChildDocument(
		doc: SidebarDocument | null,
		{ fromNativeSheet = false }: { fromNativeSheet?: boolean } = {},
	): Promise<void>
	{
		if (!doc)
		{
			return;
		}

		const collectionId = Number(doc.collectionId);
		if (!this.#canEditCollection(collectionId))
		{
			return;
		}

		const parentId = Number(doc.id);
		this.#store.state.expandedDocs[parentId] = true;
		await this.confirmCreateDocument(collectionId, parentId, { fromNativeSheet });
	}

	async confirmCreateDocument(
		collectionId: number,
		parentId: number | null,
		{ fromNativeSheet = false }: { fromNativeSheet?: boolean } = {},
	): Promise<boolean>
	{
		try
		{
			// The server names an untitled article and marks its title as default.
			const doc = SidebarApi.normalizeCreatedDocument(
				await createDocument({ collectionId, parentId }),
				collectionId,
				parentId,
			);
			const docTitle = Type.isStringFilled(doc?.title) ? doc.title : '';
			const nextPosition = this.#store.queries.getChildren(collectionId, parentId).length + 1;
			// The list as it stands before the row joins it: the rows under the place it takes have a row of
			// height to give up, and the section a row of height to grow by. Left to the render alone, both
			// happened in a single frame.
			const arrival = captureRowArrival(parentId);
			const insertedDoc = this.#store.actions.insertDocumentLocal(
				{
					...doc,
					collectionId,
					parentId,
					title: docTitle,
					position: Number(doc?.position || nextPosition),
					hasChildren: Boolean(doc?.hasChildren ?? false),
				},
				{ forceCreateBranch: true },
			);
			arrival?.play();
			markSectionMotion(document.querySelector('.sidebar'));
			EventEmitter.emit(NoteEvent.DOCUMENT_RENAMED, new BaseEvent({
				data: { id: Number(insertedDoc?.id || doc?.id), title: docTitle, collectionId },
			}));

			if (parentId !== null)
			{
				EventEmitter.emit(NoteEvent.DOCUMENT_CHILDREN_CHANGED, new BaseEvent({
					data: { parentId, collectionId },
				}));
			}

			if (Number(insertedDoc?.id) > 0)
			{
				await this.openDocument(insertedDoc);
				const routeContext = this.#getRouteDocumentContext();
				if (routeContext)
				{
					routeContext.autoEdit = true;
					routeContext.titleDefault = doc?.isTitleDefault === true;
					routeContext.titleFocusOnTouch = fromNativeSheet === true;
				}
			}

			return Number(insertedDoc?.id) > 0;
		}
		catch (error)
		{
			this.#onFail(error);

			return false;
		}
	}

	// The copy of an article, made by the editor: it lands right under its original. The server has already
	// placed it and moved the rows below it, so no optimistic row is drawn and no place is guessed - and a
	// pull of the same creation may have arrived first, in which case the row is merged, not doubled. A
	// branch never opened stays unopened: its parent only learns it has children.
	async revealDuplicatedDocument(doc: Object | null, { open = true }: { open?: boolean } = {}): Promise<void>
	{
		await this.#revealDocument(doc, { open });
	}

	// An article created by the editor, revealed the same way as a copy. `edit` opens it ready for typing.
	async revealCreatedDocument(
		doc: Object | null,
		{ open = false, edit = false }: { open?: boolean, edit?: boolean } = {},
	): Promise<void>
	{
		const opened = await this.#revealDocument(doc, { open });
		if (!opened || !edit)
		{
			return;
		}

		const routeContext = this.#getRouteDocumentContext();
		if (routeContext)
		{
			routeContext.autoEdit = true;
			routeContext.titleDefault = doc.isTitleDefault === true;
		}
	}

	// A template lives in no base of the tree: it opens by its route alone. `edit` opens it ready for typing;
	// a new one keeps its default name behind the hint.
	async openTemplate(doc: Object | null, { edit = false }: { edit?: boolean } = {}): Promise<void>
	{
		const documentId = Number(doc?.id);
		if (!Number.isInteger(documentId) || documentId <= 0)
		{
			return;
		}

		await this.openDocument({ id: documentId });
		const routeContext = edit ? this.#getRouteDocumentContext() : null;
		if (routeContext)
		{
			routeContext.autoEdit = true;
			routeContext.titleDefault = doc.isTitleDefault === true;
		}
	}

	// Resolves to whether the document was opened.
	async #revealDocument(doc: Object | null, { open }: { open: boolean }): Promise<boolean>
	{
		const documentId = Number(doc?.id);
		if (!Number.isInteger(documentId) || documentId <= 0)
		{
			return false;
		}

		const parentId = this.#toNullableInt(doc.parentId);
		const collectionId = Number(doc.collectionId);
		const arrival = captureRowArrival(parentId);
		if (Type.isArrayFilled(doc.affectedPositions))
		{
			this.#store.actions.applyDocumentPositions(doc.affectedPositions);
		}

		const insertedDoc = this.#store.actions.insertDocumentLocal({ ...doc, hasChildren: false });
		arrival?.play();
		markSectionMotion(document.querySelector('.sidebar'));

		if (parentId !== null)
		{
			EventEmitter.emit(NoteEvent.DOCUMENT_CHILDREN_CHANGED, new BaseEvent({
				data: { parentId, collectionId },
			}));
		}

		if (!open)
		{
			return false;
		}

		await this.openDocument(insertedDoc ?? doc);

		return true;
	}

	// Standalone from confirmCreateDocument: throws on failure so the caller (file drop
	// service) can show the failure its own way.
	async createDocumentFromMarkdownFile(
		collectionId: number,
		parentId: number | null,
		title: string,
		markdown: string,
		{ open = false }: { open?: boolean } = {},
	): Promise<SidebarDocument>
	{
		this.#expandCreationPlace(collectionId, parentId);
		const dto = await createDocument({ collectionId, parentId, title, markdown });
		const insertedDoc = this.insertCreatedDocument(dto, { collectionId, parentId, title });

		if (open && Number(insertedDoc?.id) > 0)
		{
			await this.openDocument(insertedDoc);
			const routeContext = this.#getRouteDocumentContext();
			if (routeContext)
			{
				routeContext.autoEdit = true;
			}
		}

		return insertedDoc;
	}

	// The row of an article note.core has just created from a file, under the place it was created in.
	insertCreatedDocument(
		dto: Object,
		{ collectionId, parentId, title }: { collectionId: number, parentId: number | null, title: string },
	): SidebarDocument
	{
		this.#expandCreationPlace(collectionId, parentId);
		const doc = SidebarApi.normalizeCreatedDocument(dto, collectionId, parentId);
		const nextPosition = this.#store.queries.getChildren(collectionId, parentId).length + 1;
		const insertedDoc = this.#store.actions.insertDocumentLocal(
			{
				...doc,
				collectionId,
				parentId,
				title,
				position: Number(doc?.position || nextPosition),
				hasChildren: Boolean(doc?.hasChildren ?? false),
			},
			{ forceCreateBranch: true },
		);
		EventEmitter.emit(NoteEvent.DOCUMENT_RENAMED, new BaseEvent({
			data: { id: Number(insertedDoc?.id || doc?.id), title, collectionId },
		}));

		if (parentId !== null)
		{
			EventEmitter.emit(NoteEvent.DOCUMENT_CHILDREN_CHANGED, new BaseEvent({
				data: { parentId, collectionId },
			}));
		}

		return insertedDoc;
	}

	#expandCreationPlace(collectionId: number, parentId: number | null): void
	{
		if (parentId === null)
		{
			this.#uiState.expandedCollections[collectionId] = true;
		}
		else
		{
			this.#store.state.expandedDocs[parentId] = true;
		}
	}

	// `rowKey` names the one place the field opens in: a document drawn in the tree and in a list opens one field.
	renameDocument(doc: SidebarDocument, rowKey: string | null = null): void
	{
		if (!this.canEditDocument(doc))
		{
			return;
		}

		this.#uiState.renamingDocId = Number(doc.id);
		this.#uiState.renamingRowKey = rowKey;
	}

	// Resolves to whether the title was saved; on a failure the field stays open with what was typed.
	// `silent` leaves the failure to the caller: "Undo" reports its own. Its field is none of the undo's:
	// one opened while the undo was on its way stays as it is.
	async confirmRenameDocument(
		docId: number,
		newTitle: string,
		collectionId: number,
		{ silent = false, recorder = null }: { silent?: boolean, recorder?: Recorder | null } = {},
	): Promise<boolean>
	{
		if (!newTitle)
		{
			this.cancelRenameDocument();
			recorder?.discard();

			return false;
		}

		try
		{
			const stored = recorder === null
				? null
				: this.#store.queries.findLoadedDocument?.(Number(collectionId), Number(docId)) ?? null
			;
			if (stored)
			{
				recorder.capture({
					parentId: this.#toNullableInt(stored.parentId),
					position: positionAmong(this.#store.queries, stored),
					title: String(stored.title ?? ''),
				});
			}

			await this.#api.updateDocument(Number(docId), newTitle);
			NoteAnalytics.documentUpdated(true);
			// Closed before the row takes the new title: the field must not outlive the save and be saved again.
			if (!silent && this.#uiState.renamingDocId === Number(docId))
			{
				this.cancelRenameDocument();
			}
			this.#store.actions.updateDocumentLocal(
				Number(docId),
				{ title: newTitle },
				{ collectionId: Number(collectionId) },
			);
			EventEmitter.emit(NoteEvent.DOCUMENT_RENAMED, new BaseEvent({
				data: { id: Number(docId), title: newTitle, collectionId: Number(collectionId) },
			}));
			this.#renameChannel?.postMessage({
				type: 'documentRenamed',
				id: Number(docId),
				title: newTitle,
				collectionId: Number(collectionId),
			});
			recorder?.commit({ title: newTitle });

			return true;
		}
		catch (error)
		{
			recorder?.discard();
			NoteAnalytics.documentUpdated(false);
			if (!silent)
			{
				this.#onFail(error);
			}

			return false;
		}
	}

	cancelRenameDocument(): void
	{
		this.#uiState.renamingDocId = null;
		this.#uiState.renamingRowKey = null;
	}

	async restoreDocument(doc: SidebarDocument): Promise<void>
	{
		if (!this.canManageDocument(doc))
		{
			return;
		}

		const documentId = Number(doc.id);
		if (!Number.isInteger(documentId) || documentId <= 0)
		{
			return;
		}

		try
		{
			const restored = await this.#api.restoreDocument(documentId);
			// What may be done to the articles of both bases changed with the article, and only a read of
			// the lists tells how; the initiator never receives the push of its own restore.
			this.#store.actions.suspendRowRights([doc.collectionId, restored?.collectionId]);

			if (restored && Number(restored.id) > 0)
			{
				this.#ensureCollectionInStore(restored.restoredCollection);

				const restoredDoc = {
					...restored,
					id: Number(restored.id),
					collectionId: Number(restored.collectionId),
					parentId: restored.parentId === null || restored.parentId === undefined || restored.parentId === ''
						? null
						: Number(restored.parentId),
					title: String(restored.title ?? doc.title ?? ''),
					position: Number(restored.position ?? doc.position ?? 0),
					hasChildren: Boolean(restored.hasChildren ?? doc.hasChildren ?? false),
					isArchived: false,
				};
				const inserted = this.#store.actions.insertDocumentLocal(restoredDoc, { forceCreateBranch: true });

				// Expand the collection and ancestor chain so the restored doc is visible.
				this.#uiState.expandedCollections[restoredDoc.collectionId] = true;
				let ancestorId = restoredDoc.parentId;
				const visited = new Set();
				while (Number.isInteger(ancestorId) && ancestorId > 0 && !visited.has(ancestorId))
				{
					visited.add(ancestorId);
					this.#store.state.expandedDocs[ancestorId] = true;
					const ancestorDoc = this.#store.queries.findLoadedDocument(restoredDoc.collectionId, ancestorId);
					ancestorId = ancestorDoc?.parentId === null || ancestorDoc?.parentId === undefined
						? null
						: Number(ancestorDoc.parentId);
				}

				if (restoredDoc.parentId !== null)
				{
					EventEmitter.emit(NoteEvent.DOCUMENT_CHILDREN_CHANGED, new BaseEvent({
						data: { parentId: restoredDoc.parentId, collectionId: restoredDoc.collectionId },
					}));
				}

				if (inserted)
				{
					EventEmitter.emit(NoteEvent.DOCUMENT_RENAMED, new BaseEvent({
						data: {
							id: restoredDoc.id,
							title: restoredDoc.title,
							collectionId: restoredDoc.collectionId,
						},
					}));
				}
			}

			if (this.#getRouteDocumentId() === documentId && this.#reloadRouteDocumentContext)
			{
				await this.#reloadRouteDocumentContext();
			}
		}
		catch (error)
		{
			this.#onFail(error);
		}
	}

	// True once the server has taken the article away.
	async archiveDocument(
		doc: SidebarDocument,
		{ recorder = null }: { recorder?: Recorder | null } = {},
	): Promise<boolean>
	{
		if (!this.canManageDocument(doc))
		{
			recorder?.discard();

			return false;
		}

		// Offer the "with nested" choice only when the node actually has children; the
		// checkbox defaults to ON (cascade), unchecking it lifts the children one level up.
		const hasChildren = this.#resolveHasChildren(doc);
		const { confirmed, withNested } = await this.#dialog.confirmArchive({
			message: this.#messages.confirmArchiveDocument,
			title: this.#messages.confirmArchiveDocumentTitle,
			confirmText: this.#messages.archiveConfirm,
			offerNested: hasChildren,
			nestedLabel: this.#messages.archiveWithNested,
			nestedDefault: true,
		});
		if (!confirmed)
		{
			recorder?.discard();

			return false;
		}

		try
		{
			await this.#recordRemoval(doc, hasChildren, withNested, recorder);
			await this.#api.archiveDocument(Number(doc.id), withNested);
			const collectionId = Number(doc.collectionId);
			const parentId = this.#toNullableInt(doc.parentId);
			const shouldLeaveDocumentPage = this.#isRouteDocumentInSubtree(Number(doc.id), collectionId);
			this.#store.actions.markListsAfterDocumentArchive({
				collectionId,
				documentIds: [Number(doc.id)],
				// The descendants went along, and the client does not know them all.
				requestRefetch: withNested === true && hasChildren,
			});
			this.#store.actions.removeDocumentLocal(collectionId, parentId, Number(doc.id));
			// Whether the tree held the article or not: the lists may hold it, and the rows of its base
			// wait for them to be read again.
			this.#store.actions.suspendRowRights([collectionId]);

			// Without cascade the direct children were re-hung onto this node's parent
			// (grandparent, or root when parentId is null) — refetch that branch so they resurface.
			if (!withNested && hasChildren)
			{
				this.#store.actions.invalidateBranch(collectionId, parentId);
				await this.#store.actions.loadDocuments(collectionId, parentId, false);
			}

			if (parentId !== null)
			{
				EventEmitter.emit(NoteEvent.DOCUMENT_CHILDREN_CHANGED, new BaseEvent({
					data: { parentId, collectionId },
				}));
			}

			if (shouldLeaveDocumentPage)
			{
				await this.#redirectAfterDocumentRemoval(collectionId);
			}

			recorder?.commit();

			return true;
		}
		catch (error)
		{
			recorder?.discard();
			this.#onFail(error);

			return false;
		}
	}

	// True once the server has taken the article away.
	async deleteDocument(
		doc: SidebarDocument,
		{ recorder = null }: { recorder?: Recorder | null } = {},
	): Promise<boolean>
	{
		if (!this.canManageDocument(doc))
		{
			recorder?.discard();

			return false;
		}

		// Offer the "with nested" choice only when the node actually has children; the
		// checkbox defaults to ON (cascade), unchecking it lifts the children one level up.
		const hasChildren = this.#resolveHasChildren(doc);
		const { confirmed, withNested } = await this.#dialog.confirmDelete({
			message: this.#messages.confirmDeleteDocument,
			title: this.#messages.confirmDeleteDocumentTitle,
			confirmText: this.#messages.delete,
			offerNested: hasChildren,
			nestedLabel: this.#messages.deleteWithNested,
			nestedDefault: true,
		});
		if (!confirmed)
		{
			recorder?.discard();

			return false;
		}

		try
		{
			await this.#recordRemoval(doc, hasChildren, withNested, recorder);
			await this.#api.deleteDocument(Number(doc.id), withNested);
			const collectionId = Number(doc.collectionId);
			const parentId = this.#toNullableInt(doc.parentId);
			const shouldLeaveDocumentPage = this.#isRouteDocumentInSubtree(Number(doc.id), collectionId);
			this.#store.actions.markListsAfterDocumentDelete({
				collectionId,
				documentIds: [Number(doc.id)],
				// The descendants went along, and the client does not know them all.
				requestRefetch: withNested === true && hasChildren,
			});
			this.#store.actions.removeDocumentLocal(collectionId, parentId, Number(doc.id));
			// Whether the tree held the article or not: the lists may hold it, and the rows of its base
			// wait for them to be read again.
			this.#store.actions.suspendRowRights([collectionId]);

			// Without cascade the direct children were re-hung onto this node's parent
			// (grandparent, or root when parentId is null) — refetch that branch so they resurface.
			if (!withNested && hasChildren)
			{
				this.#store.actions.invalidateBranch(collectionId, parentId);
				await this.#store.actions.loadDocuments(collectionId, parentId, false);
			}

			if (parentId !== null)
			{
				EventEmitter.emit(NoteEvent.DOCUMENT_CHILDREN_CHANGED, new BaseEvent({
					data: { parentId, collectionId },
				}));
			}

			if (shouldLeaveDocumentPage)
			{
				await this.#redirectAfterDocumentRemoval(collectionId);
			}

			recorder?.commit();

			return true;
		}
		catch (error)
		{
			recorder?.discard();
			this.#onFail(error);

			return false;
		}
	}

	// The place of the article and the nested ones it leaves behind are read before the server takes it away.
	async #recordRemoval(
		doc: SidebarDocument,
		hasChildren: boolean,
		withNested: boolean,
		recorder: Recorder | null,
	): Promise<void>
	{
		if (recorder === null)
		{
			return;
		}

		recorder.capture({
			parentId: this.#toNullableInt(doc.parentId),
			position: positionAmong(this.#store.queries, doc),
			title: String(doc.title ?? ''),
			hasChildren,
			withNested: withNested !== false,
		});
		await this.#prepareChildren?.({ ...doc, hasChildren }, withNested !== false, recorder);
	}

	async #redirectAfterDocumentRemoval(collectionId: number): Promise<void>
	{
		this.#store.actions.clearDocumentSelection();
		const targetRoute = this.#findCollection(collectionId)
			? { name: this.#workspaceRouteName, params: { id: collectionId } }
			: { name: this.#homeRouteName };
		await this.#router.replace(targetRoute);
	}

	#toNullableInt(value: mixed): number | null
	{
		if (value === null || value === undefined || value === '')
		{
			return null;
		}

		return Number(value);
	}

	// The `get` bootstrap payload (a document already loaded in the sidebar tree) omits
	// hasChildren, while getOpenContext includes it. Trust an explicit boolean on the doc,
	// otherwise fall back to the sidebar store, which carries the flag from list/tree responses.
	#resolveHasChildren(doc: SidebarDocument): boolean
	{
		if (typeof doc?.hasChildren === 'boolean')
		{
			return doc.hasChildren;
		}

		const stored = this.#store.queries.findLoadedDocumentAnywhere(Number(doc?.id));

		return Boolean(stored?.hasChildren);
	}

	#getRouteDocumentId(): number
	{
		const route = this.#router?.currentRoute?.value;
		if (!route || route.name !== this.#documentRouteName)
		{
			return 0;
		}

		const docId = Number(route.params?.id);

		return Number.isInteger(docId) && docId > 0 ? docId : 0;
	}

	#isRouteDocumentInSubtree(rootDocId: number, collectionId: number): boolean
	{
		const normalizedRootId = Number(rootDocId);
		const normalizedCollectionId = Number(collectionId);
		const routeDocId = this.#getRouteDocumentId();
		if (
			!Number.isInteger(normalizedRootId) || normalizedRootId <= 0
			|| !Number.isInteger(normalizedCollectionId) || normalizedCollectionId <= 0
			|| routeDocId <= 0
		)
		{
			return false;
		}

		if (routeDocId === normalizedRootId)
		{
			return true;
		}

		const routeContext = this.#getRouteDocumentContext();
		const routeDoc = routeContext?.document ?? null;
		if (!routeDoc || Number(routeDoc.collectionId) !== normalizedCollectionId)
		{
			return false;
		}

		const visited = new Set([routeDocId]);
		let parentId = this.#toNullableInt(routeDoc.parentId);
		while (parentId !== null && Number.isInteger(parentId) && parentId > 0 && !visited.has(parentId))
		{
			if (parentId === normalizedRootId)
			{
				return true;
			}
			visited.add(parentId);
			const parent = this.#store.queries.findLoadedDocument(normalizedCollectionId, parentId);
			if (!parent)
			{
				return false;
			}
			parentId = this.#toNullableInt(parent.parentId);
		}

		return false;
	}

	#ensureCollectionInStore(restoredCollection: mixed): void
	{
		if (!Type.isPlainObject(restoredCollection))
		{
			return;
		}

		const collectionId = Number(restoredCollection.id);
		if (!Number.isInteger(collectionId) || collectionId <= 0)
		{
			return;
		}

		if (this.#findCollection(collectionId))
		{
			return;
		}

		this.#store.actions.insertCollectionLocal({
			...restoredCollection,
			id: collectionId,
		});

		// Restored collections must appear collapsed so the user doesn't see
		// an expanded node with no loaded children until hover triggers prefetch.
		delete this.#uiState.expandedCollections[collectionId];
	}

	#findCollection(collectionId: number): Object | null
	{
		const normalizedCollectionId = Number(collectionId);
		if (!Number.isInteger(normalizedCollectionId) || normalizedCollectionId <= 0)
		{
			return null;
		}

		return this.#store.state.collections.value.find((item) => Number(item.id) === normalizedCollectionId) ?? null;
	}

	#canEditCollection(collectionId: number): boolean
	{
		return Boolean(this.#findCollection(collectionId)?.canEditCollection);
	}

	#canManagePermissionsInCollection(collectionId: number): boolean
	{
		return Boolean(this.#findCollection(collectionId)?.canManagePermissions);
	}
}
