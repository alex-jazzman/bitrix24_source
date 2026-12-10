import { Event, Type } from 'main.core';
import { BaseEvent, EventEmitter } from 'main.core.events';
import { computed, ref, watch } from 'ui.vue3';
import { NoteEvent } from '../../services/note-events';
import { SidebarAccessibleTreeActions } from './actions/create-accessible-tree-actions';
import { SidebarCollectionActions } from './actions/create-collections-actions';
import { SidebarDocumentActions } from './actions/create-documents-actions';
import { SidebarErrorActions } from './actions/create-error-actions';
import { SidebarExpansionActions } from './actions/create-expansion-actions';
import { SidebarFavoriteActions } from './actions/create-favorites-actions';
import { SidebarHydrationActions } from './actions/create-hydration-actions';
import { PullCommand, rowWatchCollectionIds, SidebarPullActions } from './actions/create-pull-actions';
import { SidebarSelectionActions } from './actions/create-selection-actions';
import { SidebarStoreQueries } from './queries/create-sidebar-store-queries';
import { SidebarBranchUtils } from './shared/branch-utils';
import { FAVORITES_MODE_NOTIFICATIONS } from './shared/constants';
import { keyOf, normalizeParentId, sharedKey } from './shared/keys';
import { resolveListRefresh } from './shared/list-refresh-rules';
import { collectionAccessKey, createRefreshCoordinator, RefreshKey } from './shared/refresh-coordinator';
import { SidebarStoreState } from './state/create-sidebar-store-state';

class SidebarStore
{
	state;
	actions;
	queries;
	#refreshCoordinator;
	#onVisibilityChange: () => void;
	#unsubscribeFromPullEvents: () => void;
	#stopRowWatches: Array<() => void>;

