import { isNarrowViewport } from '../utils/viewport';

function createInlineEditActions({ collectionUseCases, documentUseCases })
{
	return {
		confirmRenameCollection: (id, name) => collectionUseCases.confirmRenameCollection(id, name),
		cancelRenameCollection: () => collectionUseCases.cancelRenameCollection(),
		confirmRenameDocument: (id, title, collectionId, options) => {
			return documentUseCases.confirmRenameDocument(id, title, collectionId, options);
		},
		cancelRenameDocument: () => documentUseCases.cancelRenameDocument(),
	};
}

function createDndActions({ collectionDndService, documentDndService, favoriteDndService })
{
	return {
		startFavoriteDrag: (row, event) => favoriteDndService.startDrag(row, event),
		onFavoriteListDragOver: (event) => favoriteDndService.onListDragOver(event),
		onFavoriteListDrop: (event) => favoriteDndService.onListDrop(event),
		endFavoriteDrag: () => favoriteDndService.endDrag(),
		startCollectionDrag: (collection, event) => collectionDndService.startDrag(collection, event),
		onCollectionDragOver: (collection, event) => collectionDndService.onDragOver(collection, event),
		onCollectionDrop: async (collection, event) => collectionDndService.onDrop(collection, event),
		onCollectionListDragOver: (event) => collectionDndService.onListDragOver(event),
		onCollectionListDrop: async (event) => collectionDndService.onListDrop(event),
		onCollectionViewportDragOver: (event) => collectionDndService.onViewportDragOver(event),
		onCollectionViewportDrop: async (event) => collectionDndService.onViewportDrop(event),
		endCollectionDrag: () => collectionDndService.endDrag(),
		startDocDrag: (doc, event, boundary = null) => documentDndService.startDrag(doc, event, boundary),
		onDocBranchDragEnter: (payload) => documentDndService.onBranchDragEnter(payload),
		onDocBranchDragOver: (payload) => documentDndService.onBranchDragOver(payload),
		onDocBranchDrop: async (payload) => documentDndService.onBranchDrop(payload),
		onDocCollectionDragOver: (collection, event) => documentDndService.onCollectionDragOver(collection, event),
		onDocCollectionDrop: async (collection, event) => documentDndService.onCollectionDrop(collection, event),
		onDocViewportDragOver: (event) => documentDndService.onViewportDragOver(event),
		onDocViewportDrop: async (event) => documentDndService.onViewportDrop(event),
		endDocDrag: () => documentDndService.clearDrag(),
		invalidateDndRectCache: () => {
			collectionDndService.invalidateDragRectCache();
			documentDndService.invalidateDragRectCache();
			favoriteDndService.invalidateDragRectCache();
		},
	};
}

function createFileDropActions({ fileDropService })
{
	return {
		onSidebarFileDragEnter: (event) => fileDropService.onSidebarDragEnter(event),
		onSidebarFileDragOver: (event) => fileDropService.onSidebarDragOver(event),
		onSidebarFileDragLeave: (event) => fileDropService.onSidebarDragLeave(event),
		clearFileDrag: () => fileDropService.clearFileDrag(),
		onFileDragOverCollection: (collection) => fileDropService.resolveCollectionTarget(collection),
		onFileDropOnCollection: async (collection, event) => fileDropService.handleCollectionDrop(collection, event.dataTransfer.files),
		onFileDragOverDocument: (doc) => fileDropService.resolveDocumentTarget(doc),
		onFileDropOnDocument: async (doc, event) => fileDropService.handleDocumentDrop(doc, event.dataTransfer.files),
	};
}

