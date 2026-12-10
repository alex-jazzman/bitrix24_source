import { Type } from 'main.core';
import { BaseEvent, EventEmitter } from 'main.core.events';
import { isShippedSubscriptionMode, SHIPPED_SUBSCRIPTION_MODES } from 'note.ui.document-history';
import {
	FAVORITES_MODE_FAVORITES,
	FAVORITES_MODE_NOTIFICATIONS,
	PAGE_SIZE,
} from '../shared/constants';
import { favoriteExpandKey, favoriteKey } from '../shared/keys';
import { RefreshKey } from '../shared/refresh-coordinator';
import { NoteEvent } from '../../../services/note-events';
import type { FavoriteNotifyState, SidebarApi } from '../../../services/sidebar-api';

type FavoriteTarget = { entityType: string, entityId: number };
type FavoriteSnapshot = { row: Object | null };
// What the pressed star knows about its own object. Only the title is required: a row without one
// cannot be drawn, and the caller that has none keeps the old behaviour (a re-read of the list).
type FavoriteHint = {
	title?: mixed,
	emoji?: mixed,
	collectionId?: mixed,
	parentId?: mixed,
	hasChildren?: mixed,
	expandVia?: mixed,
	canEditCollection?: mixed,
	canManagePermissions?: mixed,
	isArchived?: mixed,
	collectionArchived?: mixed,
};
// A row of the block or a document nested in a branch of it: the second one carries the expansion
// path of the row it hangs under, so both take the same route through ALG-02.
type FavoriteExpandTarget = {
	entityType: string,
	entityId: number,
	collectionId: number,
	expandVia: string,
	// Key of the top-level row this place belongs to; empty for a top-level row itself (see
	// favoriteExpandKey).
	scope: string,
};
// A change of the rows of articles the lists hold, made on this side before the lists are read
// again: the rows of whole knowledge bases marked pending, or one article put in its new place.
type RowOperation = {
	generation: number,
	collectionIds?: Set<number>,
	documentId?: number,
	patch: Object,
};

const LIST_FAVORITES = 'favorites';
const LIST_SUBSCRIPTIONS = 'subscriptions';

const ENTITY_TYPES = ['document', 'collection'];
const POSITIVE_MODES = ['self', 'subtree', 'all'];
// Modes that reach further than the object they are written on: everything under it becomes covered,
// and every bell under it changes with them.
const COVERING_MODES = ['subtree', 'all'];
const MODE_MUTED = 'muted';

const EMPTY_NOTIFY = Object.freeze({
	mode: null,
	subscribed: false,
	muted: false,
	inherited: false,
	inheritedSource: null,
	notified: false,
});

// Where a write of the direct row leads, computed rather than re-read: the write is optimistic and
// the row has to be right on the frame of the press.
//
// MODES-01: `notified` is the predicate of the notification filter and says only what the transport
// delivers - a direct row in a mode the shipping holds for this scope. Coverage from above is not
// touched by a row of one's own, so `inherited` carries over as it was, and it no longer counts
// towards `notified`: nothing is delivered through inheritance. Read from the same map the server
// reads its own list from, so the server's answer to the very same press agrees with this.
export function nextNotifyState(
	scope: string,
	current: FavoriteNotifyState | null,
	mode: string | null,
): FavoriteNotifyState
{
	const base = current ?? EMPTY_NOTIFY;

	return {
		...base,
		mode: mode ?? null,
		subscribed: POSITIVE_MODES.includes(mode),
		muted: mode === MODE_MUTED,
		notified: isShippedSubscriptionMode(scope, mode),
	};
}