	// `moveOperations` - the moves this page asked for (MoveOperationRegistry): their pushes are already
	// applied by the move itself.
	constructor(api, {
		messages = {},
		notify = () => {},
		isModeSwitchEnabled = () => true,
		publicMode = false,
		// Present with remembered branches: reopening a row reads the open branches under it in one batch.
		loadOpenBranches = null,
		moveOperations = null,
		// A failed read of the tree with the way to make it again: `(message, retry, error) => void`.
		onLoadError = null,
	} = {})
	{
		const bind = (instance, methodName) => instance[methodName].bind(instance);

		const internalState = new SidebarStoreState();
		const errorActions = new SidebarErrorActions();
		const queryService = new SidebarStoreQueries(internalState, keyOf);
		const branchUtils = new SidebarBranchUtils(internalState, keyOf);
		const setBranchDocs = (collectionId, parentId, list, options = {}) => {
			branchUtils.setBranchDocs(collectionId, parentId, list, options);
		};

		const removeBranch = (collectionId, parentId = null) => {
			branchUtils.removeBranch(collectionId, parentId);
		};

		const setError = (message, retry = null, error = null) => {
			errorActions.setError(message);
			if (retry && onLoadError)
			{
				onLoadError(message, retry, error);
			}
		};

		// Every re-read a push asks for goes through the coordinator. Late-bound readers: they are the
		// actions built below, which mark what a push changed through this very coordinator.
		const refreshReaders = {};
		const isPageVisible = () => document.visibilityState !== 'hidden';
		const listOnScreen = () => (
			internalState.favoritesMode.value === FAVORITES_MODE_NOTIFICATIONS
				? RefreshKey.SUBSCRIPTIONS
				: RefreshKey.FAVORITES
		);
		// The marks of the coordinator live in plain maps; the revision tells the panel that they moved, so a
		// collapsed section a push made stale does not claim to be empty.
		const refreshRevision = ref(0);
		const refreshCoordinator = createRefreshCoordinator({
			isOpen: (key) => {
				switch (key)
				{
					case RefreshKey.SHARED:
						return internalState.sharedSectionExpanded.value;
					// The counters of the mode switch are drawn in the open block only.
					case RefreshKey.FAVORITES:
					case RefreshKey.SUBSCRIPTIONS:
					case RefreshKey.FAVORITES_COUNT:
					case RefreshKey.SUBSCRIPTIONS_COUNT:
						return internalState.favoritesSectionExpanded.value;
					// The list of bases is drawn whatever state its section is in (the rail, the rights of the tree).
					default:
						return true;
				}
			},
			isPageVisible,
			// One list of the block is on screen at a time; the other one waits for its mode. The counters
			// wait for a page of the list on screen when one is due: it carries them.
			isKeyActive: (key) => {
				switch (key)
				{
					case RefreshKey.FAVORITES:
					case RefreshKey.SUBSCRIPTIONS:
						return key === listOnScreen();
					case RefreshKey.FAVORITES_COUNT:
					case RefreshKey.SUBSCRIPTIONS_COUNT:
						return isModeSwitchEnabled() && !refreshCoordinator.isMarked(listOnScreen());
					default:
						return true;
				}
			},
			// Settled here too, with the generation the coordinator set out at, so the panel sees the mark go
			// together with the answer; the coordinator settles the same generation right after.
			read: async (key) => {
				const generation = refreshCoordinator.generationOf(key);
				await refreshReaders[key]?.();
				settleRefresh(key, generation);
			},
		});
		this.#refreshCoordinator = refreshCoordinator;
		const markRefresh = (key) => {
			refreshCoordinator.mark(key);
			refreshRevision.value++;
		};

		const settleRefresh = (key, generation) => {
			refreshCoordinator.settle(key, generation);
			refreshRevision.value++;
		};

		const markedRef = (key) => computed(() => {
			void refreshRevision.value;

			return refreshCoordinator.isMarked(key);
		});
		this.#onVisibilityChange = () => {
			if (isPageVisible())
			{
				refreshCoordinator.onPageVisible();
			}
		};
		Event.bind(document, 'visibilitychange', this.#onVisibilityChange);

		// Late-bound: favoriteActions is constructed below, after the collaborators it needs.
		let favoriteActionsRef = null;
		// Late-bound: pullActions is constructed below after the dispatch table is built.
		let pullActionsRef = null;
		// A rename or a new emoji has to reach the copy the favorites block keeps, and the local patchers
		// are the choke points every such change passes through - local edit, pull, adopted event alike.
		const patchFavorite = (entityType, entityId, fields) => (
			favoriteActionsRef?.patchFavorite(entityType, entityId, fields) === true
		);

		const documentActions = new SidebarDocumentActions({
			api,
			state: internalState,
			queries: queryService,
			keyOf,
			normalizeParentId,
			setBranchDocs,
			removeBranch,
			setError,
			patchFavorite,
		});
		const hydrationActions = new SidebarHydrationActions({
			state: internalState,
			keyOf,
			normalizeParentId,
		});
		const accessibleTreeActions = new SidebarAccessibleTreeActions({
			api,
			state: internalState,
			sharedKey,
			setError,
			notify,
			messages,
			// Late-bound like patchFavorite above: the block is built below, and it is the other
			// reader of this namespace.
			onBranchesDropped: (branches) => favoriteActionsRef?.reloadOpenBranches(branches),
			patchFavorite,
			markStale: markRefresh,
			onSectionOpen: refreshCoordinator.onSectionOpen,
			// Rows of the section draw bells exactly when the mode switch is there.
			isNotifyEnabled: isModeSwitchEnabled,
		});
		const applyDocumentAccessCascade = bind(accessibleTreeActions, 'applyDocumentAccessCascade');

		const collectionActions = new SidebarCollectionActions({
			api,
			state: internalState,
			setError,
			setGlobalPermissions: bind(hydrationActions, 'setGlobalPermissions'),
			removeBranch,
			refreshCollectionWatches: () => pullActionsRef?.refreshCollectionWatches(),
			patchFavorite,
			markListStale: () => refreshCoordinator.mark(RefreshKey.COLLECTIONS),
			// The reader of a base's key is registered with its first mark: the keys are not known ahead.
			markAccessStale: (collectionId) => {
				const key = collectionAccessKey(collectionId);
				refreshReaders[key] ??= () => collectionActions.refreshCollectionAccess(collectionId);
				refreshCoordinator.mark(key);
			},
		});
		const ensureChildrenLoaded = bind(documentActions, 'ensureChildrenLoaded');

		const selectionActions = new SidebarSelectionActions({
			state: internalState,
			ensureChildrenLoaded,
		});

		const favoriteActions = new SidebarFavoriteActions({
			api,
			state: internalState,
			messages,
			notify,
			isFavorite: bind(queryService, 'isFavorite'),
			// The block owns the expansion flags, not the branches: both namespaces are read
			// through their existing loaders, so a branch is never fetched twice.
			ensureChildrenLoaded,
			ensureAccessibleChildrenLoaded: (collectionId, parentId) => (
				accessibleTreeActions.prefetchSharedChildren({ collectionId, id: parentId })
			),
			isBranchLoaded: bind(queryService, 'isBranchLoaded'),
			isAccessibleBranchLoaded: bind(accessibleTreeActions, 'isSharedBranchHydrated'),
			// Which documents an opened branch holds - the set whose coverage is asked for.
			getBranchDocs: (collectionId, parentId, isShared) => (
				isShared
					? accessibleTreeActions.getSharedChildren(collectionId, parentId)
					: queryService.getChildren(collectionId, parentId)
			),
			notifyStateOf: bind(queryService, 'favoriteNotify'),
			// A visitor of a public link has no account and therefore no personal lists: the block is
			// hidden by the shell, and the reads behind it are not made at all.
			personalListsEnabled: !publicMode,
			// Without the mode switch its counters are not read.
			isModeSwitchEnabled,
			markStale: markRefresh,
			onSectionOpen: refreshCoordinator.onSectionOpen,
			isMarked: refreshCoordinator.isMarked,
			generationOf: refreshCoordinator.generationOf,
			settle: settleRefresh,
		});
		favoriteActionsRef = favoriteActions;

		// A list read that failed keeps its mark: the block shows the error, and the read is made again
		// when the reader comes back to it.
		const failedListRead = (error) => {
			if (error !== null)
			{
				throw new Error(String(error));
			}
		};
		Object.assign(refreshReaders, {
			[RefreshKey.SHARED]: () => accessibleTreeActions.reloadStaleSharedSection(),
			[RefreshKey.FAVORITES]: async () => {
				await favoriteActions.reloadFavorites();
				failedListRead(internalState.favoritesError.value);
			},
			[RefreshKey.SUBSCRIPTIONS]: async () => {
				await favoriteActions.reloadSubscriptions();
				failedListRead(internalState.subscriptionsError.value);
			},
			[RefreshKey.FAVORITES_COUNT]: () => favoriteActions.refreshFavoritesCount(),
			[RefreshKey.SUBSCRIPTIONS_COUNT]: () => favoriteActions.refreshSubscriptionsCount(),
			[RefreshKey.COLLECTIONS]: () => collectionActions.reloadCollectionList(),
		});

		const expansionActions = new SidebarExpansionActions({
			state: internalState,
			keyOf,
			getChildren: bind(queryService, 'getChildren'),
			ensureChildrenLoaded,
			loadOpenBranches,
		});

		// What the client holds of the personal lists, as the rules table asks it.
		const listRowsOf = (list) => (
			list === 'subscriptions' ? internalState.subscriptions.value : internalState.favorites.value
		);
		const holdsRow = (list, entityType, entityId) => listRowsOf(list).some((row) => (
			row.entityType === entityType && Number(row.entityId) === Number(entityId)
		));
		const holdsCollection = (list, collectionId) => listRowsOf(list).some((row) => (
			Number(row.collectionId) === collectionId
			|| (row.entityType === 'collection' && Number(row.entityId) === collectionId)
		));
		// Where the loaded documents hang, by the branch of either tree that holds them.
		const placesOfLoaded = () => {
			const places = new Map();
			for (const buckets of [internalState.docsByParent, internalState.sharedDocsByParent])
			{
				for (const [key, docs] of Object.entries(buckets))
				{
					const [parent, collection] = key.split(':').reverse();
					const place = {
						collectionId: Number(collection),
						parentId: parent === 'root' ? null : Number(parent),
					};
					for (const doc of (Array.isArray(docs) ? docs : []))
					{
						places.set(Number(doc.id), place);
					}
				}
			}

			return places;
		};

		const listContextOf = (params) => {
			const collectionId = Number(params?.collectionId);

			let places = null;
			const placeOf = (documentId) => {
				places ??= placesOfLoaded();

				return places.get(documentId) ?? null;
			};
			const holdsBase = (list) => (
				collectionId > 0 ? holdsCollection(list, collectionId) : listRowsOf(list).length > 0
			);

			return {
				hasFavoriteRow: (entityType, entityId) => holdsRow('favorites', entityType, entityId),
				hasSubscriptionRow: (documentId) => holdsRow('subscriptions', 'document', documentId),
				// The chevron of a row follows its children, and the row of a base follows its roots.
				isParentTouched: (documentIds, list) => documentIds.some((id) => {
					const place = placeOf(id);
					if (place === null)
					{
						return false;
					}

					return place.parentId === null
						? holdsRow(list, 'collection', place.collectionId)
						: holdsRow(list, 'document', place.parentId)
					;
				}),
				// A document no branch holds may hang under any row of its base.
				isSubtreeUnknown: (documentIds, list) => (
					holdsBase(list) && documentIds.some((id) => placeOf(id) === null)
				),
				holdsCollection,
				// A list not read yet is not known to be empty: the counter it shows still follows the push.
				favoritesHasNextPage: !internalState.favoritesHydrated.value
					|| internalState.favoritesHasNextPage.value === true,
				subscriptionsHasNextPage: !internalState.subscriptionsLoaded.value
					|| internalState.subscriptionsCursor.value !== null,
				isCollectionVisible: (id) => queryService.findCollection(id) !== null,
				mode: listOnScreen() === RefreshKey.SUBSCRIPTIONS ? 'subscriptions' : 'favorites',
			};
		};

		// Pull-router dispatch table. Phase 1 handlers are wired below.
		// Which personal lists a push costs a read is answered by the rules table. It is asked before the
		// trees take the push: where a document stood is read off them, and the push takes it away.
		const alsoRefreshLists = (command, handler) => (params) => {
			const refresh = resolveListRefresh(command, params, listContextOf(params));
			const result = handler(params);
			favoriteActions.invalidateLists(refresh);

			return result;
		};

		const applyDocumentUpdate = bind(documentActions, 'applyDocumentUpdate');
		const applyDocumentMove = bind(documentActions, 'applyDocumentMove');
		// To the bin and back: the server hides trashed documents from the list, so the row has to go
		// with the document and come back with it.
		const applyDocumentRemoval = bind(documentActions, 'applyDocumentRemoval');
		const applyDocumentActive = bind(documentActions, 'applyDocumentActive');
		const applyDocumentCreate = bind(documentActions, 'applyDocumentCreate');
		const applyCollectionCreate = bind(collectionActions, 'applyCollectionCreate');
		const applyPersonalCollectionCreate = bind(collectionActions, 'applyPersonalCollectionCreate');
		const applyCollectionDelete = bind(collectionActions, 'applyCollectionDelete');
		const applyCollectionArchive = bind(collectionActions, 'applyCollectionArchive');
		const applyCollectionRestore = bind(collectionActions, 'applyCollectionRestore');
		// Two payloads under one command: the global one names the base and puts it back in the list,
		// the collection one names the documents that came back with it. The field that arrived says
		// which, and the base alone is not enough - what was thrown away before it stays in the bin.
		const applyCollectionRestoreFromBin = (params) => {
			if (params?.documentIds || params?.requestRefetch === true)
			{
				return documentActions.applyCollectionTreeRestore(params);
			}

			// Branches cached before the base went to the bin are worth nothing now: its documents
			// left the tree and came back, and not all of them came back.
			documentActions.invalidateCollectionTree(Number(params?.collectionId));

			return collectionActions.applyCollectionRestoreFromBin(params);
		};

		// The base is gone for good: it leaves the list and its branches leave the cache.
		const applyCollectionHardDelete = (params) => {
			documentActions.invalidateCollectionTree(Number(params?.collectionId));

			return collectionActions.applyCollectionHardDelete(params);
		};
		const applyCollectionUpdate = bind(collectionActions, 'applyCollectionUpdate');
		const applyCollectionMove = bind(collectionActions, 'applyCollectionMove');
		const applyCollectionCapabilities = bind(collectionActions, 'applyCollectionCapabilities');
		const applyCollectionListInvalidated = bind(collectionActions, 'applyCollectionListInvalidated');
		// Pull-driven applies: emit DOCUMENT_CHILDREN_CHANGED for affected parents so
		// editor children-block (note-app subscription) refreshes on remote events.
		const emitChildrenChanged = (collectionId, parentId) => {
			const pid = Number(parentId);
			const cid = Number(collectionId);
			if (!Number.isFinite(pid) || pid <= 0 || !Number.isFinite(cid) || cid <= 0)
			{
				return;
			}

			EventEmitter.emit(NoteEvent.DOCUMENT_CHILDREN_CHANGED, new BaseEvent({
				data: { parentId: pid, collectionId: cid },
			}));
		};

		const pullDocumentCreate = async (params) => {
			const result = await applyDocumentCreate(params);
			emitChildrenChanged(params?.collectionId, params?.parentId);

			return result;
		};

		const pullDocumentMove = async (params) => {
			// The push of a move of this tab, which may come before the answer to the request: the move
			// applies itself and tells the page when the answer is in.
			if (moveOperations?.isOwn(params?.operationId, params?.initiatorUserId))
			{
				return false;
			}

			const result = await applyDocumentMove(params);
			const childrenLifted = params?.childrenLifted === true;
			emitChildrenChanged(params?.fromCollectionId ?? params?.collectionId, params?.fromParentId);
			emitChildrenChanged(params?.collectionId, params?.parentId);
			if (childrenLifted)
			{
				emitChildrenChanged(params?.collectionId, params?.documentId);
			}

			// A move of many articles at once names no article: the branches are read again, and there
			// is no single move to tell the page about.
			const documentId = Number(params?.documentId);
			const collectionId = Number(params?.collectionId);
			if (
				!Number.isInteger(documentId) || documentId <= 0
				|| !Number.isInteger(collectionId) || collectionId <= 0
			)
			{
				return result;
			}

			EventEmitter.emit(NoteEvent.DOCUMENT_MOVED, new BaseEvent({
				data: {
					documentId,
					collectionId,
					parentId: normalizeParentId(params?.parentId),
					fromCollectionId: Number(params?.fromCollectionId ?? collectionId),
					source: 'pull',
					operationId: Type.isStringFilled(params?.operationId) ? params.operationId : null,
					path: null,
					withNested: !childrenLifted,
				},
			}));

			return result;
		};

		// The rows of a moved article in both lists follow it. The right in the new base is ours after a
		// move of our own, the one the list of bases states after a move made elsewhere, and unknown for
		// a base the list has not shown. A move to another base changes what may be done to the articles
		// of the base it left, so their rows wait for the lists to be read again - marked before the
		// moved row is patched, which takes it out of that base.
		const applyDocumentMoved = (payload) => {
			const documentId = Number(payload?.documentId);
			const collectionId = Number(payload?.collectionId);
			if (
				!Number.isInteger(documentId) || documentId <= 0
				|| !Number.isInteger(collectionId) || collectionId <= 0
			)
			{
				return;
			}

			const fromCollectionId = Number(payload?.fromCollectionId);
			if (Number.isInteger(fromCollectionId) && fromCollectionId > 0 && fromCollectionId !== collectionId)
			{
				favoriteActions.suspendRowRights([fromCollectionId]);
			}

			let canEditCollection = true;
			if (payload?.source !== 'local')
			{
				const collection = queryService.findCollection(collectionId);
				canEditCollection = collection ? collection.canEditCollection === true : null;
			}

			favoriteActions.patchFavoritePlacement(documentId, {
				collectionId,
				parentId: normalizeParentId(payload?.parentId),
				canEditCollection,
			});
		};

		const pullDocumentActive = async (params) => {
			const result = await applyDocumentActive(params);
			emitChildrenChanged(params?.collectionId, params?.parentId);

			return result;
		};

		const pullDocumentRemoval = async (params) => {
			// Pre-compute affected parents from store before removal mutates it.
			const affectedParents = [];
			const ids = Array.isArray(params?.documentIds) ? params.documentIds : [];
			for (const rawId of ids)
			{
				const id = Number(rawId);
				if (!Number.isFinite(id) || id <= 0)
				{
					continue;
				}

				const found = queryService.findLoadedDocumentAnywhere(id);
				if (found && Number(found.parentId) > 0)
				{
					affectedParents.push({
						collectionId: Number(found.collectionId),
						parentId: Number(found.parentId),
					});
				}
			}

			const result = await applyDocumentRemoval(params);
			for (const ap of affectedParents)
			{
				emitChildrenChanged(ap.collectionId, ap.parentId);
			}

			return result;
		};

		// Tree events reach a document-grant recipient on their personal channel, marked with
		// sharedScope: the collection namespace is not theirs to touch (they have no collection
		// access), so those payloads are applied to the accessible-tree namespace instead.
		const sharedScoped = (params) => params?.sharedScope === true;
		const applySharedUpsert = bind(accessibleTreeActions, 'applySharedDocumentUpsert');
		const applySharedUpdate = bind(accessibleTreeActions, 'applySharedDocumentUpdate');
		const applySharedRemoval = bind(accessibleTreeActions, 'applySharedDocumentRemoval');
		const routeByScope = (sharedHandler, collectionHandler) => (params) => (
			sharedScoped(params) ? sharedHandler(params) : collectionHandler(params)
		);

		const handlers = {
			[PullCommand.DOCUMENT_CREATE]: routeByScope(applySharedUpsert, pullDocumentCreate),
			[PullCommand.DOCUMENT_UPDATE]: routeByScope(applySharedUpdate, applyDocumentUpdate),
			[PullCommand.DOCUMENT_MOVE]: pullDocumentMove,
			[PullCommand.DOCUMENT_ARCHIVE]: alsoRefreshLists(
				PullCommand.DOCUMENT_ARCHIVE,
				routeByScope(applySharedRemoval, pullDocumentRemoval),
			),
			[PullCommand.DOCUMENT_RESTORE]: alsoRefreshLists(
				PullCommand.DOCUMENT_RESTORE,
				routeByScope(applySharedUpsert, pullDocumentActive),
			),
			[PullCommand.DOCUMENT_DELETE]: alsoRefreshLists(
				PullCommand.DOCUMENT_DELETE,
				routeByScope(applySharedRemoval, pullDocumentRemoval),
			),
			// Nothing left for the trees to do: the document left them when it went to the bin.
			[PullCommand.DOCUMENT_HARD_DELETE]: alsoRefreshLists(PullCommand.DOCUMENT_HARD_DELETE, () => {}),
			[PullCommand.DOCUMENT_MENTION_TARGET_CHANGED]: () => {},
			[PullCommand.COLLECTION_CREATE]: applyCollectionCreate,
			[PullCommand.PERSONAL_COLLECTION_CREATE]: applyPersonalCollectionCreate,
			[PullCommand.COLLECTION_UPDATE]: applyCollectionUpdate,
			[PullCommand.COLLECTION_MOVE]: applyCollectionMove,
			[PullCommand.COLLECTION_ARCHIVE]: alsoRefreshLists(
				PullCommand.COLLECTION_ARCHIVE,
				routeByScope(applySharedRemoval, applyCollectionArchive),
			),
			[PullCommand.COLLECTION_RESTORE]: alsoRefreshLists(PullCommand.COLLECTION_RESTORE, applyCollectionRestore),
			[PullCommand.COLLECTION_DELETE]: alsoRefreshLists(
				PullCommand.COLLECTION_DELETE,
				routeByScope(applySharedRemoval, applyCollectionDelete),
			),
			[PullCommand.COLLECTION_RESTORE_FROM_BIN]: alsoRefreshLists(
				PullCommand.COLLECTION_RESTORE_FROM_BIN,
				routeByScope(
					bind(accessibleTreeActions, 'applySharedCollectionRestore'),
					applyCollectionRestoreFromBin,
				),
			),
			// No sharedScope twin: the push carries no ids, so both namespaces read the base alone.
			[PullCommand.COLLECTION_HARD_DELETE]: alsoRefreshLists(PullCommand.COLLECTION_HARD_DELETE, (params) => {
				accessibleTreeActions.applySharedCollectionDropped(params);

				return applyCollectionHardDelete(params);
			}),
			[PullCommand.COLLECTION_CAPABILITIES]: alsoRefreshLists(
				PullCommand.COLLECTION_CAPABILITIES,
				applyCollectionCapabilities,
			),
			[PullCommand.COLLECTION_LIST_INVALIDATED]: alsoRefreshLists(
				PullCommand.COLLECTION_LIST_INVALIDATED,
				applyCollectionListInvalidated,
			),
			[PullCommand.DOCUMENT_ACCESS_CASCADE]: alsoRefreshLists(
				PullCommand.DOCUMENT_ACCESS_CASCADE,
				applyDocumentAccessCascade,
			),
			// Routed for the refusal screen alone (re-emitted on the bus above the handlers): nothing the
			// reader could not see has changed in any tree.
			[PullCommand.DOCUMENT_ACCESS_REQUEST_CLOSED]: () => {},
			// Addressed to the owners of rows a change of the base may have touched: the trees took the
			// broadcast copy, the lists are marked here.
			[PullCommand.PERSONAL_LISTS_CHANGED]: alsoRefreshLists(PullCommand.PERSONAL_LISTS_CHANGED, () => {}),
			[PullCommand.FAVORITE_ADD]: bind(favoriteActions, 'applyFavoriteAdd'),
			[PullCommand.FAVORITE_REMOVE]: bind(favoriteActions, 'applyFavoriteRemove'),
			[PullCommand.FAVORITE_MOVE]: bind(favoriteActions, 'applyFavoriteMove'),
			[PullCommand.SUBSCRIPTION_SET]: bind(favoriteActions, 'applySubscriptionSet'),
			[PullCommand.SUBSCRIPTION_REMOVE]: bind(favoriteActions, 'applySubscriptionRemove'),
			[PullCommand.SHARED_UNREAD_CHANGED]: bind(accessibleTreeActions, 'applySharedUnreadChange'),
		};

		const pullActions = new SidebarPullActions({
			state: internalState,
			handlers,
			publicMode,
		});
		pullActionsRef = pullActions;
		this.#unsubscribeFromPullEvents = bind(pullActions, 'unsubscribeFromPullEvents');
		// The bases of the rows of both lists are watched too: the favorites by the set of their bases, so a
		// reorder asks for nothing, the notifications on every read of the list.
		this.#stopRowWatches = [
			watch(
				() => rowWatchCollectionIds(internalState.favorites.value).join(','),
				() => pullActions.refreshCollectionWatches(),
			),
			watch(internalState.subscriptions, () => pullActions.refreshCollectionWatches()),
		];

