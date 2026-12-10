import { Type } from 'main.core';

const MAX_BRANCH_LOAD_ITERATIONS = 100;

export class SidebarRouteSyncService
{
	#store: Object;
	#router: Object;
	#uiState: Object;
	#messages: Object;
	#emitAction: (action: string, payload?: Object) => void;
	#getRouteDocumentContext: () => Object | null;
	#hydrateFromInitialContext: (context: Object) => boolean;
	#rememberPath: (collectionId: number, documentIds: number[]) => void;
	#documentRouteName: string;
	#homeRouteName: string;
	#sharedRouteName: string;
	#archiveRouteName: string;
	#recycleBinRouteName: string;
	#workspaceRouteName: string;
	#searchRouteName: string;
	#treeRouteName: string;
	// The layer of the search is put by this service only; the panel leaving takes it off only if it is there.
	#publicMode: boolean;
	#api: { getDocumentPath(id: number): Promise<Object | null> } | null;
	#revealRow: (docId: number) => mixed;
	#openSection: (section: 'collections' | 'shared') => mixed;

	constructor({
		store,
		router,
		uiState,
		messages,
		emitAction,
		getRouteDocumentContext = () => null,
		hydrateFromInitialContext = null,
		rememberPath = () => {},
		routeNames = {},
		publicMode = false,
		api = null,
		revealRow = () => {},
		openSection = () => {},
	}: {
		store: Object,
		router: Object,
		uiState: Object,
		messages: Object,
		emitAction: (action: string, payload?: Object) => void,
		getRouteDocumentContext?: () => Object | null,
		hydrateFromInitialContext?: ((context: Object) => boolean) | null,
		rememberPath?: (collectionId: number, documentIds: number[]) => void,
		routeNames?: {
			document?: string,
			home?: string,
			shared?: string,
			archive?: string,
			recyclebin?: string,
			workspace?: string,
			search?: string,
			tree?: string,
		},
		publicMode?: boolean,
		api?: { getDocumentPath(id: number): Promise<Object | null> } | null,
		revealRow?: (docId: number) => mixed,
		// Opens a folded section the way a press on its header does.
		openSection?: (section: 'collections' | 'shared') => mixed,
	})
	{
		this.#store = store;
		this.#router = router;
		this.#uiState = uiState;
		this.#messages = messages;
		this.#emitAction = emitAction;
		this.#getRouteDocumentContext = getRouteDocumentContext;
		this.#hydrateFromInitialContext = hydrateFromInitialContext
			?? ((context) => store.actions.hydrateFromInitialContext(context));
		this.#rememberPath = rememberPath;
		this.#documentRouteName = routeNames.document || 'document';
		this.#homeRouteName = routeNames.home || 'home';
		this.#sharedRouteName = routeNames.shared || 'shared';
		this.#archiveRouteName = routeNames.archive || 'archive';
		this.#recycleBinRouteName = routeNames.recyclebin || 'recyclebin';
		this.#workspaceRouteName = routeNames.workspace || 'workspace';
		this.#searchRouteName = routeNames.search || 'search';
		this.#treeRouteName = routeNames.tree || 'tree';
		this.#publicMode = Boolean(publicMode);
		this.#api = api;
		this.#revealRow = revealRow;
		this.#openSection = openSection;
	}

	async bootstrap({ skipInitialCollectionsLoad = false }: { skipInitialCollectionsLoad?: boolean } = {}): Promise<void>
	{
		if (skipInitialCollectionsLoad)
		{
			this.#subscribeToPullEvents();

			return;
		}

		try
		{
			await this.#store.actions.loadCollections(false);
		}
		catch
		{
			// store already handles load errors
		}

		this.#subscribeToPullEvents();
	}

	#subscribeToPullEvents(): void
	{
		const subscribe = this.#store.actions?.subscribeToPullEvents;
		if (typeof subscribe !== 'function')
		{
			return;
		}

		try
		{
			subscribe();
		}
		catch
		{
			// Pull subscription is best-effort — never break bootstrap.
		}
	}

	destroy(): void
	{
		const unsubscribe = this.#store.actions?.unsubscribeFromPullEvents;
		if (typeof unsubscribe !== 'function')
		{
			return;
		}

		try
		{
			unsubscribe();
		}
		catch
		{
			// Best-effort teardown — never throw on destroy.
		}
	}