export function createSidebarActions({
	collectionUseCases,
	documentUseCases,
	collectionDndService,
	documentDndService,
	favoriteDndService,
	keyboardMoveService,
	fileDropService,
	messages,
	router,
	routeNames = {},
	setSidebarWidth = () => {},
	saveSidebarWidth = () => {},
	setSidebarMinWidth = () => {},
	setSidebarCollapsed = () => {},
	toggleSidebarCollapsed = () => false,
	saveSidebarState = () => {},
	setAiChatOpen = () => false,
	suppressSelectionScrollOnce = () => {},
	// A page of a list read above the selected row would push it out of sight.
	keepSelectedRowInSight = (apply) => apply(),
	// The row of the tree screen an article is opened from, kept for the way back (createTreeScreenMemory).
	rememberTreeRow = () => {},
	// A press on "Shared with me" is remembered with the open branches; a fold made by a narrow window is not.
	recordSharedOpen = () => {},
	favoriteActions = {},
	moveActions = {},
	// A getter, because the state is needed at the moment of a press.
	sectionsOpen = () => ({ favorites: false, shared: false, collections: false }),
	// What the narrow window folds by itself stays open in the saved state; a press on the section
	// itself makes the saved state follow the screen again.
	keepSectionSaved = () => {},
	releaseSectionSaved = () => {},
	// Injectable for tests.
	isNarrow = isNarrowViewport,
	// The layout of the page (`state.isMobile`), read at the moment of the search.
	isMobileLayout = () => false,
})
{
	// On a narrow window only one section stays open. Sections are closed through their use cases
	// so that their side effects run as on a press, but the saved state keeps them open: the fold
	// belongs to the window, not to the reader, and a wide window gives the sections back.
	const collapseSectionsExcept = (keep: string): void => {
		if (!isNarrow())
		{
			return;
		}

		const open = sectionsOpen();

		if (keep !== 'collections' && open.collections)
		{
			keepSectionSaved('collections');
			collectionUseCases.toggleCollectionsSection();
		}

		if (keep !== 'shared' && open.shared)
		{
			void documentUseCases.toggleSharedSection();
		}

		if (keep !== 'favorites' && open.favorites && typeof favoriteActions.toggleFavoritesSection === 'function')
		{
			keepSectionSaved('favorites');
			favoriteActions.toggleFavoritesSection();
		}
	};

	return {
		// The favorites block and all three stars go through the store, nothing else.
		...favoriteActions,
		// The "..." of the rows and the "Move article" window.
		...moveActions,
		// Overridden after the spread: opening the block on a narrow window closes the other sections.
		toggleFavoritesSection: () => {
			const wasOpen = sectionsOpen().favorites;
			releaseSectionSaved('favorites');
			favoriteActions.toggleFavoritesSection?.();
			if (!wasOpen)
			{
				collapseSectionsExcept('favorites');
			}
		},
		// The notification filter forces the block open, so it opens a section too.
		setFavoritesSectionExpanded: (expanded) => {
			releaseSectionSaved('favorites');
			favoriteActions.setFavoritesSectionExpanded?.(expanded);
			if (expanded === true)
			{
				collapseSectionsExcept('favorites');
			}
		},
		setCollectionEmoji: (id, emoji) => collectionUseCases.setCollectionEmoji(id, emoji),
		canEditCollection: (collection) => collectionUseCases.canEditCollection(collection),
		canManageCollectionPermissions: (collection) => collectionUseCases.canManageCollectionPermissions(collection),
		canEditDocument: (doc) => documentUseCases.canEditDocument(doc),
		canManageDocument: (doc) => documentUseCases.canManageDocument(doc),
		openCollection: async (collection, origin) => collectionUseCases.openCollection(collection, origin),
		prefetchCollectionChildren: async (collection) => collectionUseCases.prefetchCollectionChildren(collection),
		isCollectionExpanded: (collectionId) => collectionUseCases.isCollectionExpanded(collectionId),
		toggleCollectionExpanded: async (collection, options) => collectionUseCases.toggleCollectionExpanded(
			collection,
			options,
		),
		// Remembered the same way the width and the collapsed panel are: one write per press.
		toggleCollectionsSection: () => {
			const wasOpen = sectionsOpen().collections;
			releaseSectionSaved('collections');
			collectionUseCases.toggleCollectionsSection();
			saveSidebarState();
			if (!wasOpen)
			{
				collapseSectionsExcept('collections');
			}
		},
		toggleSharedSection: () => {
			const wasOpen = sectionsOpen().shared;
			const toggled = documentUseCases.toggleSharedSection();
			recordSharedOpen(!wasOpen);
			if (!wasOpen)
			{
				collapseSectionsExcept('shared');
			}

			return toggled;
		},
		ensureSharedLoaded: () => documentUseCases.ensureSharedLoaded(),
		markAllSharedSeen: () => documentUseCases.markAllSharedSeen(),
		loadMoreSharedTree: () => documentUseCases.loadMoreSharedTree(),
		toggleSharedDoc: (doc) => documentUseCases.toggleSharedDoc(doc),
		prefetchSharedDocumentChildren: (doc) => documentUseCases.prefetchSharedDocumentChildren(doc),
		loadMoreSharedChildren: async (doc) => documentUseCases.loadMoreSharedChildren(doc),
		// Accessible-tree section forces DnD off; editing keeps its own per-doc gate.
		canManageSharedDocument: () => false,
		canEditSharedDocument: (doc) => documentUseCases.canEditDocument(doc),
		loadMoreCollections: async () => collectionUseCases.loadMoreCollections(),
		refreshCollections: async () => collectionUseCases.refreshCollections(),
		openDocument: async (doc, origin) => documentUseCases.openDocument(doc, origin),
		// Same navigation, minus the reveal: the row the user clicked is in frame already.
		openDocumentFromTree: async (doc, origin) => {
			suppressSelectionScrollOnce();
			rememberTreeRow(doc, origin);

			return documentUseCases.openDocument(doc, origin);
		},
		prefetchDocumentChildren: async (doc) => documentUseCases.prefetchDocumentChildren(doc),
		toggleDoc: async (doc, options) => documentUseCases.toggleDoc(doc, options),
		loadMoreChildren: async (doc) => keepSelectedRowInSight(() => documentUseCases.loadMoreChildren(doc)),
		createCollection: async () => collectionUseCases.createCollection(),
		createDocument: async () => documentUseCases.createDocument(),
		// On the phone the tree opens on the favorites, and the new article is to be found on the way back:
		// its base is opened in a block of its own.
		createDocumentFromSidebar: async () => {
			const created = await documentUseCases.createDocumentFromSidebar();
			if (created && isMobileLayout() && !sectionsOpen().collections)
			{
				collectionUseCases.toggleCollectionsSection();
				collapseSectionsExcept('collections');
			}

			return created;
		},
		pickCollectionForDocument: async () => documentUseCases.pickCollectionForDocument(),
		createDocumentForCollection: async (collection) => documentUseCases.createDocumentForCollection(collection),
		createChildDocument: async (doc, options) => documentUseCases.createChildDocument(doc, options),
		revealDuplicatedDocument: async (doc, options) => documentUseCases.revealDuplicatedDocument(doc, options),
		revealCreatedDocument: async (doc, options) => documentUseCases.revealCreatedDocument(doc, options),
		openTemplate: async (doc, options) => documentUseCases.openTemplate(doc, options),
		renameCollection: async (collection) => collectionUseCases.renameCollection(collection),
		deleteCollection: async (collection) => collectionUseCases.deleteCollection(collection),
		archiveCollection: async (collection) => collectionUseCases.archiveCollection(collection),
		renameDocument: async (doc, rowKey = null) => documentUseCases.renameDocument(doc, rowKey),
		deleteDocument: async (doc, options) => documentUseCases.deleteDocument(doc, options),
		archiveDocument: async (doc, options) => documentUseCases.archiveDocument(doc, options),
		restoreDocument: async (doc) => documentUseCases.restoreDocument(doc),
		...createDndActions({ collectionDndService, documentDndService, favoriteDndService }),
		moveDocumentByKeyboard: (doc, direction, boundary = null) => keyboardMoveService.moveDocument(
			doc,
			direction,
			boundary,
		),
		moveFavoriteByKeyboard: (rows, row, direction) => keyboardMoveService.moveFavorite(rows, row, direction),
		moveCollectionByKeyboard: (rows, row, direction) => keyboardMoveService.moveCollection(rows, row, direction),
		...createFileDropActions({ fileDropService }),
		...createInlineEditActions({ collectionUseCases, documentUseCases }),
		setSidebarWidth: (width) => setSidebarWidth(width),
		saveSidebarWidth: (width) => saveSidebarWidth(width),
		setSidebarMinWidth: (minWidth) => setSidebarMinWidth(minWidth),
		setSidebarCollapsed: (collapsed) => setSidebarCollapsed(collapsed),
		toggleSidebarCollapsed: () => toggleSidebarCollapsed(),
		saveSidebarState: (payload) => saveSidebarState(payload),
		// The only way the shell flips the rail panel state - mutation goes through
		// actions everywhere in the module.
		setAiChatOpen: (open) => setAiChatOpen(open),
		navigateToShared: () => {
			if (router && routeNames.shared)
			{
				router.push({ name: routeNames.shared });
			}
		},
		navigateToArchive: () => {
			if (router && routeNames.archive)
			{
				router.push({ name: routeNames.archive });
			}
		},
		navigateToRecycleBin: () => {
			if (router && routeNames.recyclebin)
			{
				router.push({ name: routeNames.recyclebin });
			}
		},
		navigateToWorkspace: (collectionId) => {
			const id = Number(collectionId);
			if (!router || !routeNames.workspace || !Number.isInteger(id) || id <= 0)
			{
				return;
			}

			router.push({ name: routeNames.workspace, params: { id } });
		},
	};
}