		this.state = {
			collections: internalState.collections,
			collectionsLoading: internalState.collectionsLoading,
			collectionsHasNextPage: internalState.collectionsHasNextPage,
			globalPermissions: internalState.globalPermissions,
			selectedCollectionId: internalState.selectedCollectionId,
			selectedOrigin: internalState.selectedOrigin,
			selectedDocId: internalState.selectedDocId,
			selectedSharedView: internalState.selectedSharedView,
			selectedArchiveView: internalState.selectedArchiveView,
			selectedRecycleBinView: internalState.selectedRecycleBinView,
			expandedDocs: internalState.expandedDocs,
			currentRootDocs: queryService.currentRootDocs,
			sharedSectionExpanded: internalState.sharedSectionExpanded,
			sharedLoading: internalState.sharedLoading,
			sharedHydrated: internalState.sharedHydrated,
			sharedStale: internalState.sharedStale,
			sharedHasNextPage: internalState.sharedHasNextPage,
			sharedCursor: internalState.sharedCursor,
			sharedRootDocs: internalState.sharedRootDocs,
			sharedUnreadCount: internalState.sharedUnreadCount,
			sharedUnreadCountCap: internalState.sharedUnreadCountCap,
			sharedUnreadKnown: internalState.sharedUnreadKnown,
			sharedCount: internalState.sharedCount,
			sharedCountCap: internalState.sharedCountCap,
			sharedCountKnown: internalState.sharedCountKnown,
			favorites: internalState.favorites,
			favoritesSectionExpanded: internalState.favoritesSectionExpanded,
			favoritesLoading: internalState.favoritesLoading,
			favoritesHydrated: internalState.favoritesHydrated,
			favoritesStale: internalState.favoritesStale,
			favoritesListMarked: markedRef(RefreshKey.FAVORITES),
			favoritesCountMarked: markedRef(RefreshKey.FAVORITES_COUNT),
			favoritesHasNextPage: internalState.favoritesHasNextPage,
			favoritesError: internalState.favoritesError,
			favoritesMode: internalState.favoritesMode,
			favoritesCount: internalState.favoritesCount,
			favoritesCountCap: internalState.favoritesCountCap,
			subscriptionsCount: internalState.subscriptionsCount,
			subscriptionsCountCap: internalState.subscriptionsCountCap,
			hasSubscriptions: internalState.hasSubscriptions,
			subscriptions: internalState.subscriptions,
			subscriptionsCursor: internalState.subscriptionsCursor,
			subscriptionsLoading: internalState.subscriptionsLoading,
			subscriptionsLoaded: internalState.subscriptionsLoaded,
			subscriptionsStale: internalState.subscriptionsStale,
			subscriptionsListMarked: markedRef(RefreshKey.SUBSCRIPTIONS),
			subscriptionsCountMarked: markedRef(RefreshKey.SUBSCRIPTIONS_COUNT),
			subscriptionsError: internalState.subscriptionsError,
			favoritesExpandedDocs: queryService.favoritesExpandedDocs,
		};