	getRouteDocumentId(route: Object = this.#router?.currentRoute?.value): number
	{
		if (!route || route.name !== this.#documentRouteName)
		{
			return 0;
		}

		const docId = Number(route.params?.id);

		return Number.isInteger(docId) && docId > 0 ? docId : 0;
	}

	async syncFromRouteContext(
		withCollectionFallback: boolean = false,
		options: { previousRouteName?: string } = {},
	): Promise<void>
	{
		const previousRouteName = String(options?.previousRouteName || '');
		const currentRouteName = String(this.#router?.currentRoute?.value?.name || '');
		if (currentRouteName === this.#sharedRouteName)
		{
			this.#store.actions.setSharedView(true);

			return;
		}

		if (currentRouteName === this.#archiveRouteName)
		{
			this.#store.actions.setArchiveView(true);

			return;
		}

		if (currentRouteName === this.#recycleBinRouteName)
		{
			this.#store.actions.setRecycleBinView(true);

			return;
		}

		this.#store.actions.setSharedView(false);
		this.#store.actions.setArchiveView(false);
		this.#store.actions.setRecycleBinView(false);

		if (currentRouteName === this.#searchRouteName)
		{
			// Search page does not belong to any collection — clear selection so
			// no sidebar item gets highlighted as active.
			this.#store.actions.clearSelection();

			return;
		}

		const syncOwnRoute = {
			[this.#workspaceRouteName]: () => this.#syncWorkspaceRoute(),
			[this.#treeRouteName]: () => this.#syncTreeRoute(),
		}[currentRouteName];
		if (syncOwnRoute)
		{
			await syncOwnRoute();

			return;
		}

		const context = this.#getRouteDocumentContext();
		const status = String(context?.status || 'idle');
		const routeDocId = Number(context?.docId || this.getRouteDocumentId());

		if (status === 'ready' && Type.isPlainObject(context?.document))
		{
			await this.#syncDocumentContext(context);

			return;
		}

		if (status === 'not_found' || status === 'error')
		{
			await this.#handleInvalidDocumentRoute(status);

			return;
		}

		if (status === 'loading' && Number.isInteger(routeDocId) && routeDocId > 0)
		{
			return;
		}

		await this.#ensureHomeCollectionSelected(withCollectionFallback, previousRouteName, currentRouteName);
		this.#store.actions.clearDocumentSelection();
	}

	// The bare tree screen is the way back from an article: the selected row and the open branches stay as
	// they were. With `doc` the chain of the article is opened and its row selected and brought into sight.
	async #syncTreeRoute(): Promise<void>
	{
		const docId = this.#treeRouteDocId();
		if (docId === 0)
		{
			return;
		}

		let path = null;
		try
		{
			path = await this.#api?.getDocumentPath(docId) ?? null;
		}
		catch
		{
			// A refusal is handled as a missing document: the screen stays, without the parameter.
		}

		if (this.#treeRouteDocId() !== docId)
		{
			return;
		}

		const sharedCollectionId = this.#toNullableInt(path?.sharedCollectionId);
		if (sharedCollectionId !== null && sharedCollectionId > 0)
		{
			// Its base is not in the tree, so the row is the one of the shared section. The row is selected
			// even when its chain cannot be read: the article itself is there.
			await this.#revealSharedDocument(docId, sharedCollectionId, path);
			if (this.#treeRouteDocId() !== docId)
			{
				return;
			}

			this.#selectTreeRow(docId, 'shared');

			return;
		}

		const collectionId = this.#toNullableInt(path?.collectionId) ?? this.#publicCollectionId();
		const revealed = path !== null && collectionId !== null && collectionId > 0
			&& await this.#revealTreeDocument(docId, collectionId, path);
		if (this.#treeRouteDocId() !== docId)
		{
			return;
		}

		if (!revealed)
		{
			await this.#dropTreeRouteDoc();

			return;
		}

		this.#selectTreeRow(docId, 'collections');
	}

	#treeRouteDocId(): number
	{
		const route = this.#router?.currentRoute?.value;
		if (!route || route.name !== this.#treeRouteName)
		{
			return 0;
		}

		const docId = Number(route.query?.doc);

		return Number.isInteger(docId) && docId > 0 ? docId : 0;
	}

	// The link names exactly one base, and a path climbed in its tree may not know it yet.
	#publicCollectionId(): number | null
	{
		if (!this.#publicMode)
		{
			return null;
		}

		return this.#toNullableInt(this.#store.state.collections.value[0]?.id);
	}

	// Every level of the chain is read the way the panel reads it, page after page, until its row stands in it;
	// the branches are opened only when the article itself was reached.
	async #revealTreeDocument(docId: number, collectionId: number, path: Object): Promise<boolean>
	{
		const chain = (Array.isArray(path.ancestors) ? path.ancestors : [])
			.map((ancestor) => this.#toNullableInt(ancestor?.id))
			.filter((id) => id !== null && id > 0)
		;
		const parentId = this.#toNullableInt(path.parentId);
		if ((chain.length > 0 ? chain[chain.length - 1] : null) !== parentId)
		{
			return false;
		}

		await this.#reachCollection(collectionId);
		await this.#store.actions.selectCollection(collectionId, { preserveDocumentSelection: true });
		const levels = [null, ...chain];
		const rows = [...chain, docId];
		for (const [index, levelId] of levels.entries())
		{
			// eslint-disable-next-line no-await-in-loop
			await this.#ensureDocumentLoaded(collectionId, levelId, rows[index], 0);
			const present = this.#store.queries.getChildren(collectionId, levelId)
				.some((item) => Number(item.id) === rows[index])
			;
			if (!present)
			{
				return false;
			}
		}

		await this.#openCollectionsSection();
		this.#uiState.expandedCollections[collectionId] = true;
		this.#expandAncestorDocs(collectionId, parentId);

		return true;
	}

	async #openCollectionsSection(): Promise<void>
	{
		if (!this.#uiState.collectionsSectionExpanded)
		{
			await this.#openSection('collections');
		}
	}

	// The row of a base stands in the list only once the page of bases holding it is read. The page is asked to
	// go on until the base, so a base far down the list takes one read and not one per page before it.
	async #reachCollection(collectionId: number): Promise<void>
	{
		const isListed = () => this.#store.state.collections.value
			.some((item) => Number(item?.id) === collectionId)
		;
		for (let page = 0; page < MAX_BRANCH_LOAD_ITERATIONS && !isListed(); page++)
		{
			if (!this.#store.state.collectionsHasNextPage?.value)
			{
				return;
			}

			// eslint-disable-next-line no-await-in-loop
			if (!await this.#store.actions.loadCollections(true, { throughId: collectionId }))
			{
				return;
			}
		}
	}

	// The section draws the granted roots of a base and the branches under them: the chain of the answer is
	// cut at the first ancestor the reader may not see, so its first node is a root of the section.
	async #revealSharedDocument(docId: number, collectionId: number, path: Object): Promise<boolean>
	{
		const chain = (Array.isArray(path.ancestors) ? path.ancestors : [])
			.map((ancestor) => this.#toNullableInt(ancestor?.id))
			.filter((id) => id !== null && id > 0)
		;
		if (
			!this.#uiState.sharedTreeEnabled
			|| (chain.length > 0 && chain[chain.length - 1] !== this.#toNullableInt(path.parentId))
		)
		{
			return false;
		}

		if (!this.#store.state.sharedSectionExpanded?.value)
		{
			await this.#openSection('shared');
		}

		const rows = [...chain, docId];
		if (!await this.#reachSharedRoot(rows[0]))
		{
			return false;
		}

		for (const [index, levelId] of chain.entries())
		{
			// eslint-disable-next-line no-await-in-loop
			if (!await this.#reachSharedRow(collectionId, levelId, rows[index + 1]))
			{
				return false;
			}
		}

		for (const ancestorId of chain)
		{
			this.#store.state.expandedDocs[ancestorId] = true;
		}

		return true;
	}

	async #reachSharedRoot(rowId: number): Promise<boolean>
	{
		await this.#store.actions.ensureSharedLoaded();
		const isPresent = () => this.#store.state.sharedRootDocs.value.some((item) => Number(item?.id) === rowId);
		for (let page = 0; page < MAX_BRANCH_LOAD_ITERATIONS; page++)
		{
			const cursor = this.#store.state.sharedCursor.value;
			if (isPresent() || !this.#store.state.sharedHasNextPage.value)
			{
				break;
			}

			// eslint-disable-next-line no-await-in-loop
			await this.#store.actions.loadMoreSharedTree();
			if (this.#store.state.sharedCursor.value === cursor)
			{
				break;
			}
		}

		return isPresent();
	}

	async #reachSharedRow(collectionId: number, parentId: number, rowId: number): Promise<boolean>
	{
		const parent = { collectionId, id: parentId };
		await this.#store.actions.prefetchSharedChildren(parent);
		const isPresent = () => this.#store.queries.getSharedChildren(collectionId, parentId)
			.some((item) => Number(item?.id) === rowId)
		;
		const readCount = () => this.#store.queries.getSharedChildren(collectionId, parentId).length;
		for (let page = 0; page < MAX_BRANCH_LOAD_ITERATIONS; page++)
		{
			if (isPresent() || !this.#store.queries.hasNextSharedChildren(collectionId, parentId))
			{
				break;
			}

			// A failed read leaves the branch as it was, and the next turn would ask the same page again.
			const before = readCount();
			// eslint-disable-next-line no-await-in-loop
			await this.#store.actions.loadMoreSharedChildren(parent);
			if (readCount() === before)
			{
				break;
			}
		}

		return isPresent();
	}

	// Brought into sight here and not only by a move of the selection: the row may be the selected one already,
	// and the branches just opened above it are still growing when the selection moves.
	#selectTreeRow(docId: number, origin: string): void
	{
		this.#store.actions.selectDocument(docId, { origin });
		this.#revealRow(docId);
	}

	async #dropTreeRouteDoc(): Promise<void>
	{
		const query = { ...this.#router.currentRoute.value.query };
		delete query.doc;
		await this.#router.replace({ name: this.#treeRouteName, query });
	}

	async #syncWorkspaceRoute(): Promise<void>
	{
		const route = this.#router?.currentRoute?.value;
		const collectionId = Number(route?.params?.id);
		if (!Number.isInteger(collectionId) || collectionId <= 0)
		{
			this.#store.actions.clearSelection();

			return;
		}

		this.#store.actions.clearDocumentSelection();

		const currentSelectedId = Number(this.#store.state.selectedCollectionId.value);
		if (currentSelectedId === collectionId)
		{
			return;
		}

		// Selected, not expanded: only the chevron expands a base. Opening a document still expands
		// its base (see #syncDocumentContext).
		await this.#store.actions.selectCollection(collectionId);
	}

	async #syncDocumentContext(context: Object): Promise<void>
	{
		const document = context.document;
		const docId = Number(document?.id);
		if (!Number.isInteger(docId) || docId <= 0)
		{
			await this.#handleInvalidDocumentRoute();

			return;
		}

		if (document?.sharedAccess === true)
		{
			// Its base is not in the tree, so the document is highlighted in the shared section.
			this.#store.actions.selectDocument(docId, { fallbackOrigin: 'shared' });
			this.#emitAction('onOpenDocument', { docId, collectionId: 0 });

			return;
		}

		if (document?.isTemplate === true)
		{
			// A template lives in no base of the tree: nothing there is selected or opened for it.
			this.#store.actions.clearDocumentSelection();
			this.#emitAction('onOpenDocument', { docId, collectionId: 0 });

			return;
		}

		if (document?.isTrashed === true)
		{
			// Trashed orphan documents may have collectionId === 0 (source collection gone).
			// Skip sidebar tree manipulation; editor renders trashed view from openContext.
			this.#store.actions.clearDocumentSelection();
			const rawCollectionId = Number(document?.collectionId);
			const trashedCollectionId = Number.isInteger(rawCollectionId) && rawCollectionId > 0
				? rawCollectionId
				: 0;
			this.#emitAction('onOpenDocument', { docId, collectionId: trashedCollectionId });

			return;
		}

		const collectionId = Number(document?.collectionId);
		if (!Number.isInteger(collectionId) || collectionId <= 0)
		{
			await this.#handleInvalidDocumentRoute();

			return;
		}

		// archived/trashed target is hidden from the sidebar tree, so skip expansion/selection for it
		const shouldExpandSidebarTree = !document?.isArchived && !document?.isTrashed;
		if (shouldExpandSidebarTree)
		{
			// The list of bases is read page by page: a base past the pages read has no row to open the chain in.
			// Reached and its section opened before the selection, so the row is brought into sight once drawn.
			await this.#reachCollection(collectionId);
			await this.#openCollectionsSection();
			if (Number(this.#getRouteDocumentContext()?.docId) !== docId)
			{
				return;
			}

			this.#uiState.expandedCollections[collectionId] = true;
		}

		// Selected before the open context lands: the context writes the id straight into the state, and
		// a selection made by it would keep the section of the previous one, where the row is not drawn.
		const openContext = Type.isPlainObject(context.openContext) ? context.openContext : null;
		if (openContext && shouldExpandSidebarTree)
		{
			this.#store.actions.selectDocument(docId);
		}

		if (openContext && this.#hydrateFromInitialContext(openContext))
		{
			this.#emitAction('onOpenDocument', { docId, collectionId });

			return;
		}

		await this.#store.actions.selectCollection(collectionId, { preserveDocumentSelection: true });

		if (shouldExpandSidebarTree)
		{
			await this.#ensureDocumentLoaded(collectionId, this.#toNullableInt(document.parentId), docId, 0);
			this.#expandAncestorDocs(collectionId, this.#toNullableInt(document.parentId));
			this.#store.actions.selectDocument(docId);
		}
		this.#emitAction('onOpenDocument', { docId, collectionId });
	}

	async #handleInvalidDocumentRoute(status?: string): Promise<void>
	{
		// On a phone a failed opening stays on the article with its retry: the page owns that screen.
		if (this.#uiState?.isMobile === true && status === 'error')
		{
			return;
		}

		// Toast + redirect are owned by pages/document-page.js (single source of truth for unavailable docs).
		// This handler stays as a safety-net to clear sidebar selection and ensure the user leaves the doc route.
		this.#store.actions.clearDocumentSelection();
		if (this.#router.currentRoute.value.name === this.#documentRouteName)
		{
			await this.#router.replace({ name: this.#homeRouteName });
		}
	}

	async #ensureDocumentLoaded(
		collectionId: number,
		parentId: number | null,
		targetDocId: number,
		depth: number = 0,
	): Promise<void>
	{
		const normalizedParentId = this.#toNullableInt(parentId);
		const targetId = Number(targetDocId);
		if (
			depth >= MAX_BRANCH_LOAD_ITERATIONS
			|| !Number.isInteger(targetId)
			|| targetId <= 0
		)
		{
			return;
		}

		const hasTargetLoaded = () => this.#store.queries.getChildren(collectionId, normalizedParentId)
			.some((item) => Number(item.id) === targetId);

		if (hasTargetLoaded())
		{
			return;
		}

		await this.#store.actions.ensureChildrenLoaded(collectionId, normalizedParentId);
		if (hasTargetLoaded())
		{
			return;
		}

		if (!this.#store.queries.hasNextChildren(collectionId, normalizedParentId))
		{
			return;
		}

		// A failed read leaves the level as it was, and the next turn would ask the same page again.
		const readCount = () => this.#store.queries.getChildren(collectionId, normalizedParentId).length;
		const before = readCount();
		await this.#store.actions.loadDocuments(collectionId, normalizedParentId, true);
		if (hasTargetLoaded() || readCount() === before)
		{
			return;
		}

		await this.#ensureDocumentLoaded(collectionId, normalizedParentId, targetId, depth + 1);
	}

	async #ensureHomeCollectionSelected(
		withCollectionFallback: boolean,
		previousRouteName: string = '',
		currentRouteName: string = '',
	): Promise<void>
	{
		if (
			!withCollectionFallback
			|| this.#store.state.selectedCollectionId.value
			|| this.#store.state.collections.value.length === 0
		)
		{
			return;
		}

		// Only redirect from HOME — other routes (search, etc.) fall through this
		// branch with status='idle' but must keep their URL intact.
		if (currentRouteName !== this.#homeRouteName)
		{
			return;
		}

		const firstId = Number(this.#store.state.collections.value[0].id);
		if (!Number.isInteger(firstId) || firstId <= 0)
		{
			return;
		}

		await this.#store.actions.selectCollection(firstId);

		// Loop guard: skip redirect when we just bounced back from workspace/document
		// (via workspace-page onNotFound/onArchived/onDeleted) — keep user on empty HomePage.
		if (
			previousRouteName === this.#workspaceRouteName
			|| previousRouteName === this.#documentRouteName
		)
		{
			return;
		}

		// The route name above is the one this pass started with, and selecting the collection is a
		// round trip: a knowledge base opened, a document opened or a search made while it was in
		// flight would be overridden by the redirect below. Asked again, of the router itself.
		if (this.#router?.currentRoute?.value?.name !== this.#homeRouteName)
		{
			return;
		}

		// And the list is read again for the same reason: the base picked before the round trip may
		// have been deleted or lost its access meanwhile, and redirecting onto it lands the reader on
		// "no rights or deleted" instead of a knowledge base.
		const stillListed = this.#store.state.collections.value
			.some((item) => Number(item?.id) === firstId);
		if (!stillListed)
		{
			return;
		}

		await this.#router.replace({
			name: this.#workspaceRouteName,
			params: { id: String(firstId) },
		});
	}

	#expandAncestorDocs(collectionId: number, parentId: number | null): void
	{
		const visited = new Set();
		const path = [];
		let currentId = parentId;
		while (currentId !== null && currentId > 0 && !visited.has(currentId))
		{
			visited.add(currentId);
			this.#store.state.expandedDocs[currentId] = true;
			path.push(currentId);
			const parentDoc = this.#store.queries.findLoadedDocument(collectionId, currentId);
			currentId = this.#toNullableInt(parentDoc?.parentId);
		}
		this.#rememberPath(collectionId, path.reverse());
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