// [P1] Favorites block: the whole list lives on the server, so every gesture goes through here -
// the components own no state of their own. Reads come back through the store (state + queries).
export class SidebarFavoriteActions
{
	#api: SidebarApi;
	#state;
	#messages: Object;
	#notify: (content: string) => void;
	#isFavorite: (entityType: string, entityId: number) => boolean;
	#ensureChildrenLoaded: (collectionId: number, parentId: number | null) => Promise<void>;
	#ensureAccessibleChildrenLoaded: (collectionId: number, parentId: number) => Promise<void>;
	#isBranchLoaded: (collectionId: number, parentId: number | null) => boolean;
	#isAccessibleBranchLoaded: (collectionId: number, parentId: number) => boolean;
	#getBranchDocs: (collectionId: number, parentId: number | null, isShared: boolean) => Object[];
	#notifyStateOf: (entityType: string, entityId: number) => Object | null;
	#applyingExternalFavorite: boolean = false;
	#applyingExternalNotify: boolean = false;
	#refreshingInheritance: boolean = false;
	#inheritanceRefreshQueued: boolean = false;
	#announcingNotify: boolean = false;
	#announcingFavorite: boolean = false;
	// The page of the subscriptions list on the wire, if any: the mode switch and the scroll sentinel
	// both ask for one, and the second of them must join the first instead of reading the same page
	// again - which of the two pages it is decides whether joining answers the second caller at all.
	#subscriptionsRequest: Promise<void> | null = null;
	#subscriptionsRequestAppend: boolean = false;
	// Presses still waiting for their answer, by key. A page read dispatched before the press was
	// built from state older than it, so its response must not be allowed to undo the press. `row` is
	// the provisional row the press put in the block, if it could build one, and `hadRow` whether a
	// removal took a loaded row out (the page it leaves short is closed once the removal is answered).
	#unanswered: Map<string, {
		target: FavoriteTarget,
		value: boolean,
		row: Object | null,
		hadRow?: boolean,
	}> = new Map();
	// Presses whose answer has already arrived, and which a read still on its way may not undo. The
	// hold above is released the moment the answer lands, and a page read dispatched before that
	// answer was built from state older than it: landing afterwards it rebuilt the list from rows the
	// server had not changed yet, and the row the user had just put out came back with nothing left to
	// take it away again. An answered press therefore stays here, stamped with the count below, until
	// every read that set out before it has landed.
	#settled: Map<string, {
		target: FavoriteTarget,
		value: boolean,
		row: Object | null,
		generation: number,
	}> = new Map();
	// Answers counted, in order. A read carries the count it set out at, and on landing it is bound by
	// every answer stamped later - those are the ones it cannot know about.
	#generation: number = 0;
	// Reads on their way, by their own number, each with the count it set out at: what says whether an
	// answer is still worth holding on to.
	#readsInFlight: Map<number, number> = new Map();
	#readSeq: number = 0;
	// The sequence of favorites pages: every first page starts a new one. A next page belongs to the
	// sequence it set out in, and once the list is being replaced it has no say - neither its rows, nor
	// its cursor, its error or the loading state.
	#favoritesSequence: number = 0;
	// Generations of invalidation: every mark and every patch of the rows of a list is one. A read
	// carries the generation it set out at, and on landing it is bound by every change made later -
	// it was read from a server that had not seen them (see #replayRowOperations).
	#invalidation: number = 0;
	#rowOperations: { [list: string]: RowOperation[] } = { [LIST_FAVORITES]: [], [LIST_SUBSCRIPTIONS]: [] };
	// The generation the subscriptions list was marked stale at, and the one the first page on the
	// wire set out at: only a page read from that generation on answers the mark.
	#subscriptionsStaleGeneration: number = 0;
	#subscriptionsRequestGeneration: number = 0;
	// The refresh coordinator: what a push changed is marked here and re-read when it is seen.
	#markStale: (key: string) => void = () => {};
	#onSectionOpen: (key: string) => void = () => {};
	// What a read answers in the coordinator: a page read anywhere covers the marks it set out after, and
	// a page carrying the counters covers theirs.
	#isRefreshMarked: (key: string) => boolean = () => false;
	#refreshGenerationOf: (key: string) => number = () => 0;
	#settleRefresh: (key: string, generation: number) => void = () => {};
	// Whether the personal lists of an account exist for this reader at all. They do for anyone with
	// an account, and they do not for a reader who has none: there is no list to read, so the block
	// is not read rather than read and refused.
	#personalListsEnabled: boolean = true;
	// Without the mode switch nothing shows the counters, so they are not re-read.
	#isModeSwitchEnabled: () => boolean = () => true;

	constructor({
		api,
		state,
		messages,
		notify,
		isFavorite,
		ensureChildrenLoaded,
		ensureAccessibleChildrenLoaded,
		isBranchLoaded,
		isAccessibleBranchLoaded,
		getBranchDocs,
		notifyStateOf,
		personalListsEnabled = true,
		isModeSwitchEnabled = () => true,
		markStale = () => {},
		onSectionOpen = () => {},
		isMarked = () => false,
		generationOf = () => 0,
		settle = () => {},
	}: {
		api: SidebarApi,
		state: Object,
		messages: Object,
		notify: (content: string) => void,
		isFavorite: (entityType: string, entityId: number) => boolean,
		ensureChildrenLoaded: (collectionId: number, parentId: number | null) => Promise<void>,
		ensureAccessibleChildrenLoaded: (collectionId: number, parentId: number) => Promise<void>,
		isBranchLoaded: (collectionId: number, parentId: number | null) => boolean,
		isAccessibleBranchLoaded: (collectionId: number, parentId: number) => boolean,
		getBranchDocs: (collectionId: number, parentId: number | null, isShared: boolean) => Object[],
		notifyStateOf: (entityType: string, entityId: number) => Object | null,
		personalListsEnabled?: boolean,
		isModeSwitchEnabled?: () => boolean,
		markStale?: (key: string) => void,
		onSectionOpen?: (key: string) => void,
		isMarked?: (key: string) => boolean,
		generationOf?: (key: string) => number,
		settle?: (key: string, generation: number) => void,
	})
	{
		this.#api = api;
		this.#state = state;
		this.#messages = messages || {};
		this.#notify = notify;
		this.#isFavorite = isFavorite;
		this.#ensureChildrenLoaded = ensureChildrenLoaded;
		this.#ensureAccessibleChildrenLoaded = ensureAccessibleChildrenLoaded;
		this.#isBranchLoaded = isBranchLoaded;
		this.#isAccessibleBranchLoaded = isAccessibleBranchLoaded;
		this.#getBranchDocs = getBranchDocs;
		this.#notifyStateOf = notifyStateOf;
		this.#personalListsEnabled = personalListsEnabled !== false;
		this.#isModeSwitchEnabled = isModeSwitchEnabled;
		this.#markStale = markStale;
		this.#onSectionOpen = onSectionOpen;
		this.#isRefreshMarked = isMarked;
		this.#refreshGenerationOf = generationOf;
		this.#settleRefresh = settle;
	}

	// A row of the block carries its own copy of the title and the emoji (the list is its own read, not a
	// view over the tree), so a change has to reach it as well - including for an object no loaded branch
	// holds. Called from the local patchers of documents and collections: one gesture, one place to change.
	// Only the fields present are applied: an empty title is never one, a null emoji removes the emoji.
	patchFavorite(entityType: string, entityId: number, fields: { title?: mixed, emoji?: mixed } = {}): boolean
	{
		const target = this.#normalizeTarget({ entityType, entityId });
		if (target === null || !Type.isPlainObject(fields))
		{
			return false;
		}

		const row = this.#findRow(target);
		const patched = row !== null && this.#applyCopyPatch(row, fields, (patch) => this.#patchRow(target, patch));
		// The tracked list holds rows of its own, loaded apart from the favorites.
		const subscription = this.#findSubscriptionRow(target);
		const patchedSubscription = subscription !== null && this.#applyCopyPatch(
			subscription,
			fields,
			(patch) => this.#patchSubscriptionRow(target, patch),
		);

		return patched || patchedSubscription;
	}

	#applyCopyPatch(row: Object, fields: Object, apply: (patch: Object) => void): boolean
	{
		const patch = {};
		if (Type.isStringFilled(fields.title) && row.title !== fields.title)
		{
			patch.title = fields.title;
		}

		if ('emoji' in fields)
		{
			const emoji = Type.isStringFilled(fields.emoji) ? fields.emoji : null;
			if ((row.emoji ?? null) !== emoji)
			{
				patch.emoji = emoji;
			}
		}

		if (Object.keys(patch).length === 0)
		{
			return false;
		}

		apply(patch);

		return true;
	}

	// First page taken from the payload the page was rendered with, instead of a request of
	// its own - the block is painted together with the knowledge bases, which arrive the same way.
	// Answers whether it had anything to take: without a payload the caller reads the page itself.
	hydrateFavorites(payload: mixed): boolean
	{
		if (payload === null || payload === undefined)
		{
			return false;
		}

		const page = this.#api.normalizeFavoritePage(payload);

		this.#state.favorites.value = this.#sort(page.items);
		this.#state.favoritesCursor.value = page.nextCursor;
		this.#state.favoritesHasNextPage.value = page.hasNextPage;
		this.#state.favoritesHydrated.value = true;
		this.#state.favoritesStale.value = false;
		this.#state.favoritesError.value = null;
		this.#state.favoritesErrorOnAppend.value = false;

		// Same index the loaded pages feed: the stars of objects on this page must not wait for the row
		// they belong to to be looked up.
		for (const row of page.items)
		{
			this.#state.favoriteIndex[favoriteKey(row.entityType, row.entityId)] = true;
		}

		return true;
	}

	// First read and every following page: which of the two it is follows from the state,
	// so the caller (a scroll sentinel, the block on mount) never has to decide.
	async loadFavoritesPage(): Promise<void>
	{
		if (this.#state.favoritesStale.value || !this.#state.favoritesHydrated.value)
		{
			await this.#load(false);

			return;
		}

		if (this.#state.favoritesHasNextPage.value)
		{
			await this.#load(true);
		}
	}

	// Second attempt at whatever failed: the next page keeps the rows already loaded, the
	// first page is re-read from scratch.
	async retryFavorites(): Promise<void>
	{
		if (this.#state.favoritesErrorOnAppend.value)
		{
			await this.#load(true);

			return;
		}

		await this.reloadFavorites();
	}

	async reloadFavorites(): Promise<void>
	{
		this.#state.favoritesStale.value = true;
		this.#state.favoritesStaleToken++;

		await this.#load(false);
	}

	// Which rows the block holds is the server's answer, and it is decided by things the block never
	// sees: access taken away or handed out, and the life of the object itself. A row whose object the
	// user has just lost stays on screen with nothing behind it, one they have just been given never
	// appears, a document moved to the bin is hidden from the list while its row keeps standing here,
	// and a physically deleted object takes its row with it. None of that is derivable on this side -
	// the list is re-read.
	//
	// The membership row itself is deliberately left alone by the server when access changes (a
	// favorite outlives the access), so a returned grant brings the row back where it stood.
	//
	// The same holds for the notifications list. Which of the two a push touches is the answer of the
	// rules table; here they are marked like the other readers of the same pushes: a cascade names every
	// document it touched and arrives as a burst, and one read after it answers the whole burst.
	invalidateLists({ favorites, subscriptions, counts }: {
		favorites: boolean,
		subscriptions: boolean,
		counts: boolean,
	}): void
	{
		if (!this.#personalListsEnabled)
		{
			return;
		}

		// The lists go first, so the counters can see that a page is coming to carry them.
		this.#scheduleReread([
			...(favorites ? [LIST_FAVORITES] : []),
			...(subscriptions ? [LIST_SUBSCRIPTIONS] : []),
		]);

		if (counts)
		{
			this.#markStale(RefreshKey.FAVORITES_COUNT);
			this.#markStale(RefreshKey.SUBSCRIPTIONS_COUNT);
		}
	}

	// Every list a burst touched is marked for the refresh coordinator, which reads it once after the burst.
	// A list nothing has been read into yet has nothing on screen to correct - its first read carries the
	// change on its own.
	#scheduleReread(lists: string[]): void
	{
		const due = lists.filter((list) => this.#isListRead(list) || this.#isListReading(list));
		if (due.includes(LIST_FAVORITES))
		{
			this.#markStale(RefreshKey.FAVORITES);
		}

		if (due.includes(LIST_SUBSCRIPTIONS))
		{
			this.#markStale(RefreshKey.SUBSCRIPTIONS);
		}
	}

	#isListRead(list: string): boolean
	{
		return list === LIST_SUBSCRIPTIONS
			? this.#state.subscriptionsLoaded.value
			: this.#state.favoritesHydrated.value
		;
	}

	// A page on its way was read from a server that may not know a change made now - even into a list
	// that holds nothing yet, or none of the rows the change touches.
	#isListReading(list: string): boolean
	{
		return list === LIST_SUBSCRIPTIONS
			? this.#subscriptionsRequest !== null
			: this.#readsInFlight.size > 0
		;
	}

	// A move out of a knowledge base, an archive or a deletion changes what may be done to every
	// article of the base it touched, and only the server knows how. The rows of articles of these
	// bases in both lists lose their manage items until the lists are read again; a list with no such
	// row is neither marked nor read.
	suspendRowRights(collectionIds: mixed): void
	{
		const ids = new Set(
			(Array.isArray(collectionIds) ? collectionIds : [])
				.map((id) => Number(id))
				.filter((id) => Number.isInteger(id) && id > 0),
		);
		if (ids.size === 0)
		{
			return;
		}

		this.#recordRowOperation({ collectionIds: ids, patch: { rightsPending: true } }, true);
	}

	// The rows of a moved article follow it to its new place in both lists. The right in the new base
	// is known after a move of our own (true), known to be absent (false) or unknown (null): an unknown
	// one keeps the manage items away until the lists are read again.
	patchFavoritePlacement(
		documentId: mixed,
		{ collectionId, parentId = null, canEditCollection = null }: {
			collectionId: number,
			parentId?: number | null,
			canEditCollection?: boolean | null,
		} = {},
	): void
	{
		const id = Number(documentId);
		const targetCollectionId = Number(collectionId);
		if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(targetCollectionId) || targetCollectionId <= 0)
		{
			return;
		}

		const targetParentId = Number(parentId);
		const patch: Object = {
			collectionId: targetCollectionId,
			parentId: Number.isInteger(targetParentId) && targetParentId > 0 ? targetParentId : null,
			collectionArchived: false,
		};
		if (canEditCollection === true)
		{
			// A manager of the base reads the article through the tree of the base, not through a grant.
			Object.assign(patch, { canEditCollection: true, expandVia: 'tree', rightsPending: false });
		}
		else if (canEditCollection === false)
		{
			Object.assign(patch, { canEditCollection: false, rightsPending: false });
		}
		else
		{
			patch.rightsPending = true;
		}

		this.#recordRowOperation({ documentId: id, patch }, patch.rightsPending === true);
	}

	// A change of the rows starts a new generation for every list holding a row it touches: it is
	// applied now, kept against the reads already on their way, and - when it leaves something unknown -
	// answered by a read of those lists.
	#recordRowOperation(change: Object, needsReread: boolean): void
	{
		const lists = [LIST_FAVORITES, LIST_SUBSCRIPTIONS].filter((list) => (
			this.#isListReading(list)
			|| this.#rowsOf(list).value.some((row) => this.#concernsRow(row, change))
		));
		if (lists.length === 0)
		{
			return;
		}

		this.#invalidation += 1;
		const operation: RowOperation = { ...change, generation: this.#invalidation };
		for (const list of lists)
		{
			this.#rowOperations[list].push(operation);
			const rows = this.#rowsOf(list);
			rows.value = rows.value.map((row) => this.#applyRowOperation(row, operation));
		}

		if (!needsReread)
		{
			return;
		}

		// Stale at once rather than when the timer fires: a read already on its way lands before it, and
		// it must not take the mark for its own answer.
		if (lists.includes(LIST_FAVORITES))
		{
			this.#state.favoritesStale.value = true;
			this.#state.favoritesStaleToken++;
		}

		if (lists.includes(LIST_SUBSCRIPTIONS))
		{
			this.#state.subscriptionsStale.value = true;
			this.#subscriptionsStaleGeneration = this.#invalidation;
		}

		this.#scheduleReread(lists);
	}

	#rowsOf(list: string): { value: Object[] }
	{
		return list === LIST_SUBSCRIPTIONS ? this.#state.subscriptions : this.#state.favorites;
	}

	// Only rows of articles: a knowledge base row answers for itself.
	#concernsRow(row: Object, operation: Object): boolean
	{
		if (row?.entityType !== 'document')
		{
			return false;
		}

		return operation.collectionIds instanceof Set
			? operation.collectionIds.has(Number(row.collectionId))
			: Number(row.entityId) === operation.documentId
		;
	}

	#applyRowOperation(row: Object, operation: Object): Object
	{
		return this.#concernsRow(row, operation) ? { ...row, ...operation.patch } : row;
	}

	// A landing page was read before every change made after it set out, so those are applied over it.
	// A first page read from a server that knew a change answers it, and the change is forgotten; a
	// failed read leaves the rows as they are, marks included.
	#replayRowOperations(list: string, readGeneration: number, isFirstPage: boolean): void
	{
		const later = this.#rowOperations[list].filter((operation) => operation.generation > readGeneration);
		if (later.length > 0)
		{
			const rows = this.#rowsOf(list);
			rows.value = rows.value.map((row) => later.reduce(
				(current, operation) => this.#applyRowOperation(current, operation),
				row,
			));
		}

		if (isFirstPage)
		{
			this.#rowOperations[list] = later;
		}
	}

	setFavoritesSectionExpanded(expanded: boolean): void
	{
		this.#setSectionExpanded(expanded === true);
	}

	toggleFavoritesSection(): void
	{
		this.#setSectionExpanded(!this.#state.favoritesSectionExpanded.value);
	}

	// The list and the counters of the mode switch are drawn only in an open block, so what a push
	// marked while it was closed is read when it opens.
	#setSectionExpanded(expanded: boolean): void
	{
		const opened = expanded && !this.#state.favoritesSectionExpanded.value;
		this.#state.favoritesSectionExpanded.value = expanded;
		if (opened)
		{
			// Only the list of the mode on screen is read; the counters wait for it if it carries them.
			this.#onSectionOpen(RefreshKey.FAVORITES);
			this.#onSectionOpen(RefreshKey.SUBSCRIPTIONS);
			this.#onCountsVisible();
		}
	}

	// The two modes hold two lists, so a switch replaces nothing and waits for nothing: the rows of
	// the mode being left stay where they are, and the mode being entered draws whatever it has already
	// read. Only a mode that has never been read costs a request, and only its first one.
	hydrateHasSubscriptions(hasSubscriptions: mixed): void
	{
		this.#state.hasSubscriptions.value = hasSubscriptions === true;
	}

	// Seeded from the mount payload so the counters show without a request.
	setFavoritesCount(count: mixed, cap: mixed = 0): void
	{
		this.#state.favoritesCount.value = Math.max(0, Number(count) || 0);
		this.#state.favoritesCountCap.value = Math.max(0, Number(cap) || 0);
	}

	setSubscriptionsCount(count: mixed, cap: mixed = 0): void
	{
		this.#state.subscriptionsCount.value = Math.max(0, Number(count) || 0);
		this.#state.subscriptionsCountCap.value = Math.max(0, Number(cap) || 0);
	}

	// Counts are server-side, so every change applied in place must re-read them.
	async refreshFavoritesCount(): Promise<void>
	{
		await this.#refreshCount({
			read: () => this.#api.countFavorites(),
			apply: (count: number, cap: number) => this.setFavoritesCount(count, cap),
			pending: 'favoritesCountRequest',
			queued: 'favoritesCountQueued',
			again: () => this.refreshFavoritesCount(),
		});
	}

	async refreshSubscriptionsCount(): Promise<void>
	{
		await this.#refreshCount({
			read: () => this.#api.countSubscriptions(),
			apply: (count: number, cap: number) => {
				this.setSubscriptionsCount(count, cap);
				// Keep the flag in sync: the block relies on it while nothing is starred.
				this.#state.hasSubscriptions.value = this.#state.subscriptionsCount.value > 0;
			},
			pending: 'subscriptionsCountRequest',
			queued: 'subscriptionsCountQueued',
			again: () => this.refreshSubscriptionsCount(),
		});
	}

	// A call during a running read queues exactly one extra read: the running one may predate the change.
	async #refreshCount({ read, apply, pending, queued, again }: {
		read: () => Promise<{ count: number, cap: number }>,
		apply: (count: number, cap: number) => void,
		pending: string,
		queued: string,
		again: () => Promise<void>,
	}): Promise<void>
	{
		if (!this.#isModeSwitchEnabled())
		{
			return;
		}

		if (this.#state[pending])
		{
			this.#state[queued] = true;
			await this.#state[pending];

			return;
		}

		const request = (async () => {
			try
			{
				const { count, cap } = await read();
				apply(count, cap);
			}
			catch
			{
				// Keep the previous value: zero would read as "nothing here".
			}
			finally
			{
				this.#state[pending] = null;
			}

			if (this.#state[queued])
			{
				this.#state[queued] = false;
				await again();
			}
		})();

		this.#state[pending] = request;
		await request;
	}

	async setFavoritesMode(mode: mixed): Promise<void>
	{
		const next = mode === FAVORITES_MODE_NOTIFICATIONS
			? FAVORITES_MODE_NOTIFICATIONS
			: FAVORITES_MODE_FAVORITES
		;
		if (this.#state.favoritesMode.value === next)
		{
			return;
		}

		this.#state.favoritesMode.value = next;
		if (next === FAVORITES_MODE_NOTIFICATIONS)
		{
			// A list never read costs its first page, and so does one a subscription written elsewhere has
			// marked stale (EVENT-01): both are answered by the same first page, never by an append. A list
			// a push marked while the other mode was on screen is read by the coordinator, once.
			if (!this.#state.subscriptionsLoaded.value || this.#state.subscriptionsStale.value)
			{
				await this.#loadSubscriptions(false);
			}
			else
			{
				this.#onSectionOpen(RefreshKey.SUBSCRIPTIONS);
			}

			this.#onCountsVisible();

			return;
		}

		if (this.#state.favoritesHydrated.value)
		{
			this.#onSectionOpen(RefreshKey.FAVORITES);
		}
		else
		{
			await this.loadFavoritesPage();
		}

		this.#onCountsVisible();
	}

	// The coordinator reads the notifications list through here: always its first page, and never by
	// joining a read that set out before the mark it answers.
	async reloadSubscriptions(): Promise<void>
	{
		while (this.#subscriptionsRequest !== null)
		{
			// eslint-disable-next-line no-await-in-loop
			await this.#subscriptionsRequest;
		}

		await this.#loadSubscriptions(false);
	}

	// The counters are read on their own only when no page of the list on screen is coming to carry them;
	// the coordinator tells which. Asked again whenever that may have changed.
	#onCountsVisible(): void
	{
		this.#onSectionOpen(RefreshKey.FAVORITES_COUNT);
		this.#onSectionOpen(RefreshKey.SUBSCRIPTIONS_COUNT);
	}

	// Whether a first page about to be read should carry both counters: they are marked, and the switch
	// that draws them is there.
	#countGenerations(): { favorites: number, subscriptions: number } | null
	{
		const marked = this.#isRefreshMarked(RefreshKey.FAVORITES_COUNT)
			|| this.#isRefreshMarked(RefreshKey.SUBSCRIPTIONS_COUNT)
		;
		if (!marked || !this.#isModeSwitchEnabled())
		{
			return null;
		}

		return {
			favorites: this.#refreshGenerationOf(RefreshKey.FAVORITES_COUNT),
			subscriptions: this.#refreshGenerationOf(RefreshKey.SUBSCRIPTIONS_COUNT),
		};
	}

	// What a first page answered: the marks of its list made before it set out, and the counters if it
	// carried them. A server that did not carry them leaves the counters to reads of their own.
	#settleFirstPage(
		listKey: string,
		listGeneration: number,
		counted: { favorites: number, subscriptions: number } | null,
		counts: mixed,
	): void
	{
		this.#settleRefresh(listKey, listGeneration);
		if (counted !== null && counts)
		{
			this.setFavoritesCount(counts.favorites.count, counts.favorites.cap);
			this.setSubscriptionsCount(counts.subscriptions.count, counts.subscriptions.cap);
			this.#state.hasSubscriptions.value = this.#state.subscriptionsCount.value > 0;
			this.#settleRefresh(RefreshKey.FAVORITES_COUNT, counted.favorites);
			this.#settleRefresh(RefreshKey.SUBSCRIPTIONS_COUNT, counted.subscriptions);
		}

		this.#onCountsVisible();
	}

	// First read and every following page of the subscriptions list, the same way loadFavoritesPage
	// answers for the favorites: which of the two it is follows from the state. It is the retry as well -
	// a failed first page left the list unread, a failed next page left the cursor where it was.
	async loadSubscriptionsPage(): Promise<void>
	{
		// A stale list is answered by its first page, never by an append: the retry after a failed re-read
		// and the scroll sentinel included.
		if (!this.#state.subscriptionsLoaded.value || this.#state.subscriptionsStale.value)
		{
			await this.#loadSubscriptions(false);

			return;
		}

		// The end of the list is the absent cursor, never a short page: the server drops rows whose
		// document went out of sight between two reads.
		if (this.#state.subscriptionsCursor.value !== null)
		{
			await this.#loadSubscriptions(true);
		}
	}

	// The single path in and out of the list, shared by all three stars. `hint` is what the
	// caller knows about the object it starred, so the row can be drawn within the frame of the press
	// instead of after a re-read (see #provisionalRow).
	async toggleFavorite(target: mixed, hint: FavoriteHint | null = null): Promise<boolean>
	{
		const normalized = this.#normalizeTarget(target);
		if (normalized === null)
		{
			return false;
		}

		const key = favoriteKey(normalized.entityType, normalized.entityId);
		if (this.#state.favoritesPending[key] === true)
		{
			// A press while the previous one is unanswered is dropped rather than queued: the server
			// state is not known yet, so the only thing a second request could do is race the first.
			return this.#isFavorite(normalized.entityType, normalized.entityId);
		}

		const wasFavorite = this.#isFavorite(normalized.entityType, normalized.entityId);
		this.#state.favoritesPending[key] = true;
		this.#unanswered.set(key, { target: normalized, value: !wasFavorite, row: null });
		try
		{
			return wasFavorite
				? await this.#removeFavorite(normalized)
				: await this.#addFavorite(normalized, hint)
			;
		}
		finally
		{
			delete this.#state.favoritesPending[key];
			this.#unanswered.delete(key);
			// The press is answered - by the write, or by the refusal that rolled it back - so what the
			// block holds now is what a read older than the answer may not undo. Read off the state
			// rather than from the intent: a rolled-back press settles at the value it went back to.
			const value = this.#isFavorite(normalized.entityType, normalized.entityId);
			this.#settle(normalized, value, value ? this.#findRow(normalized) : null);
		}
	}

	// (NORMATIVE) Expansion of a block row. The flag goes into the block's own space, the
	// branch comes from the namespace the server named in expandVia: the regular branch action would
	// turn a user down for a document they see only through a personal grant.
	async toggleFavoriteExpanded(item: mixed): Promise<void>
	{
		const target = this.#normalizeExpandTarget(item);
		if (target === null)
		{
			return;
		}

		const key = this.#expandKeyOf(target);
		const next = this.#state.favoritesExpanded[key] !== true;
		this.#state.favoritesExpanded[key] = next;
		if (!next)
		{
			// The branch data are shared with the tree and stay where they are: collapsing here must
			// not collapse the same nodes in the tree, and re-expanding must not cost a request.
			// The coverage map is ours alone though, and re-expanding always re-reads it, so it is
			// dropped here instead of growing with every branch opened during the session.
			this.#forgetBranchCoverage(target);

			return;
		}

		await this.#loadFavoriteBranch(target, key);
	}

	// Opening on the way of a move inside a branch of the block (a hover, a keystroke into a row): a row
	// already open stays open - a toggle would close it under the pointer. The tree is not touched.
	async expandFavoriteNested(item: mixed): Promise<void>
	{
		const target = this.#normalizeExpandTarget(item);
		if (target === null)
		{
			return;
		}

		const key = this.#expandKeyOf(target);
		if (this.#state.favoritesExpanded[key] === true)
		{
			return;
		}

		this.#state.favoritesExpanded[key] = true;
		await this.#loadFavoriteBranch(target, key);
	}

	// Second attempt at a branch, offered inside the row that failed.
	async retryFavoriteBranch(item: mixed): Promise<void>
	{
		const target = this.#normalizeExpandTarget(item);
		if (target === null)
		{
			return;
		}

		await this.#loadFavoriteBranch(target, this.#expandKeyOf(target));
	}

	async #loadFavoriteBranch(target: FavoriteExpandTarget, key: string): Promise<void>
	{
		delete this.#state.favoritesBranchError[key];

		const branch = this.#branchOf(target);
		// Remembered before the read: a re-read of the coverage of an opened branch (see
		// #refreshInheritance) needs these coordinates, and the row alone does not carry them.
		this.#state.favoritesBranchContext[key] = branch;

		// A knowledge base opens its root branch, a document its own.
		if (target.entityType === 'collection')
		{
			await this.#ensureChildrenLoaded(branch.collectionId, null);
			this.#reportBranchResult(key, this.#isBranchLoaded(branch.collectionId, null));
			await this.refreshFavoriteCoverage(branch);

			return;
		}

		if (target.expandVia === 'tree')
		{
			await this.#ensureChildrenLoaded(target.collectionId, target.entityId);
			this.#reportBranchResult(key, this.#isBranchLoaded(target.collectionId, target.entityId));
		}
		else
		{
			await this.#ensureAccessibleChildrenLoaded(target.collectionId, target.entityId);
			this.#reportBranchResult(key, this.#isAccessibleBranchLoaded(target.collectionId, target.entityId));
		}

		await this.refreshFavoriteCoverage(branch);
	}

	// The branches of the block are not its own copies - they are read from the two document
	// namespaces of the panel. When one of those namespaces drops a branch (the accessible-tree section
	// re-reading its first page, an access cascade), every row of the block standing open on it reads it
	// again. Without this the row kept its chevron open over nothing until the same branch happened to
	// be opened somewhere else.
	reloadOpenBranches(branches: Object[]): void
	{
		if (!Array.isArray(branches) || branches.length === 0)
		{
			return;
		}

		const dropped = new Set(branches.map((branch) => this.#branchId(branch)));
		for (const [key, branch] of Object.entries(this.#state.favoritesBranchContext))
		{
			if (branch?.expandVia === 'tree' || !dropped.has(this.#branchId(branch)))
			{
				continue;
			}

			void this.#reloadBranch(key, branch);
		}
	}

	#branchId(branch: Object): string
	{
		const parentId = branch?.parentId ?? null;

		return `${Number(branch?.collectionId)}:${parentId === null ? 'root' : Number(parentId)}`;
	}

	async #reloadBranch(key: string, branch: Object): Promise<void>
	{
		await this.#ensureAccessibleChildrenLoaded(branch.collectionId, branch.parentId);
		this.#reportBranchResult(key, this.#isAccessibleBranchLoaded(branch.collectionId, branch.parentId));
		await this.refreshFavoriteCoverage(branch);
	}

	// Branch a row opens, in the coordinates refreshFavoriteCoverage speaks: a knowledge base opens the
	// roots of its own tree, a document the children of itself.
	#branchOf(target: FavoriteExpandTarget): Object
	{
		return target.entityType === 'collection'
			? { collectionId: target.entityId, parentId: null, expandVia: 'tree' }
			: { collectionId: target.collectionId, parentId: target.entityId, expandVia: target.expandVia };
	}

	#expandKeyOf(target: FavoriteExpandTarget): string
	{
		return favoriteExpandKey(target.entityType, target.entityId, target.scope);
	}

	// Mirror of refreshFavoriteCoverage: the states of the branch that has just been collapsed.
	#forgetBranchCoverage(target: FavoriteExpandTarget): void
	{
		const branch = this.#branchOf(target);
		delete this.#state.favoritesBranchContext[this.#expandKeyOf(target)];

		for (const doc of this.#branchDocsOf(branch))
		{
			delete this.#state.favoritesCoverage[String(Number(doc?.id))];
		}
	}

	// A subscription on a knowledge base covers every document in it, and a subtree subscription
	// everything below itself - so a write of that kind changes the state of rows it never touched. Their
	// coverage is the server's answer, not something derivable here: the list is re-read and every opened
	// branch re-reads its states. Without this the bells of the descendants keep the coverage that has
	// just been switched off, and a press on one of them acts on a state that no longer exists.
	async #refreshInheritance(): Promise<void>
	{
		if (this.#refreshingInheritance)
		{
			// A second change while the re-read is in flight would read the state of the first one. One
			// more pass after the current one covers it, however many changes arrived meanwhile.
			this.#inheritanceRefreshQueued = true;

			return;
		}

		this.#refreshingInheritance = true;
		try
		{
			do
			{
				this.#inheritanceRefreshQueued = false;
				// The rows of the notifications list carry the same bells: read now if that mode is on
				// screen, on entering it otherwise.
				if (this.#state.subscriptionsLoaded.value)
				{
					this.#markStale(RefreshKey.SUBSCRIPTIONS);
					this.#onSectionOpen(RefreshKey.SUBSCRIPTIONS);
				}
				// eslint-disable-next-line no-await-in-loop
				await this.reloadFavorites();
				// Every opened branch at once, not a request per branch: one press on a knowledge base with
				// a dozen rows expanded would otherwise open a dozen parallel connections, and the whole
				// set again if another change arrived while they were in flight.
				// eslint-disable-next-line no-await-in-loop
				await this.#refreshCoverageOf(Object.values(this.#state.favoritesBranchContext));
			}
			while (this.#inheritanceRefreshQueued);
		}
		finally
		{
			this.#refreshingInheritance = false;
		}
	}

	// Does the change of this object's own row reach other rows: a knowledge base always does, a document
	// only through a covering mode - on the way in or on the way out.
	#coversOtherRows(target: FavoriteTarget, previousMode: mixed, nextMode: mixed): boolean
	{
		if (target.entityType === 'collection')
		{
			return true;
		}

		return COVERING_MODES.includes(previousMode) || COVERING_MODES.includes(nextMode);
	}

	// Coverage of the documents of one branch: one request per branch, never one per row.
	// Called on expansion and on every following page of the branch - a page that arrives without
	// states would draw rows with no bell where a bell belongs.
	async refreshFavoriteCoverage(params: mixed): Promise<void>
	{
		await this.#refreshCoverageOf([params]);
	}

	// The same read for any number of branches. Branches of one knowledge base share a request - the
	// endpoint answers per knowledge base, not per branch - and a document reachable from two of them
	// is asked about once.
	async #refreshCoverageOf(branches: mixed[]): Promise<void>
	{
		const idsByCollection: Map<number, Set<number>> = new Map();
		for (const branch of branches)
		{
			const collectionId = Number(branch?.collectionId);
			if (!Number.isInteger(collectionId) || collectionId <= 0)
			{
				continue;
			}

			let ids = idsByCollection.get(collectionId);
			if (ids === undefined)
			{
				ids = new Set();
				idsByCollection.set(collectionId, ids);
			}

			for (const doc of this.#branchDocsOf(branch))
			{
				const id = Number(doc?.id);
				if (Number.isInteger(id) && id > 0)
				{
					ids.add(id);
				}
			}
		}

		await Promise.all(
			[...idsByCollection.entries()]
				.filter(([, ids]) => ids.size > 0)
				.map(([collectionId, ids]) => this.#loadCoverage(collectionId, [...ids])),
		);
	}

	async #loadCoverage(collectionId: number, ids: number[]): Promise<void>
	{
		let states = null;
		try
		{
			states = await this.#api.getSubscriptionStates(collectionId, ids);
		}
		catch
		{
			// A bell that cannot be drawn is not a failure of the branch: the rows are there and
			// readable, so the row keeps quiet instead of reporting an error it cannot act on.
			return;
		}

		for (const [id, state] of Object.entries(states))
		{
			this.#state.favoritesCoverage[id] = state;
		}
	}

	// Documents of one branch, in the namespace the row expands through.
	#branchDocsOf(branch: mixed): Object[]
	{
		const collectionId = Number(branch?.collectionId);
		if (!Number.isInteger(collectionId) || collectionId <= 0)
		{
			return [];
		}

		const rawParentId = branch?.parentId ?? null;
		const docs = this.#getBranchDocs(
			collectionId,
			rawParentId === null ? null : Number(rawParentId),
			branch?.expandVia === 'accessibleTree',
		);

		return Array.isArray(docs) ? docs : [];
	}

	// One press of a bell that has no depth to choose: a covered object is muted, a muted one
	// resumes, a subscribed one goes silent, and an object in the list with nothing arriving subscribes.
	// The same rule the bell of the editor follows.
	//
	// MODES-01: every branch that leans on a mode outside the shipping stands behind the map, so in the
	// shipping the press comes down to a pair - a shipped subscription goes off, anything else goes on.
	// The branches themselves stay in working order: returning a mode to the map is all it takes.
	// True once the server has taken the change.
	async toggleFavoriteNotify(target: mixed): Promise<boolean>
	{
		const normalized = this.#normalizeTarget(target);
		if (normalized === null)
		{
			return false;
		}

		const current = this.#notifyStateOf(normalized.entityType, normalized.entityId);
		const canMute = isShippedSubscriptionMode(normalized.entityType, MODE_MUTED);
		// A mute counts only while there is coverage to suppress. The negative row survives the covering
		// subscription being switched off, and treating that leftover as "muted" would spend the press on
		// deleting a row nothing depends on - the bell would look unresponsive.
		const isMuted = canMute && current?.muted === true && current?.inherited === true;
		// Q-1: only a row in a shipped mode is a subscription to switch off. A legacy row of another mode
		// is shown as off (see FavoriteRow.isNotified), so the press has to write rather than delete -
		// set() upserts, and the row repairs itself into the shipped mode.
		const isSubscribed = current?.subscribed === true
			&& isShippedSubscriptionMode(normalized.entityType, current?.mode)
		;
		if (isMuted || isSubscribed)
		{
			return this.clearFavoriteNotify(normalized);
		}

		if (canMute && current?.inherited === true)
		{
			// Outside the list only muting is on offer, and muting is what a covered object
			// gets here too: the depth of the covering subscription is not this row's to change.
			return this.setFavoriteNotify(normalized, MODE_MUTED);
		}

		const mode = this.#shippedModeOf(normalized.entityType);
		if (mode === null)
		{
			// Nothing to write: a knowledge base is subscribed with `all` alone, and `all` is not shipped.
			// Its row carries no bell either, so this is unreachable from the interface - it only keeps the
			// action honest for a caller that has one.
			return false;
		}

		return this.setFavoriteNotify(normalized, mode);
	}

	// Explicit depth, chosen in the popover of a row with nested documents.
	async setFavoriteNotify(target: mixed, mode: string): Promise<boolean>
	{
		return this.#writeNotify(target, mode);
	}

	// "Off" for a direct subscription and "resume" for a muted object are the same call.
	async clearFavoriteNotify(target: mixed): Promise<boolean>
	{
		return this.#writeNotify(target, null);
	}

	// subscriptionSet. Idempotent: the initiator is not excluded from the broadcast, so
	// this lands on top of the change it describes. Objects the sidebar knows nothing about are
	// skipped - inventing a state for them would light a bell on a row nobody asked about.
	applySubscriptionSet(params: Object): void
	{
		const mode = this.#normalizeMode(params?.mode);
		const target = this.#normalizeTarget({
			entityType: params?.scope,
			entityId: Number(params?.entityId),
		});
		this.#raiseHasSubscriptions(target, mode);
		// EVENT-01: a subscription written in another tab belongs somewhere in this list, and where is
		// the server's answer - the order is keyed on row ids the client has never seen. So the list is
		// marked stale and re-read from its first page on the next entry into the mode, instead of a row
		// being invented at a place of our choosing. Our own echo has nothing to re-read for.
		if (!this.#holdsSubscription(target, mode))
		{
			this.#markSubscriptionsStale();
		}

		this.#applyRemoteMode(params, mode);
		this.#markStale(RefreshKey.SUBSCRIPTIONS_COUNT);
	}

	// subscriptionRemove. Since [P1] this is a subscription of its own going away and nothing else: a
	// star taken off no longer cascades into one (EVENT-01).
	applySubscriptionRemove(params: Object): void
	{
		const target = this.#normalizeTarget({
			entityType: params?.scope,
			entityId: Number(params?.entityId),
		});
		if (target !== null)
		{
			// AC-013. Done outside #applyRemoteMode on purpose: that path answers the bell of a row, and a
			// row that stands ONLY in the notifications list has no notification state to read, so it
			// would be taken for an object the sidebar knows nothing about and left alone.
			this.#dropSubscriptionRow(target);
		}

		this.#applyRemoteMode(params, null);
		this.#markStale(RefreshKey.SUBSCRIPTIONS_COUNT);
	}

	// A list nobody has read yet has nothing to lose and nothing to re-read: the first entry into the
	// mode will read it whole anyway.
	#markSubscriptionsStale(): void
	{
		// Unless its first page is on its way: that page may be older than the mark.
		if (!this.#state.subscriptionsLoaded.value && this.#subscriptionsRequest === null)
		{
			return;
		}

		this.#state.subscriptionsStale.value = true;
		this.#subscriptionsStaleGeneration = this.#invalidation;
		// The mode is already on screen, so there is no next entry into it to carry the re-read: the
		// list would stand without the row until the user switched modes or reloaded the page. The read
		// the switch would have done happens here instead, and the flag above still covers the mode
		// nobody is looking at.
		if (this.#state.favoritesMode.value === FAVORITES_MODE_NOTIFICATIONS)
		{
			void this.#loadSubscriptions(false);
		}
	}

	// DTO-02: the section itself is the only way into the notifications mode, and with nothing starred
	// it stands on this flag alone. So the flag follows the first subscription that reaches the list,
	// whoever wrote it - otherwise the mode is out of reach until the page is reloaded.
	#raiseHasSubscriptions(target: FavoriteTarget | null, mode: string | null): void
	{
		if (target !== null && isShippedSubscriptionMode(target.entityType, mode))
		{
			this.#state.hasSubscriptions.value = true;
		}
	}

	// And the one fact that lowers it again. The client keeps no count of subscriptions, but a list read
	// to its end IS one: its rows are judged by the very predicate the server answers DTO-02 with, so an
	// empty list with no cursor left is "follows nothing" and not a guess. Asked only of a list that has
	// been read - an unread one says nothing about the world.
	#settleHasSubscriptions(): void
	{
		if (!this.#state.subscriptionsLoaded.value || this.#state.subscriptionsCursor.value !== null)
		{
			return;
		}

		this.#state.hasSubscriptions.value = this.#state.subscriptions.value.length > 0;
	}

	// Whether the list on screen already stands as the event describes it. Our own write comes back
	// through the push channel as well (the initiator is not excluded from the broadcast), and by then
	// this tab has applied it: the mode is the one the block holds - the test #applyRemoteMode makes
	// for the same reason - and the row is where the write left it. A write that would ADD a row to the
	// list is not settled by that: the place of a new row is the server's answer.
	#holdsSubscription(target: FavoriteTarget | null, mode: string | null): boolean
	{
		if (target === null)
		{
			return false;
		}

		const current = this.#notifyStateOf(target.entityType, target.entityId);
		if (current === null || (current.mode ?? null) !== mode)
		{
			return false;
		}

		return !isShippedSubscriptionMode(target.entityType, mode)
			|| this.#findSubscriptionRow(target) !== null
		;
	}

	#applyRemoteMode(params: Object, mode: string | null): void
	{
		const target = this.#normalizeTarget({
			entityType: params?.scope,
			entityId: Number(params?.entityId),
		});
		if (target === null)
		{
			return;
		}

		const current = this.#notifyStateOf(target.entityType, target.entityId);
		// A covering change is worth following even for an object the block draws no row for: what it
		// covers may well be on screen. Anything else concerns a row that is not here.
		const covers = this.#coversOtherRows(target, current?.mode ?? null, mode);
		if (current === null)
		{
			if (covers)
			{
				void this.#refreshInheritance();
			}

			return;
		}

		// Our own write comes back through this channel too (the initiator is not excluded), and by then
		// the block already holds the mode being announced - re-reading everything again would cost a
		// second reload of the list per press. A mode that differs is news, and news is followed.
		const isKnown = (current.mode ?? null) === mode;
		this.#patchNotify(target, nextNotifyState(target.entityType, current, mode));
		if (covers && !isKnown)
		{
			void this.#refreshInheritance();
		}
	}

	async #writeNotify(target: mixed, mode: string | null): Promise<boolean>
	{
		const normalized = this.#normalizeTarget(target);
		if (normalized === null)
		{
			return false;
		}

		const key = favoriteKey(normalized.entityType, normalized.entityId);
		if (this.#state.favoritesNotifyPending[key] === true)
		{
			return false;
		}

		// Optimistic: the state a successful call leads to follows from DTO-02 alone - a direct row
		// never changes the coverage an object gets from above - so nothing has to be re-read.
		const previous = this.#notifyStateOf(normalized.entityType, normalized.entityId);
		this.#patchNotify(normalized, nextNotifyState(normalized.entityType, previous, mode));

		this.#state.favoritesNotifyPending[key] = true;
		try
		{
			await (mode === null
				? this.#api.removeSubscription(normalized)
				: this.#api.setSubscription(normalized, mode));

			this.#raiseHasSubscriptions(normalized, mode);

			// The list gained a row, and where it belongs in the order is the server's answer, so it is
			// re-read rather than invented here (EVENT-01) - the same treatment a subscription written in
			// another tab gets. Asked for on our own write instead of waiting for its echo from the push:
			// the write has to reach the list even where the channel is silent.
			if (isShippedSubscriptionMode(normalized.entityType, mode)
				&& this.#findSubscriptionRow(normalized) === null)
			{
				this.#markSubscriptionsStale();
			}

			// AC-008 / AC-009: the row leaves the notifications list once the removal is ANSWERED. Not
			// optimistically: the list is paged by a cursor over a server-side order, so a row taken out
			// of the middle of a read window has nowhere to be put back if the call fails. A press that
			// only resumes a muted object drops nothing - a muted object is on no page of this list.
			if (mode === null)
			{
				this.#dropSubscriptionRow(normalized);
			}

			if (this.#coversOtherRows(normalized, previous?.mode ?? null, mode))
			{
				await this.#refreshInheritance();
			}

			// Second announcement, this one with the server's answer behind it: a listener that cannot
			// derive coverage on its own (the bell of the editor under a subscribed knowledge base) waits
			// for exactly this one instead of the push.
			this.#announceNotify(
				normalized,
				this.#notifyStateOf(normalized.entityType, normalized.entityId),
				true,
			);
			void this.refreshSubscriptionsCount();

			return true;
		}
		catch (error)
		{
			// The failed change goes back to what it was and the composition of the list is
			// untouched: notifications and membership are separate things.
			this.#patchNotify(normalized, previous);
			this.#notify(this.#messages.favoriteNotifyFailed || error?.message || '');

			return false;
		}
		finally
		{
			delete this.#state.favoritesNotifyPending[key];
		}
	}

	// Both surfaces of the same state: the row of the block and the coverage map its branch reads.
	#patchNotify(target: FavoriteTarget, notify: Object | null): void
	{
		if (notify === null)
		{
			return;
		}

		if (this.#findRow(target) !== null)
		{
			this.#patchRow(target, { notify });
		}

		// The same object may stand in both lists, and the row of the notifications mode reads its bell
		// from its own copy of the DTO - patching only the favorites would leave that bell behind.
		this.#patchSubscriptionRow(target, { notify });

		if (target.entityType === 'document' && this.#state.favoritesCoverage[String(target.entityId)] !== undefined)
		{
			this.#state.favoritesCoverage[String(target.entityId)] = notify;
		}

		// Same reasoning as the star: the bell of the open document has to follow the bell of the row
		// within the frame of the press, and pull only confirms it a moment later.
		if (!this.#applyingExternalNotify)
		{
			this.#announceNotify(target, notify, false);
		}
	}

	// One announcement of a notification state over the local bus. `confirmed` says whether the
	// server has already accepted the change: a listener that has to re-read something (coverage from
	// above) can only trust the confirmed one.
	#announceNotify(target: FavoriteTarget, notify: Object | null, confirmed: boolean): void
	{
		if (notify === null)
		{
			return;
		}

		// Delivery is synchronous and the bus carries no sender, so the flag is what tells our own echo
		// (see applyExternalNotify) apart from a foreign announcement.
		this.#announcingNotify = true;
		try
		{
			EventEmitter.emit(NoteEvent.SUBSCRIPTION_CHANGED, new BaseEvent({
				data: {
					scope: target.entityType,
					entityId: target.entityId,
					state: notify,
					confirmed,
				},
			}));
		}
		finally
		{
			this.#announcingNotify = false;
		}
	}

	// The other side of SUBSCRIPTION_CHANGED: the bell of the editor or of the knowledge base page was
	// pressed, so the row adopts the state without waiting for pull.
	applyExternalNotify(params: mixed): void
	{
		if (this.#announcingNotify)
		{
			// Our own announcement, delivered back to us because the bus has one channel for everyone.
			return;
		}

		const target = this.#normalizeTarget({
			entityType: params?.scope,
			entityId: Number(params?.entityId),
		});
		if (target === null)
		{
			return;
		}

		const state = params?.state ?? null;
		const previous = this.#notifyStateOf(target.entityType, target.entityId);
		this.#applyingExternalNotify = true;
		try
		{
			if (state === null)
			{
				// A sender that reports no state (the plain "something changed" signal) leaves the row to the
				// server: coverage from above cannot be derived from that, and the page carries notify per row.
				void this.reloadFavorites();

				return;
			}

			this.#patchNotify(target, state);
		}
		finally
		{
			this.#applyingExternalNotify = false;
		}

		if (params?.confirmed === true)
		{
			// A subscription written anywhere makes the section reachable, the bell of the editor
			// included. Only the confirmed announcement counts: an optimistic one may still fail.
			this.#raiseHasSubscriptions(target, state.mode ?? null);

			// And the list of the mode gains a row the same way, whoever pressed the bell. The editor
			// stands in this tab, so this is the announcement the list hears - the push is the same news
			// arriving again, and by then the mark is spent.
			if (isShippedSubscriptionMode(target.entityType, state.mode ?? null)
				&& this.#findSubscriptionRow(target) === null)
			{
				this.#markSubscriptionsStale();
			}
		}

		// Only once the sender has the server's answer: re-reading on the optimistic announcement would
		// read the state from before the write and put it back on screen (`confirmed` in the payload).
		if (params?.confirmed === true && this.#coversOtherRows(target, previous?.mode ?? null, state.mode ?? null))
		{
			void this.#refreshInheritance();
		}
	}

	#normalizeMode(mode: mixed): string | null
	{
		return [...POSITIVE_MODES, MODE_MUTED].includes(mode) ? mode : null;
	}

	// The mode one press writes for the scope: the first the shipping holds, the same rule the bell of
	// the editor follows for its own toggle. Absent - the scope ships no subscription at all.
	#shippedModeOf(entityType: string): string | null
	{
		return SHIPPED_SUBSCRIPTION_MODES[entityType]?.[0] ?? null;
	}

	// The branch loaders answer with state rather than by throwing: a branch that is still not there
	// after the read is the failure, and an empty one that did arrive is a valid answer.
	#reportBranchResult(key: string, isLoaded: boolean): void
	{
		if (isLoaded)
		{
			return;
		}

		this.#state.favoritesBranchError[key] = this.#messages.favoritesBranchError || '';
	}

	#normalizeExpandTarget(item: mixed): FavoriteExpandTarget | null
	{
		const target = this.#normalizeTarget(item);
		const collectionId = Number(item?.collectionId);
		if (target === null || !Number.isInteger(collectionId) || collectionId <= 0)
		{
			return null;
		}

		return {
			...target,
			collectionId,
			expandVia: item?.expandVia === 'accessibleTree' ? 'accessibleTree' : 'tree',
			scope: typeof item?.scope === 'string' ? item.scope : '',
		};
	}

	// favoriteAdd. Idempotent by contract: the initiator is not excluded from the
	// broadcast, so this lands on top of the optimistic change it describes.
	async applyFavoriteAdd(params: Object): Promise<void>
	{
		const target = this.#normalizeTarget(params);
		if (target === null)
		{
			return;
		}

		this.#setIndex(target, true);
		this.#applyPositions(params?.affectedPositions);
		this.#markStale(RefreshKey.FAVORITES_COUNT);

		// The push carries the finished row, in the same shape a page of the list does - so a
		// row the block has never seen goes in from here, and one it holds (the provisional row of a press
		// of our own) is replaced by it.
		const item = this.#api.normalizeFavoriteItem(params?.item);
		if (item !== null)
		{
			this.#putRow(item);

			return;
		}

		const row = this.#findRow(target);
		if (row === null)
		{
			// No row in the payload and none on screen: only a page of the list can put a complete one in
			// the block, and the new row is on the first one (it goes in on top).
			await this.reloadFavorites();

			return;
		}

		const position = Number(params?.position);
		if (Number.isFinite(position))
		{
			this.#patchRow(target, { position });
		}
	}

	// favoriteRemove.
	applyFavoriteRemove(params: Object): void
	{
		const target = this.#normalizeTarget(params);
		if (target === null)
		{
			return;
		}

		this.#setIndex(target, false);
		this.#dropRow(target);
		this.#markStale(RefreshKey.FAVORITES_COUNT);
	}

	// favoriteMove. Mass renumbering arrives as requestRefetch instead of positions.
	async applyFavoriteMove(params: Object): Promise<void>
	{
		if (params?.requestRefetch === true)
		{
			await this.reloadFavorites();

			return;
		}

		const target = this.#normalizeTarget(params);
		if (target === null)
		{
			return;
		}

		if (this.#findRow(target) === null)
		{
			// A row carried in from beyond the loaded pages can land inside the visible range, and
			// patching only touches rows already loaded - it would stay invisible until a reload. Same
			// answer favoriteAdd gives for a row it has never seen.
			await this.reloadFavorites();

			return;
		}

		// The same code as a move of our own: an event of another session differs only in where the
		// numbers came from.
		this.#applyServerPosition(target, params);
	}

	// Manual order. The gap comes from the drag as a pair of row ids; the order moves at once
	// and is then overwritten by what the server confirmed - two sessions reordering the same list can
	// only converge on the server's answer.
	async moveFavoriteRow(dragId: number, targetId: number, placement: string): Promise<boolean>
	{
		const rows = this.#state.favorites.value;
		const dragRow = rows.find((row) => Number(row.id) === Number(dragId)) ?? null;
		const targetRow = rows.find((row) => Number(row.id) === Number(targetId)) ?? null;
		if (dragRow === null || targetRow === null || dragRow === targetRow)
		{
			return false;
		}

		const target = this.#normalizeTarget(dragRow);
		if (target === null)
		{
			return false;
		}

		// The position the server last confirmed for this row. Putting that one value back is
		// what returns the order - and unlike a snapshot of the whole list it cannot resurrect a row
		// that left the block while the request was in flight.
		const confirmedPosition = Number(dragRow.position);
		const position = this.#insertPositionOf(dragRow, targetRow, placement);
		this.#reorderLocal(dragRow, targetRow, placement);

		let response = null;
		try
		{
			response = await this.#api.moveFavorite(target, position);
		}
		catch (error)
		{
			if (Number.isFinite(confirmedPosition))
			{
				this.#patchRow(target, { position: confirmedPosition });
			}
			this.#notify(this.#messages.favoriteMoveFailed || error?.message || '');

			return false;
		}

		this.#applyServerPosition(target, response);

		return true;
	}

	// The moved row is patched last: the renumbering carries a value for it too, and the one the
	// server assigned to the move itself is the newer of the two.
	#applyServerPosition(target: FavoriteTarget, response: Object): void
	{
		this.#applyPositions(response?.affectedPositions);
		const position = Number(response?.position);
		if (Number.isFinite(position))
		{
			this.#patchRow(target, { position });
		}

		this.#refreshCursorFromTail();
	}

	// The cursor is the position of the last loaded row, and reordering moves it: left as it
	// was, the next page would be asked for from a place no row stands in any more.
	#refreshCursorFromTail(): void
	{
		if (this.#state.favoritesCursor.value === null)
		{
			return;
		}

		// A row the server has not named yet (a provisional row of a press in flight) is no cursor: the
		// next page would be asked for from a position and an id the list does not have.
		const rows = this.#state.favorites.value;
		const tail = [...rows].reverse().find((row) => Number(row.id) > 0) ?? null;
		if (tail === null)
		{
			return;
		}

		this.#state.favoritesCursor.value = { position: Number(tail.position), id: Number(tail.id) };
	}

	// The ordinal number of the insertion point in the list, counted without the row being
	// moved: 1 is the first row. The client never computes a POSITION of its own.
	#insertPositionOf(dragRow: Object, targetRow: Object, placement: string): number | null
	{
		const ids = this.#state.favorites.value
			.map((row) => Number(row.id))
			.filter((id) => id !== Number(dragRow.id))
		;
		const targetIndex = ids.indexOf(Number(targetRow.id));
		if (targetIndex < 0)
		{
			return null;
		}

		return (placement === 'before' ? targetIndex : targetIndex + 1) + 1;
	}

	// Optimistic order. A position between the two neighbours of the gap is synthesised so the row
	// sorts where it was dropped; the authoritative values arrive with the response.
	#reorderLocal(dragRow: Object, targetRow: Object, placement: string): void
	{
		const list = this.#state.favorites.value.filter((row) => Number(row.id) !== Number(dragRow.id));
		const targetIndex = list.findIndex((row) => Number(row.id) === Number(targetRow.id));
		if (targetIndex < 0)
		{
			return;
		}

		const insertIndex = placement === 'before' ? targetIndex : targetIndex + 1;
		// Order is POSITION DESC: the row above the gap holds the higher value.
		const above = insertIndex > 0 ? Number(list[insertIndex - 1].position) : null;
		const below = insertIndex < list.length ? Number(list[insertIndex].position) : null;

		let position = Number(dragRow.position) || 0;
		if (above !== null && below !== null)
		{
			position = Math.floor((above + below) / 2);
		}
		else if (above !== null)
		{
			position = above - 1;
		}
		else if (below !== null)
		{
			position = below + 1;
		}

		list.splice(insertIndex, 0, { ...dragRow, position });
		this.#state.favorites.value = list;
	}

	async #addFavorite(target: FavoriteTarget, hint: FavoriteHint | null): Promise<boolean>
	{
		// Optimistic: the star fills in and the row goes into the block before the round trip, both
		// falling back on failure. The provisional row carries the key of the real one, so the answer
		// replaces it where it stands instead of remounting a row the user is already looking at.
		this.#setIndex(target, true);
		const hasProvisional = this.#insertProvisionalRow(target, hint);
		let response = null;
		try
		{
			response = await this.#api.addFavorite(target, null);
		}
		catch (error)
		{
			this.#setIndex(target, false);
			if (hasProvisional)
			{
				this.#dropRow(target);
			}
			this.#notify(this.#messages.favoriteAddFailed || error?.message || '');

			return false;
		}

		this.#applyPositions(response.affectedPositions);
		void this.refreshFavoritesCount();
		if (response.item !== null)
		{
			this.#putRow(response.item);

			return true;
		}

		// No row in the answer: the object is not in the list the server would hand out (rights, trash),
		// or an older server answered. Which rows the block holds is its answer either way.
		await this.reloadFavorites();

		return true;
	}

	// A row built from what the pressed star knows, standing in until the server's own row arrives.
	// Everything but the values only the server assigns; an empty title is no row at all - a nameless
	// row would be worse than the wait it saves.
	#provisionalRow(target: FavoriteTarget, hint: FavoriteHint | null): Object | null
	{
		const title = typeof hint?.title === 'string' ? hint.title.trim() : '';
		if (title === '')
		{
			return null;
		}

		const collectionId = target.entityType === 'collection'
			? target.entityId
			: Number(hint?.collectionId)
		;
		const parentId = Number(hint?.parentId);

		return {
			// The server names the row (id) and where it stands (position). Until then the row sorts to
			// the top, which is where an added row goes.
			id: null,
			entityType: target.entityType,
			entityId: target.entityId,
			title,
			emoji: typeof hint?.emoji === 'string' && hint.emoji !== '' ? hint.emoji : null,
			position: this.#topPosition() + 1,
			collectionId: Number.isInteger(collectionId) && collectionId > 0 ? collectionId : 0,
			parentId: Number.isInteger(parentId) && parentId > 0 ? parentId : null,
			// A chevron is only offered for a branch the row knows how to read.
			hasChildren: hint?.hasChildren === true && Number.isInteger(collectionId) && collectionId > 0,
			expandVia: hint?.expandVia === 'accessibleTree' ? 'accessibleTree' : 'tree',
			notify: { ...EMPTY_NOTIFY },
			// What the star knows about the base; an unknown right is a refusal, as in a page of the list.
			canEditCollection: hint?.canEditCollection === true,
			canManagePermissions: hint?.canManagePermissions === true,
			isArchived: hint?.isArchived === true,
			collectionArchived: hint?.collectionArchived === true,
			rightsPending: false,
			isProvisional: true,
		};
	}

	// Answers whether the block took a provisional row: the caller has to know whether there is one to
	// take back if the write fails.
	#insertProvisionalRow(target: FavoriteTarget, hint: FavoriteHint | null): boolean
	{
		if (this.#findRow(target) !== null)
		{
			return false;
		}

		const row = this.#provisionalRow(target, hint);
		if (row === null)
		{
			return false;
		}

		this.#putRow(row);
		// Kept with the press: a page read landing before the answer rebuilds the list from the server's
		// rows, and the provisional row is on none of them yet (see #reapplyUnanswered).
		const pending = this.#unanswered.get(favoriteKey(target.entityType, target.entityId));
		if (pending !== undefined)
		{
			pending.row = row;
		}

		return true;
	}

	// One finished row into the block, in place of whatever stood under its key.
	#putRow(row: Object): void
	{
		const target = this.#normalizeTarget(row);
		if (target === null)
		{
			return;
		}

		const rest = this.#state.favorites.value.filter((item) => !(
			item.entityType === target.entityType && Number(item.entityId) === target.entityId
		));
		this.#state.favorites.value = this.#sort([...rest, row]);
	}

	// Position of the first row of the block; order is POSITION DESC.
	#topPosition(): number
	{
		const rows = this.#state.favorites.value;

		return rows.length > 0 ? Number(rows[0].position) || 0 : 0;
	}

	// Removal.
	async #removeFavorite(target: FavoriteTarget): Promise<boolean>
	{
		const snapshot = this.#snapshotOf(target);
		this.#setIndex(target, false);
		this.#dropRow(target);

		try
		{
			await this.#api.removeFavorite(target);
		}
		catch (error)
		{
			this.#rollback(target, snapshot);
			this.#notify(this.#messages.favoriteRemoveFailed || error?.message || '');

			return true;
		}

		void this.refreshFavoritesCount();

		// Taking a row out reports nothing: the star itself is the feedback, and a toast for every press
		// is noise. There is no undo offer - the row goes back by pressing the star again, so the
		// removal response is not read here.
		return false;
	}

	async #load(append: boolean): Promise<void>
	{
		// No lists, no read: the block settles empty instead of standing with a loader and then an
		// error. Held here rather than at every caller - the block, the scroll sentinel, the pushes
		// and every gesture that re-reads the list all end up in this one place.
		if (!this.#personalListsEnabled)
		{
			this.#state.favoritesHydrated.value = true;
			this.#state.favoritesStale.value = false;
			this.#state.favoritesLoading.value = false;
			this.#state.favoritesError.value = null;

			return;
		}

		// A next page asked for while the first page of the list is read anew ("Retry" after a failed next
		// page, the scroll sentinel) would be a page of the old list, its cursor from the old pages: the new
		// first page answers it, and its own next page is asked for from there.
		if (append && this.#state.favoritesRequest)
		{
			await this.#state.favoritesRequest;

			return;
		}

		// Concurrent first reads collapse into one, the same way the accessible tree does it.
		while (!append && this.#state.favoritesRequest)
		{
			// eslint-disable-next-line no-await-in-loop
			await this.#state.favoritesRequest;
			if (!this.#state.favoritesStale.value)
			{
				return;
			}
		}

		const request = this.#loadRequest(append);
		if (append)
		{
			await request;

			return;
		}

		this.#state.favoritesRequest = request;
		try
		{
			await request;
		}
		finally
		{
			if (this.#state.favoritesRequest === request)
			{
				this.#state.favoritesRequest = null;
			}
		}
	}

	async #loadRequest(append: boolean): Promise<void>
	{
		this.#state.favoritesLoading.value = true;
		const sequence = append ? this.#favoritesSequence : ++this.#favoritesSequence;
		const isCurrent = () => sequence === this.#favoritesSequence;
		const staleToken = this.#state.favoritesStaleToken;
		// The count this read sets out at: the answers stamped after it are the ones its page cannot
		// know about, and they are applied over it when it lands.
		const readGeneration = this.#generation;
		const readInvalidation = this.#invalidation;
		const readId = ++this.#readSeq;
		this.#readsInFlight.set(readId, readGeneration);
		const listGeneration = this.#refreshGenerationOf(RefreshKey.FAVORITES);
		const counted = append ? null : this.#countGenerations();
		try
		{
			const response = await this.#api.listFavorites({
				limit: PAGE_SIZE,
				afterCursor: append ? this.#state.favoritesCursor.value : null,
				...(counted === null ? {} : { withCounts: true }),
			});
			if (!isCurrent())
			{
				return;
			}

			this.#state.favorites.value = append
				? this.#merge(this.#state.favorites.value, response.items)
				: this.#sort(response.items)
			;
			this.#state.favoritesCursor.value = response.nextCursor;
			this.#state.favoritesHasNextPage.value = response.hasNextPage;
			this.#state.favoritesHydrated.value = true;
			this.#state.favoritesError.value = null;
			this.#state.favoritesErrorOnAppend.value = false;
			if (this.#state.favoritesStaleToken === staleToken)
			{
				this.#state.favoritesStale.value = false;
			}

			for (const row of response.items)
			{
				this.#state.favoriteIndex[favoriteKey(row.entityType, row.entityId)] = true;
			}

			this.#reapplySettled(readGeneration);
			this.#reapplyUnanswered();
			this.#replayRowOperations(LIST_FAVORITES, readInvalidation, !append);
			if (!append)
			{
				this.#settleFirstPage(RefreshKey.FAVORITES, listGeneration, counted, response.counts);
			}
		}
		catch (error)
		{
			if (!isCurrent())
			{
				return;
			}

			// The failure stays inside the block: the rest of the sidebar is untouched and
			// the block itself offers a retry.
			this.#state.favoritesError.value = this.#messages.favoritesLoadError || error?.message || '';
			this.#state.favoritesErrorOnAppend.value = append;
		}
		finally
		{
			if (isCurrent())
			{
				this.#state.favoritesLoading.value = false;
			}

			this.#readsInFlight.delete(readId);
			this.#pruneSettled();
		}
	}

	async #loadSubscriptions(append: boolean): Promise<void>
	{
		while (this.#subscriptionsRequest !== null)
		{
			// Joining the request in flight answers the caller only when both ask for the same page. A
			// first read that joined an append would return with the list still holding its old rows and
			// its stale mark still up - the re-read the mark asked for would be lost until the next entry
			// into the mode. So it waits the append out and then reads its own page. The same goes for a
			// first page that set out before the list was marked: it cannot answer the mark.
			const joined = this.#subscriptionsRequestAppend === append
				&& (append || this.#subscriptionsRequestGeneration >= this.#subscriptionsStaleGeneration)
			;
			// eslint-disable-next-line no-await-in-loop
			await this.#subscriptionsRequest;
			if (joined)
			{
				return;
			}
		}

		const readGeneration = this.#invalidation;
		const request = this.#readSubscriptionsPage(append, readGeneration);
		this.#subscriptionsRequest = request;
		this.#subscriptionsRequestAppend = append;
		this.#subscriptionsRequestGeneration = readGeneration;
		try
		{
			await request;
		}
		finally
		{
			if (this.#subscriptionsRequest === request)
			{
				this.#subscriptionsRequest = null;
			}
		}
	}

	async #readSubscriptionsPage(append: boolean, readGeneration: number): Promise<void>
	{
		this.#state.subscriptionsLoading.value = true;
		this.#state.subscriptionsError.value = null;
		const listGeneration = this.#refreshGenerationOf(RefreshKey.SUBSCRIPTIONS);
		const counted = append ? null : this.#countGenerations();
		try
		{
			const page = await this.#api.listSubscriptions({
				limit: PAGE_SIZE,
				afterCursor: append ? this.#state.subscriptionsCursor.value : null,
				...(counted === null ? {} : { withCounts: true }),
			});

			this.#state.subscriptions.value = append
				? [...this.#state.subscriptions.value, ...page.items]
				: page.items
			;
			this.#state.subscriptionsCursor.value = page.nextCursor;
			this.#state.subscriptionsLoaded.value = true;
			if (!append && readGeneration >= this.#subscriptionsStaleGeneration)
			{
				this.#state.subscriptionsStale.value = false;
			}

			this.#settleHasSubscriptions();

			// The star of a row of this list comes from the same index the favorites pages feed, so both
			// modes and the tree answer with one state. The rows carry the server's flag (DTO-01), and a
			// press still outlives the page it raced - hence the reapply below, as in the favorites read.
			for (const row of page.items)
			{
				this.#state.favoriteIndex[favoriteKey(row.entityType, row.entityId)] = row.isFavorite === true;
			}

			this.#reapplyUnanswered();
			this.#replayRowOperations(LIST_SUBSCRIPTIONS, readGeneration, !append);
			if (!append)
			{
				this.#settleFirstPage(RefreshKey.SUBSCRIPTIONS, listGeneration, counted, page.counts);
			}
		}
		catch (error)
		{
			// The failure stays inside the mode that asked for the page: the favorites list keeps its
			// own rows and its own error, and the section offers a retry.
			this.#state.subscriptionsError.value = this.#messages.favoritesLoadError || error?.message || '';
		}
		finally
		{
			this.#state.subscriptionsLoading.value = false;
		}
	}

	// A page read that set out before the press was built from state older than it, so returning it
	// verbatim would light a star back up that the user has just put out - and put it out again a moment
	// later, when the answer to the press arrives. The press wins until it is answered.
	#reapplyUnanswered(): void
	{
		for (const { target, value, row } of this.#unanswered.values())
		{
			this.#setIndex(target, value);
			if (!value)
			{
				this.#dropRow(target);

				continue;
			}

			// The row the press put in the block belongs to the press as well: the page that has just
			// landed was read before it and knows nothing of it yet.
			if (row !== null && this.#findRow(target) === null)
			{
				this.#putRow(row);
			}
		}
	}

	/**
	 * The answer to a press, remembered until every read that set out before it has landed. Called
	 * where the hold of {@see #unanswered} is released - the moment the block stops being protected
	 * by it and a read older than the answer could still hand the old row back.
	 *
	 * `row` is what the block is to hold for this object; null for a removal, and null for an addition
	 * whose row the block already carries - a landing page brings its own copy of that one.
	 */
	#settle(target: FavoriteTarget, value: boolean, row: Object | null = null): void
	{
		if (this.#readsInFlight.size === 0)
		{
			// Nothing is on its way, so nothing can arrive built from state older than this answer: a read
			// dispatched from here on asks a server that already knows it.
			this.#settled.clear();

			return;
		}

		this.#generation += 1;
		this.#settled.set(favoriteKey(target.entityType, target.entityId), {
			target,
			value,
			row,
			generation: this.#generation,
		});
	}

	// Answers the landing page could not know about - those stamped after it set out - applied over it.
	#reapplySettled(readGeneration: number): void
	{
		for (const { target, value, row, generation } of this.#settled.values())
		{
			if (generation < readGeneration)
			{
				continue;
			}

			this.#setIndex(target, value);
			if (!value)
			{
				this.#dropRow(target);

				continue;
			}

			if (row !== null && this.#findRow(target) === null)
			{
				this.#putRow(row);
			}
		}
	}

	// An answer older than every read still on its way is one no page can contradict any more.
	#pruneSettled(): void
	{
		let oldest = Number.POSITIVE_INFINITY;
		for (const generation of this.#readsInFlight.values())
		{
			oldest = Math.min(oldest, generation);
		}

		for (const [key, entry] of this.#settled)
		{
			if (entry.generation < oldest)
			{
				this.#settled.delete(key);
			}
		}
	}

	#snapshotOf(target: FavoriteTarget): FavoriteSnapshot
	{
		const row = this.#findRow(target);

		return { row: row === null ? null : { ...row } };
	}

	#rollback(target: FavoriteTarget, snapshot: FavoriteSnapshot): void
	{
		this.#setIndex(target, true);
		if (snapshot.row !== null)
		{
			this.#state.favorites.value = this.#sort([...this.#state.favorites.value, snapshot.row]);
		}
	}

	#setIndex(target: FavoriteTarget, value: boolean): void
	{
		const key = favoriteKey(target.entityType, target.entityId);
		const previous = this.#state.favoriteIndex[key];
		this.#state.favoriteIndex[key] = value;

		// Every star of the object on this page has to agree within the frame of the press, and the pull
		// event only arrives a moment later - so the flag is announced locally from the one place that
		// writes it. Announcing an adopted value back would bounce it, hence the guard.
		if (previous !== value && !this.#applyingExternalFavorite)
		{
			// Guarded the same way as the bell: the announcement comes back through the bus, and adopting
			// our own would cost a re-read of the list on every press (see applyExternalFavorite).
			this.#announcingFavorite = true;
			try
			{
				EventEmitter.emit(NoteEvent.FAVORITE_CHANGED, new BaseEvent({
					data: {
						entityType: target.entityType,
						entityId: target.entityId,
						isFavorite: value,
					},
				}));
			}
			finally
			{
				this.#announcingFavorite = false;
			}
		}
	}

	// The other side of FAVORITE_CHANGED: a star pressed outside the sidebar (the activity line of the
	// editor, the knowledge base page) lands here, so the row lights up without waiting for pull.
	applyExternalFavorite(params: mixed): void
	{
		if (this.#announcingFavorite)
		{
			return;
		}

		const target = this.#normalizeTarget(params);
		if (target === null)
		{
			return;
		}

		const value = params?.isFavorite === true;
		// `confirmed` says the sender has the server's answer behind it - the answer to the write, or the
		// refusal that rolled it back. Until then the press of another surface is as unanswered as one of
		// our own, and is protected the same way (see #reapplyUnanswered).
		const confirmed = params?.confirmed === true;
		const key = favoriteKey(target.entityType, target.entityId);
		this.#applyingExternalFavorite = true;
		try
		{
			this.#setIndex(target, value);
		}
		finally
		{
			this.#applyingExternalFavorite = false;
		}

		const pending = this.#unanswered.get(key) ?? null;
		if (confirmed)
		{
			// The hold goes, so what the answer decided is kept against the reads that set out before it
			// (see #settle). The row of an addition arrives with the answer below, and is put there.
			this.#unanswered.delete(key);
			this.#settle(target, value, null);
		}

		const row = this.#findRow(target);
		if (!value)
		{
			// A provisional row is not a loaded one: taking it back leaves no hole in the page behind it.
			const droppedLoadedRow = row !== null && row.isProvisional !== true;
			if (row !== null)
			{
				this.#dropRow(target);
			}

			if (!confirmed)
			{
				// Nothing is re-read while the removal is unanswered: a page read racing it can be built
				// from state older than the press and would hand the row straight back.
				this.#unanswered.set(key, { target, value: false, row: null, hadRow: droppedLoadedRow });

				return;
			}

			// A loaded row that left the block leaves the page one row short, and only a read closes it -
			// but there is nothing to close it with unless the server still holds a next page.
			if ((droppedLoadedRow || pending?.hadRow === true) && this.#state.favoritesHasNextPage.value)
			{
				void this.reloadFavorites();
			}

			return;
		}

		// The sender that has the server's answer reports the finished row with it, so the block
		// completes the row it drew on the press without a read of its own and without waiting for pull.
		const item = this.#api.normalizeFavoriteItem(params?.item);
		if (item !== null)
		{
			this.#putRow(item);
			if (confirmed)
			{
				// The finished row belongs to the answer as much as the flag does: a page read older than
				// it carries no such row, and this is what puts it back over one (see #reapplySettled).
				this.#settle(target, true, item);
			}

			return;
		}

		if (confirmed)
		{
			// Answered, and the answer carried no row: an older server, or an object the list does not
			// hand out. A provisional row cannot be left standing on that.
			if (row === null || row.isProvisional === true)
			{
				void this.reloadFavorites();
			}

			return;
		}

		// The optimistic announcement of the press: the star reports what it knows about its object, so the
		// row appears within the frame of the press. A star with no title to report keeps the read.
		if (row === null && !this.#insertProvisionalRow(target, params?.hint))
		{
			void this.reloadFavorites();

			return;
		}

		this.#unanswered.set(key, { target, value: true, row: this.#findRow(target) });
	}

	#findRow(target: FavoriteTarget): Object | null
	{
		return this.#state.favorites.value.find((row) => (
			row.entityType === target.entityType && Number(row.entityId) === target.entityId
		)) ?? null;
	}

	#dropRow(target: FavoriteTarget): void
	{
		this.#state.favorites.value = this.#state.favorites.value.filter((row) => !(
			row.entityType === target.entityType && Number(row.entityId) === target.entityId
		));
		if (this.#findSubscriptionRow(target) === null)
		{
			this.#clearRowExpansion(target);
		}
	}

	// A row that leaves the block takes its expansion with it - its own and that of everything opened
	// inside its branch, whose keys carry the row's key as their scope. Back in the block, it comes back
	// closed rather than with the branches it had before it was removed. The expansion space is shared by
	// the two modes (one key per object), so it is only cleared once the object is out of both lists.
	#clearRowExpansion(target: FavoriteTarget): void
	{
		const key = favoriteKey(target.entityType, target.entityId);
		const scopePrefix = `${key}/`;
		for (const map of [this.#state.favoritesExpanded, this.#state.favoritesBranchError, this.#state.favoritesBranchContext])
		{
			for (const stored of Object.keys(map))
			{
				if (stored === key || stored.startsWith(scopePrefix))
				{
					delete map[stored];
				}
			}
		}
	}

	// The second list (STATE-01). Its rows are read-only apart from these three: the list has no
	// order to maintain, no index behind it and no provisional rows, so it needs none of the bookkeeping
	// the favorites list carries.

	#findSubscriptionRow(target: FavoriteTarget): Object | null
	{
		return this.#state.subscriptions.value.find((row) => (
			row.entityType === target.entityType && Number(row.entityId) === target.entityId
		)) ?? null;
	}

	#patchSubscriptionRow(target: FavoriteTarget, patch: Object): void
	{
		if (this.#findSubscriptionRow(target) === null)
		{
			return;
		}

		this.#state.subscriptions.value = this.#state.subscriptions.value.map((row) => (
			row.entityType === target.entityType && Number(row.entityId) === target.entityId
				? { ...row, ...patch }
				: row
		));
	}

	// The row is taken out of the array in place. The page is NOT re-read and the cursor is NOT moved:
	// the cursor names the window already read, and a row leaving the middle of it moves nothing - a
	// re-read from the old cursor would skip rows nobody has scrolled past yet.
	#dropSubscriptionRow(target: FavoriteTarget): void
	{
		if (!this.#state.subscriptionsLoaded.value || this.#findSubscriptionRow(target) === null)
		{
			return;
		}

		this.#state.subscriptions.value = this.#state.subscriptions.value.filter((row) => !(
			row.entityType === target.entityType && Number(row.entityId) === target.entityId
		));
		// The row that just left may have been the last one the user followed, and the section stands on
		// that answer once the favorites are empty too.
		this.#settleHasSubscriptions();
		if (this.#findRow(target) === null)
		{
			this.#clearRowExpansion(target);
		}
	}

	#patchRow(target: FavoriteTarget, patch: Object): void
	{
		const next = this.#state.favorites.value.map((row) => (
			row.entityType === target.entityType && Number(row.entityId) === target.entityId
				? { ...row, ...patch }
				: row
		));
		this.#state.favorites.value = this.#sort(next);
	}

	#applyPositions(rawEntries: mixed): void
	{
		const positionByRowId = new Map();
		for (const entry of Array.isArray(rawEntries) ? rawEntries : [])
		{
			const id = Number(entry?.id);
			const position = Number(entry?.position);
			if (Number.isInteger(id) && id > 0 && Number.isFinite(position))
			{
				positionByRowId.set(id, position);
			}
		}

		if (positionByRowId.size === 0)
		{
			return;
		}

		const next = this.#state.favorites.value.map((row) => (
			positionByRowId.has(Number(row.id))
				? { ...row, position: positionByRowId.get(Number(row.id)) }
				: row
		));
		this.#state.favorites.value = this.#sort(next);
	}

	#merge(current: Object[], incoming: Object[]): Object[]
	{
		const merged = [...current];
		for (const row of incoming)
		{
			const index = merged.findIndex((item) => Number(item.id) === Number(row.id));
			if (index >= 0)
			{
				merged[index] = { ...merged[index], ...row };

				continue;
			}

			merged.push(row);
		}

		return this.#sort(merged);
	}

	// Server order: POSITION DESC, ID DESC.
	#sort(rows: Object[]): Object[]
	{
		return [...rows].sort((left, right) => {
			const leftPosition = Number(left?.position || 0);
			const rightPosition = Number(right?.position || 0);
			if (leftPosition !== rightPosition)
			{
				return rightPosition - leftPosition;
			}

			return Number(right?.id || 0) - Number(left?.id || 0);
		});
	}

	#normalizeTarget(target: mixed): FavoriteTarget | null
	{
		const entityType = target?.entityType;
		const entityId = Number(target?.entityId);
		if (!ENTITY_TYPES.includes(entityType) || !Number.isInteger(entityId) || entityId <= 0)
		{
			return null;
		}

		return { entityType, entityId };
	}
}