		this.actions = {
			setError,
			hydrateFromInitialContext: bind(hydrationActions, 'hydrateFromInitialContext'),
			hydrateInitialCollections: bind(hydrationActions, 'hydrateInitialCollections'),
			setGlobalPermissions: bind(hydrationActions, 'setGlobalPermissions'),
			invalidateChildren: bind(documentActions, 'invalidateChildren'),
			invalidateBranch: bind(documentActions, 'invalidateBranch'),
			invalidateAllChildren: bind(documentActions, 'invalidateAllChildren'),
			setParentHasChildrenLocal: bind(documentActions, 'setParentHasChildrenLocal'),
			insertDocumentLocal: bind(documentActions, 'insertDocumentLocal'),
			updateDocumentLocal: bind(documentActions, 'updateDocumentLocal'),
			applyDocumentUpdate,
			applySharedDocumentUpdate: applySharedUpdate,
			applyDocumentMove,
			applyDocumentPositions: bind(documentActions, 'applyDocumentPositions'),
			// The same applies are what a local path calls: its initiator never receives the push.
			applyDocumentRemoval: alsoRefreshLists(PullCommand.DOCUMENT_DELETE, applyDocumentRemoval),
			applyDocumentActive: alsoRefreshLists(PullCommand.DOCUMENT_RESTORE, applyDocumentActive),
			// The initiator of a removal from the tree menu: its lists are judged by the rules of the push it
			// will not receive, before the tree loses the document.
			markListsAfterDocumentArchive: alsoRefreshLists(PullCommand.DOCUMENT_ARCHIVE, () => {}),
			markListsAfterDocumentDelete: alsoRefreshLists(PullCommand.DOCUMENT_DELETE, () => {}),
			applyDocumentCreate,
			removeDocumentLocal: bind(documentActions, 'removeDocumentLocal'),
			moveDocumentLocal: bind(documentActions, 'moveDocumentLocal'),
			applyDocumentMoved,
			loadDocuments: bind(documentActions, 'loadDocuments'),
			prefetchChildren: bind(documentActions, 'prefetchChildren'),
			ensureChildrenLoaded,
			insertCollectionLocal: bind(collectionActions, 'insertCollectionLocal'),
			updateCollectionLocal: bind(collectionActions, 'updateCollectionLocal'),
			applyCollectionCreate,
			applyCollectionDelete: alsoRefreshLists(PullCommand.COLLECTION_DELETE, applyCollectionDelete),
			applyCollectionArchive: alsoRefreshLists(PullCommand.COLLECTION_ARCHIVE, applyCollectionArchive),
			applyCollectionRestore: alsoRefreshLists(PullCommand.COLLECTION_RESTORE, applyCollectionRestore),
			applyCollectionUpdate,
			applyCollectionMove,
			applyCollectionCapabilities,
			applyCollectionListInvalidated,
			patchCollectionCapabilities: bind(collectionActions, 'patchCollectionCapabilities'),
			removeCollectionLocal: bind(collectionActions, 'removeCollectionLocal'),
			moveCollectionLocal: bind(collectionActions, 'moveCollectionLocal'),
			applyCollectionPositions: bind(collectionActions, 'applyCollectionPositions'),
			loadCollections: bind(collectionActions, 'loadCollections'),
			selectCollection: bind(selectionActions, 'selectCollection'),
			// Any path that opens an article in this tab - a row, a link, the route - takes its mark off.
			selectDocument: (docId, options) => {
				selectionActions.selectDocument(docId, options);
				accessibleTreeActions.markSharedOpened(Number(docId));
			},
			clearSelection: bind(selectionActions, 'clearSelection'),
			clearDocumentSelection: bind(selectionActions, 'clearDocumentSelection'),
			setSharedView: bind(selectionActions, 'setSharedView'),
			setArchiveView: bind(selectionActions, 'setArchiveView'),
			setRecycleBinView: bind(selectionActions, 'setRecycleBinView'),
			toggleDocExpanded: bind(expansionActions, 'toggleDocExpanded'),
			applyBranches: bind(expansionActions, 'applyBranches'),
			setBranchLoading: bind(expansionActions, 'setBranchLoading'),
			subscribeToPullEvents: bind(pullActions, 'subscribeToPullEvents'),
			unsubscribeFromPullEvents: bind(pullActions, 'unsubscribeFromPullEvents'),
			toggleSharedSection: bind(accessibleTreeActions, 'toggleSharedSection'),
			ensureSharedLoaded: bind(accessibleTreeActions, 'ensureSharedLoaded'),
			loadMoreSharedTree: bind(accessibleTreeActions, 'loadMoreSharedTree'),
			toggleSharedDocExpanded: bind(accessibleTreeActions, 'toggleSharedDocExpanded'),
			prefetchSharedChildren: bind(accessibleTreeActions, 'prefetchSharedChildren'),
			applySharedBranches: bind(accessibleTreeActions, 'applySharedBranches'),
			loadMoreSharedChildren: bind(accessibleTreeActions, 'loadMoreSharedChildren'),
			applyDocumentAccessCascade,
			setSharedUnreadCount: bind(accessibleTreeActions, 'setSharedUnreadCount'),
			setSharedCount: bind(accessibleTreeActions, 'setSharedCount'),
			markSharedOpened: bind(accessibleTreeActions, 'markSharedOpened'),
			markAllSharedSeen: bind(accessibleTreeActions, 'markAllSharedSeen'),
			applySharedUnreadChange: bind(accessibleTreeActions, 'applySharedUnreadChange'),
			hydrateFavorites: bind(favoriteActions, 'hydrateFavorites'),
			loadFavoritesPage: bind(favoriteActions, 'loadFavoritesPage'),
			reloadFavorites: bind(favoriteActions, 'reloadFavorites'),
			retryFavorites: bind(favoriteActions, 'retryFavorites'),
			setFavoritesMode: bind(favoriteActions, 'setFavoritesMode'),
			loadSubscriptionsPage: bind(favoriteActions, 'loadSubscriptionsPage'),
			hydrateHasSubscriptions: bind(favoriteActions, 'hydrateHasSubscriptions'),
			setFavoritesCount: bind(favoriteActions, 'setFavoritesCount'),
			setSubscriptionsCount: bind(favoriteActions, 'setSubscriptionsCount'),
			refreshFavoritesCount: bind(favoriteActions, 'refreshFavoritesCount'),
			refreshSubscriptionsCount: bind(favoriteActions, 'refreshSubscriptionsCount'),
			setFavoritesSectionExpanded: bind(favoriteActions, 'setFavoritesSectionExpanded'),
			toggleFavoritesSection: bind(favoriteActions, 'toggleFavoritesSection'),
			toggleFavorite: bind(favoriteActions, 'toggleFavorite'),
			applyExternalFavorite: bind(favoriteActions, 'applyExternalFavorite'),
			applyExternalNotify: bind(favoriteActions, 'applyExternalNotify'),
			moveFavoriteRow: bind(favoriteActions, 'moveFavoriteRow'),
			toggleFavoriteExpanded: bind(favoriteActions, 'toggleFavoriteExpanded'),
			expandFavoriteNested: bind(favoriteActions, 'expandFavoriteNested'),
			retryFavoriteBranch: bind(favoriteActions, 'retryFavoriteBranch'),
			refreshFavoriteCoverage: bind(favoriteActions, 'refreshFavoriteCoverage'),
			toggleFavoriteNotify: bind(favoriteActions, 'toggleFavoriteNotify'),
			setFavoriteNotify: bind(favoriteActions, 'setFavoriteNotify'),
			clearFavoriteNotify: bind(favoriteActions, 'clearFavoriteNotify'),
			suspendRowRights: bind(favoriteActions, 'suspendRowRights'),
			// A base archived or deleted here: its own favorites row is read again with the block.
			invalidateFavorites: () => favoriteActions.invalidateLists({
				favorites: true,
				subscriptions: false,
				counts: true,
			}),
			patchFavoritePlacement: bind(favoriteActions, 'patchFavoritePlacement'),
		};

