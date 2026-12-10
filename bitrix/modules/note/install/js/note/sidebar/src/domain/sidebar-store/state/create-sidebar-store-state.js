import { reactive, ref } from 'ui.vue3';

import { FAVORITES_MODE_FAVORITES } from '../shared/constants';

export class SidebarStoreState
{
	constructor()
	{
		this.collections = ref([]);
		this.collectionsLoading = ref(false);
		this.collectionsCursor = ref(null);
		this.collectionsHasNextPage = ref(true);
		this.globalPermissions = reactive({
			canEditCollections: false,
			canEditGlobalPermissions: false,
			canImport: false,
			canImportWiki: false,
			canImportLanding: false,
			canImportOutline: false,
			hasUnfinishedOutlineImport: false,
			hasManageableCollection: false,
			canOfferMigrator: false,
			canInstallMarketApps: false,
			migratorUrl: '',
		});
		this.selectedCollectionId = ref(null);
		this.selectedDocId = ref(null);
		this.selectedSharedView = ref(false);
		this.selectedArchiveView = ref(false);
		this.selectedRecycleBinView = ref(false);
		this.expandedDocs = reactive({});
		this.docsByParent = reactive({});
		this.docsLoadingByParent = reactive({});
		this.docsHasNextPageByParent = reactive({});
		this.docsOffsetByParent = reactive({});
		this.docsCursorByParent = reactive({});
		this.docsHydratedByParent = reactive({});
		this.docsStaleByParent = reactive({});
		this.docsRequestByParent = {};

		// Accessible-tree ("Shared with me") section — a branch namespace parallel to docsByParent,
		// keyed via sharedKey/sharedRootKey. The expanded flag lives here (not in feature uiState)
		// because the pull handler must read it to honour the lazy-load / mark-stale contract.
		this.sharedSectionExpanded = ref(false);
		this.sharedLoading = ref(false);
		this.sharedHydrated = ref(false);
		this.sharedStale = ref(false);
		// Bumped by every invalidation. A read that started before the bump must not report the
		// section fresh: its response predates the change that marked it stale. Plain counter —
		// nothing renders it.
		this.sharedStaleToken = 0;
		this.sharedHasNextPage = ref(false);
		this.sharedCursor = ref(null);
		// Top level of the section: a flat list, newest grant first, not grouped by base.
		this.sharedRootDocs = ref([]);
		this.sharedDocsByParent = reactive({});
		// Per-branch loading/cursor bookkeeping for the nested levels, mirroring docs*ByParent.
		// Root branches are excluded: they arrive with the section page and paginate globally.
		this.sharedDocsLoadingByParent = reactive({});
		this.sharedDocsHasNextPageByParent = reactive({});
		this.sharedDocsCursorByParent = reactive({});
		this.sharedDocsHydratedByParent = reactive({});
		this.sharedDocsRequestByParent = {};
		// Section the selection was made in: the same row can appear in several, only one is highlighted.
		this.selectedOrigin = ref('collections');
		this.sharedRequest = null;
		// New top-level rows of the section, server-side and capped like the favorites counters. Known
		// once the server has said anything about new rows: without that the section looks as before.
		this.sharedUnreadCount = ref(0);
		this.sharedUnreadCountCap = ref(0);
		this.sharedUnreadKnown = ref(false);
		// Rows of the section from the page data, to tell an empty collapsed section without reading it.
		this.sharedCount = ref(0);
		this.sharedCountCap = ref(0);
		this.sharedCountKnown = ref(false);

		// [P1] Favorites block. The list is server-owned and paginated by its own keyset cursor.
		this.favorites = ref([]);
		// Whether the block stands open. Here rather than inside the component drawing it, for the same
		// reason sharedSectionExpanded is here: the rail of the collapsed panel opens the block its entry
		// leads to, and the rail is drawn instead of that component, not around it.
		// Closed by default so it does not push the tree of bases down.
		this.favoritesSectionExpanded = ref(false);
		this.favoritesLoading = ref(false);
		this.favoritesHydrated = ref(false);
		this.favoritesStale = ref(false);
		// Bumped by every invalidation, same contract as sharedStaleToken: a read that started before
		// the bump must not report the list fresh.
		this.favoritesStaleToken = 0;
		this.favoritesHasNextPage = ref(false);
		this.favoritesCursor = ref(null);
		this.favoritesError = ref(null);
		// Which read failed. A failed next page is retried as a next page: re-reading the
		// first one would throw away the rows already on screen and put the user back at the top.
		this.favoritesErrorOnAppend = ref(false);
		// Stars ask this index, keyed `entityType:entityId`, because they also live on objects that are
		// on no loaded page of the block. Written per key only - never wiped as a whole, or a page would
		// report everything it omits as unstarred.
		this.favoriteIndex = reactive({});
		// Toggles in flight, same keys: a second press must not put the same change on the wire twice.
		this.favoritesPending = reactive({});
		this.favoritesRequest = null;

		// (NORMATIVE, STATE-01) The section draws one of two modes, and each mode owns its list. Which
		// one is on is deliberately not persisted: every load of the page starts on the favorites.
		this.favoritesMode = ref(FAVORITES_MODE_FAVORITES);
		// Mode switch counters, server-side and seeded from the mount payload. Each comes with its
		// cap to tell "N" from "N+"; cap zero means no count was taken.
		this.favoritesCount = ref(0);
		this.favoritesCountCap = ref(0);
		this.subscriptionsCount = ref(0);
		this.subscriptionsCountCap = ref(0);
		// Read in flight and whether one extra read is queued, per counter.
		this.favoritesCountRequest = null;
		this.favoritesCountQueued = false;
		this.subscriptionsCountRequest = null;
		this.subscriptionsCountQueued = false;
		// Whether the user follows anything at all, from the start context: with nothing starred it is
		// what keeps the section on screen, and without it the notifications mode is unreachable.
		this.hasSubscriptions = ref(false);
		// The second list. Kept apart from `favorites` rather than swapped into it: a mode switch must
		// neither throw away the loaded favorites nor show the rows of the other mode before its page
		// lands. Its cursor is `{ id }` - the list has no order of its own, so no position to key on.
		this.subscriptions = ref([]);
		this.subscriptionsCursor = ref(null);
		this.subscriptionsLoading = ref(false);
		this.subscriptionsLoaded = ref(false);
		this.subscriptionsError = ref(null);
		// Set by a subscription this list does not hold yet (EVENT-01): where a new row belongs in the
		// order is the server's answer, so the list is re-read from its first page rather than guessed
		// at here - on the next entry into the mode, or at once when the mode is already on screen and
		// there is no next entry to wait for. Cleared by that read.
		this.subscriptionsStale = ref(false);

		// [P2] Expansion space of the block, same keys. Deliberately separate from expandedDocs: the
		// same document may be open here and closed in the tree. Only the flags are separate -
		// the branches themselves are read from docsByParent / sharedDocsByParent, so a branch already
		// loaded for the tree is not loaded again and an edit in the tree shows up here at once.
		this.favoritesExpanded = reactive({});
		// [P4] Coverage states (DTO-02) of the documents inside opened branches of the block, keyed by
		// document id. Read with API-06 once per branch: the branch responses of the tree carry no
		// notifications and must not - the tree itself draws no bells.
		this.favoritesCoverage = reactive({});
		// Which branch each opened row reads, keyed the same way as favoritesExpanded:
		// `{ collectionId, parentId, expandVia }`. A subscription on a knowledge base (or on a subtree)
		// changes the coverage of every document under it, and re-reading that needs the branch
		// coordinates - the coverage map itself is keyed by document id and cannot give them back.
		// Not reactive: nothing renders it.
		this.favoritesBranchContext = {};
		// Notification writes in flight, keyed `entityType:entityId`: a second press must not race the
		// first, and the popover of the row disables its options while one is on the wire.
		this.favoritesNotifyPending = reactive({});
		// Branch of a block row that failed to load, same keys. Kept per row so the failure stays
		// inside the row it belongs to instead of taking the whole block down.
		this.favoritesBranchError = reactive({});
	}
}