		this.queries = {
			getChildren: bind(queryService, 'getChildren'),
			findCollection: bind(queryService, 'findCollection'),
			findLoadedDocument: bind(queryService, 'findLoadedDocument'),
			findLoadedDocumentAnywhere: bind(queryService, 'findLoadedDocumentAnywhere'),
			isDocumentLoadedAnywhere: bind(queryService, 'isDocumentLoadedAnywhere'),
			getAncestorsForDocument: bind(queryService, 'getAncestorsForDocument'),
			getAncestorChain: bind(queryService, 'getAncestorChain'),
			isLoadingChildren: bind(queryService, 'isLoadingChildren'),
			hasNextChildren: bind(queryService, 'hasNextChildren'),
			isChildrenHydrated: bind(queryService, 'isChildrenHydrated'),
			hydratedBranchKeys: bind(queryService, 'hydratedBranchKeys'),
			isBranchLoaded: bind(queryService, 'isBranchLoaded'),
			getSharedChildren: bind(accessibleTreeActions, 'getSharedChildren'),
			sharedReadToken: bind(accessibleTreeActions, 'sharedReadToken'),
			isSharedChildrenLoading: bind(accessibleTreeActions, 'isSharedChildrenLoading'),
			hasNextSharedChildren: bind(accessibleTreeActions, 'hasNextSharedChildren'),
			isFavorite: bind(queryService, 'isFavorite'),
			isFavoriteExpanded: bind(queryService, 'isFavoriteExpanded'),
			favoriteBranchError: bind(queryService, 'favoriteBranchError'),
			favoriteNotify: bind(queryService, 'favoriteNotify'),
			isFavoriteNotifyPending: bind(queryService, 'isFavoriteNotifyPending'),
		};
	}

	// Nothing the store scheduled may outlive it: no pending re-read, no listener, no pull subscription.
	destroy(): void
	{
		this.#stopRowWatches.forEach((stop) => stop());
		this.#unsubscribeFromPullEvents();
		Event.unbind(document, 'visibilitychange', this.#onVisibilityChange);
		this.#refreshCoordinator.destroy();
	}
}

export function createSidebarStore(api, options = {})
{
	return new SidebarStore(api, options);
}
