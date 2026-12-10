import { Type } from 'main.core';
import { sortDocuments } from '../shared/document-utils';
import { PAGE_SIZE } from '../shared/constants';
import { parseSharedKey } from '../shared/keys';
import { RefreshKey } from '../shared/refresh-coordinator';
import type { SidebarDocument } from '../../../type';
import type { SidebarApi } from '../../../services/sidebar-api';

// "Shared with me" section: documents reachable via document-level grants only. The top level is a
// flat list (sharedRootDocs); branches live in their own namespace (sharedDocsByParent, via sharedKey).
export class SidebarAccessibleTreeActions
{
	#api: SidebarApi;
	#state;
	#sharedKey: (collectionId: number, parentId: number | null) => string;
	#setError: (message: string, retry?: () => Promise<unknown>, error?: unknown) => void;
	#onBranchesDropped;
	#markStale: (key: string) => void;
	#onSectionOpen: (key: string) => void;
	#isNotifyEnabled: () => boolean;
	#patchFavorite: (entityType: string, entityId: number, fields: { title?: mixed, emoji?: mixed }) => boolean;
	// Bumped by every read of the first page: a next page asked before it continues a list that is gone.
	#sharedPageGeneration: number = 0;
	// When the new rows and their count last changed, on one clock: a failed "mark all" puts back only what
	// nothing has changed since. A next page touches neither the rows above it nor the count.
	#sharedUnreadClock: number = 0;
	#sharedCountChangedAt: number = 0;
	#sharedRowsChangedAt: number = 0;
	#sharedRowChangedAt: Map<number, number> = new Map();
	#notify: (content: string) => void;
	#messages: Object;

	constructor({
		api,
		state,
		sharedKey,
		setError,
		notify,
		messages,
		onBranchesDropped,
		markStale,
		onSectionOpen,
		isNotifyEnabled,
		patchFavorite,
	}: {
		api: SidebarApi,
		state: Object,
		sharedKey: (collectionId: number, parentId: number | null) => string,
		setError: (message: string, retry?: () => Promise<unknown>, error?: unknown) => void,
		// The toast of a gesture that failed.
		notify?: (content: string) => void,
		messages?: Object,
		// Told whenever branches of this namespace stop being trustworthy - dropped outright, or kept
		// on screen but marked for re-reading - so a place drawing one of them reads it again instead
		// of showing an opened row with nothing under it, or with what used to be under it.
		onBranchesDropped?: (keys: string[]) => void,
		// The refresh coordinator: what a push changed is marked here and re-read when it is seen.
		markStale?: (key: string) => void,
		onSectionOpen?: (key: string) => void,
		// Whether rows draw bells at all; without them no state is read.
		isNotifyEnabled?: () => boolean,
		// The favorites block keeps its own copy of the title and the emoji of a row.
		patchFavorite?: (entityType: string, entityId: number, fields: { title?: mixed, emoji?: mixed }) => boolean,
	})
	{
		this.#api = api;
		this.#state = state;
		this.#sharedKey = sharedKey;
		this.#setError = setError;
		this.#notify = Type.isFunction(notify) ? notify : () => {};
		this.#messages = Type.isPlainObject(messages) ? messages : {};
		this.#onBranchesDropped = onBranchesDropped ?? (() => {});
		this.#markStale = markStale ?? (() => {});
		this.#onSectionOpen = onSectionOpen ?? (() => {});
		this.#isNotifyEnabled = typeof isNotifyEnabled === 'function' ? isNotifyEnabled : () => false;
		this.#patchFavorite = Type.isFunction(patchFavorite) ? patchFavorite : () => false;
	}

	getSharedChildren(collectionId: number, parentId: number | null = null): SidebarDocument[]
	{
		const key = this.#sharedKey(collectionId, parentId);

		return this.#state.sharedDocsByParent[key] || [];
	}

	// Nested branches load per parent, exactly like the collection tree; root branches arrive with
	// the section page and paginate globally, so they never report their own loading/next state.
	isSharedChildrenLoading(collectionId: number, parentId: number | null = null): boolean
	{
		if (parentId === null)
		{
			return false;
		}

		return this.#state.sharedDocsLoadingByParent[this.#sharedKey(collectionId, parentId)] === true;
	}

	hasNextSharedChildren(collectionId: number, parentId: number | null = null): boolean
	{
		if (parentId === null)
		{
			return false;
		}

		return this.#state.sharedDocsHasNextPageByParent[this.#sharedKey(collectionId, parentId)] === true;
	}

	// Whether the branch has actually been read. The favorites block asks it to tell an empty branch
	// (a valid answer) from a branch whose read failed.
	isSharedBranchHydrated(collectionId: number, parentId: number): boolean
	{
		return this.#state.sharedDocsHydratedByParent[this.#sharedKey(collectionId, parentId)] === true;
	}

	toggleSharedDocExpanded(doc: SidebarDocument): void
	{
		const docId = Number(doc?.id);
		if (!Number.isFinite(docId) || docId <= 0)
		{
			return;
		}

		const isNextExpanded = !this.#state.expandedDocs[docId];
		this.#state.expandedDocs[docId] = isNextExpanded;
		if (isNextExpanded)
		{
			void this.prefetchSharedChildren(doc);
		}

		// Closing keeps the descendants' expanded flags, as in the regular tree: both share one namespace.
	}

	// Taken before a read of the section goes out and handed back with its answer, see applySharedBranches().
	sharedReadToken(): number
	{
		return this.#state.sharedStaleToken;
	}

	// The remembered open branches of the section, rows and open flags in one block: a flag set without its
	// rows would draw a loader, and the serial refill below would read the branch again. A branch read
	// meanwhile is as fresh as this one and is kept. An answer older than an invalidation is laid in all the
	// same, but not as read: the re-read of the section the invalidation asked for reads it again.
	applySharedBranches(
		branches: { [key: string]: { documents: SidebarDocument[], nextCursor: Object | null } },
		isClosed: (docId: number) => boolean = () => false,
		readToken: number | null = null,
	): void
	{
		const fresh = readToken === null || readToken === this.#state.sharedStaleToken;
		const arrived = [];
		for (const [key, page] of Object.entries(branches ?? {}))
		{
			const place = parseSharedKey(key);
			if (place === null || place.parentId === null || !Array.isArray(page?.documents))
			{
				continue;
			}

			if (this.#state.sharedDocsHydratedByParent[key] !== true)
			{
				this.#state.sharedDocsByParent[key] = sortDocuments(page.documents);
				this.#state.sharedDocsCursorByParent[key] = page.nextCursor ?? null;
				this.#state.sharedDocsHasNextPageByParent[key] = Boolean(page.nextCursor);
				this.#state.sharedDocsHydratedByParent[key] = fresh;
				arrived.push(...page.documents);
			}

			if (!isClosed(place.parentId))
			{
				this.#state.expandedDocs[place.parentId] = true;
			}
		}
		this.#takeNotifyStates(arrived);
	}

	// Hover/expand entry point — one request per branch, then served from the namespace.
	async prefetchSharedChildren(doc: SidebarDocument): Promise<void>
	{
		const collectionId = Number(doc?.collectionId);
		const parentId = Number(doc?.id);
		if (
			!Number.isFinite(collectionId) || collectionId <= 0
			|| !Number.isFinite(parentId) || parentId <= 0
		)
		{
			return;
		}

		if (this.#state.sharedDocsHydratedByParent[this.#sharedKey(collectionId, parentId)] === true)
		{
			return;
		}

		await this.loadSharedChildren(collectionId, parentId, false);
	}

	async loadMoreSharedChildren(doc: SidebarDocument): Promise<void>
	{
		const collectionId = Number(doc?.collectionId);
		const parentId = Number(doc?.id);
		if (
			!Number.isFinite(collectionId) || collectionId <= 0
			|| !Number.isFinite(parentId) || parentId <= 0
		)
		{
			return;
		}

		const key = this.#sharedKey(collectionId, parentId);
		if (
			this.#state.sharedDocsLoadingByParent[key] === true
			|| this.#state.sharedDocsHasNextPageByParent[key] !== true
		)
		{
			return;
		}

		await this.loadSharedChildren(collectionId, parentId, true);
	}

	async loadSharedChildren(collectionId: number, parentId: number, append: boolean = false): Promise<void>
	{
		const key = this.#sharedKey(collectionId, parentId);
		// Coalesce concurrent first loads (hover + expand fire together on a click).
		if (!append && this.#state.sharedDocsRequestByParent[key])
		{
			await this.#state.sharedDocsRequestByParent[key];

			return;
		}

		const request = this.#loadSharedChildrenRequest(collectionId, parentId, append, key);
		if (append)
		{
			await request;

			return;
		}

		this.#state.sharedDocsRequestByParent[key] = request;
		try
		{
			await request;
		}
		finally
		{
			if (this.#state.sharedDocsRequestByParent[key] === request)
			{
				delete this.#state.sharedDocsRequestByParent[key];
			}
		}
	}

	async #loadSharedChildrenRequest(
		collectionId: number,
		parentId: number,
		append: boolean,
		key: string,
	): Promise<void>
	{
		this.#state.sharedDocsLoadingByParent[key] = true;
		try
		{
			// One page, one request: the server never answers an empty page with a live cursor.
			const cursor = append ? (this.#state.sharedDocsCursorByParent[key] || null) : null;
			const response = await this.#api.listAccessibleChildren(collectionId, parentId, {
				limit: PAGE_SIZE,
				cursor,
			});
			const merged = append
				? this.#mergeSharedDocs(this.#state.sharedDocsByParent[key] || [], response.items)
				: response.items
			;
			this.#state.sharedDocsByParent[key] = sortDocuments(merged);
			this.#state.sharedDocsCursorByParent[key] = response.nextCursor || null;
			this.#state.sharedDocsHasNextPageByParent[key] = response.hasNextPage;
			this.#state.sharedDocsHydratedByParent[key] = true;
			this.#takeNotifyStates(response.items);

			// Detached on purpose: the branch is filled and must stop showing a spinner, its expanded
			// descendants refill behind it.
			void this.#refetchExpandedBranches(this.#state.sharedDocsByParent[key]);
		}
		catch (error)
		{
			this.#setError(
				error?.message || 'Accessible children loading failed',
				() => this.loadSharedChildren(collectionId, parentId, append),
				error,
			);
		}
		finally
		{
			this.#state.sharedDocsLoadingByParent[key] = false;
		}
	}

	// A branch that stays expanded across a section reload (pull cascade) must fill itself again:
	// the reload drops every nested branch, and without this the user would stare at an empty
	// disclosure until hovering it. Recursion happens naturally — each restored level restores its
	// own expanded children.
	//
	// One branch at a time: a wide expanded tree would otherwise put every branch on the wire at
	// once on every cascade, and each of those requests can itself walk several server pages.
	async #refetchExpandedBranches(docs: SidebarDocument[]): Promise<void>
	{
		for (const doc of docs)
		{
			if (this.#state.expandedDocs[Number(doc?.id)] === true)
			{
				// eslint-disable-next-line no-await-in-loop
				await this.prefetchSharedChildren(doc);
			}
		}
	}

	#mergeSharedDocs(current: SidebarDocument[], incoming: SidebarDocument[]): SidebarDocument[]
	{
		const merged = [...current];
		for (const doc of incoming)
		{
			const index = merged.findIndex((item) => Number(item.id) === Number(doc.id));
			if (index >= 0)
			{
				merged[index] = { ...merged[index], ...doc };

				continue;
			}

			merged.push(doc);
		}

		return merged;
	}

	async toggleSharedSection(): Promise<void>
	{
		const nextExpanded = !this.#state.sharedSectionExpanded.value;
		this.#state.sharedSectionExpanded.value = nextExpanded;
		if (nextExpanded)
		{
			// Before the lazy load: what a push marked is read first, and the load joins those reads.
			this.#onSectionOpen(RefreshKey.SHARED);
			await this.ensureSharedLoaded();
		}
	}

	// The re-read of the section a push asked for: only a page already on screen and out of date.
	async reloadStaleSharedSection(): Promise<void>
	{
		if (!this.#state.sharedHydrated.value || !this.#state.sharedStale.value)
		{
			return;
		}

		await this.loadSharedTree(false);
	}

	// Lazy entry point: the first expand (or the next expand after a pull marked the set stale)
	// triggers the API-03 request; a collapsed section never touches the network.
	async ensureSharedLoaded(): Promise<void>
	{
		if (this.#state.sharedHydrated.value && !this.#state.sharedStale.value)
		{
			return;
		}

		await this.loadSharedTree(false);
	}

	async loadMoreSharedTree(): Promise<void>
	{
		if (
			this.#state.sharedLoading.value
			|| !this.#state.sharedHasNextPage.value
			|| this.#state.sharedCursor.value === null
		)
		{
			return;
		}

		await this.loadSharedTree(true);
	}

	async loadSharedTree(append: boolean = false): Promise<void>
	{
		// Coalesce concurrent (re)loads — this is what keeps a double-delivered documentAccessCascade
		// (personal channel path 1 + path 2) from firing two overlapping refetches.
		while (!append && this.#state.sharedRequest)
		{
			await this.#state.sharedRequest;
			if (!this.#state.sharedStale.value)
			{
				return;
			}

			// Still stale: the read we waited on had already started when the invalidation landed, so
			// its result is out of date. Loop instead of falling through — with several callers parked
			// here they would otherwise each start a read of their own; this way the first one to wake
			// issues it and the rest park on that one.
		}

		const request = this.#loadSharedTreeRequest(append);
		if (append)
		{
			await request;

			return;
		}

		this.#state.sharedRequest = request;
		try
		{
			await request;
		}
		finally
		{
			if (this.#state.sharedRequest === request)
			{
				this.#state.sharedRequest = null;
			}
		}
	}

	async #loadSharedTreeRequest(append: boolean): Promise<void>
	{
		this.#state.sharedLoading.value = true;
		// Snapshotted before the request goes out: an invalidation that lands while it is in flight
		// makes the response obsolete on arrival, and clearing the flag then would swallow the cascade
		// for good.
		const staleToken = this.#state.sharedStaleToken;
		if (!append)
		{
			this.#sharedPageGeneration++;
		}
		const generation = this.#sharedPageGeneration;
		// A first page read meanwhile has replaced the list and its cursor. A next page read past the old
		// cursor would skip the rows a new grant pushed over the page boundary and put the old cursor back,
		// so its answer is dropped: the fresh list offers its own next page.
		const isSuperseded = () => generation !== this.#sharedPageGeneration;
		try
		{
			// One page, one request: the server never answers an empty page with a live cursor.
			const afterCursor = append ? this.#state.sharedCursor.value : null;
			const response = await this.#api.listAccessibleTree({ limit: PAGE_SIZE, afterCursor });
			if (isSuperseded())
			{
				return;
			}

			this.#hydrateAccessibleTree(response, append);
			this.#takeUnread(response, append);
			this.#state.sharedCursor.value = response.nextCursor || null;
			this.#state.sharedHasNextPage.value = this.#state.sharedCursor.value !== null;
			this.#state.sharedHydrated.value = true;
			// Only when nothing invalidated the section meanwhile: a pull cascade that lands during
			// the read must keep the set stale, so the next expand refetches it.
			if (this.#state.sharedStaleToken === staleToken)
			{
				this.#state.sharedStale.value = false;
			}
			this.#takeNotifyStates(response.documents);
		}
		catch (error)
		{
			if (!isSuperseded())
			{
				this.#setError(
					error?.message || 'Accessible tree loading failed',
					() => this.loadSharedTree(append),
					error,
				);
			}
		}
		finally
		{
			// The read that superseded this one owns the flag now.
			if (!isSuperseded())
			{
				this.#state.sharedLoading.value = false;
			}
		}
	}

	// The page arrives ordered by grant date and must not be re-sorted. Branches are kept: the
	// favorites block reads them from the same namespace.
	#hydrateAccessibleTree(response: Object, append: boolean): void
	{
		const documents = Array.isArray(response?.documents) ? response.documents : [];
		const current = append ? this.#state.sharedRootDocs.value : [];

		this.#state.sharedRootDocs.value = this.#mergeSharedDocs(current, documents);
		if (!append)
		{
			this.#sharedRowsChangedAt = this.#tick();
		}

		// One serial chain over the rows that stand open, not one per row: a cascade on a wide tree
		// would otherwise put the whole section on the wire at once.
		void this.#refetchExpandedBranches(this.#state.sharedRootDocs.value);
	}

	// The count of new rows belongs to the first page; a flagged row on any page says the server knows
	// about new rows at all.
	#takeUnread(response: Object, append: boolean): void
	{
		if (!append && Type.isPlainObject(response?.unread))
		{
			this.setSharedUnreadCount(response.unread.count, response.unread.cap);
			this.#state.sharedUnreadKnown.value = true;
		}

		const documents = Array.isArray(response?.documents) ? response.documents : [];
		if (documents.some((doc) => doc?.isUnread === true))
		{
			this.#state.sharedUnreadKnown.value = true;
		}
	}

	// A count above zero is the server's word that new rows are there, even before the list is read: the "..."
	// of a collapsed section offers to take its dot away.
	setSharedUnreadCount(count: mixed, cap: mixed = 0): void
	{
		this.#sharedCountChangedAt = this.#tick();
		this.#state.sharedUnreadCount.value = Math.max(0, Number(count) || 0);
		this.#state.sharedUnreadCountCap.value = Math.max(0, Number(cap) || 0);
		if (this.#state.sharedUnreadCount.value > 0)
		{
			this.#state.sharedUnreadKnown.value = true;
		}
	}

	// No count from the server leaves the emptiness of the section unknown, which is not the same as zero.
	setSharedCount(count: mixed, cap: mixed = 0): void
	{
		if (count === null || count === undefined)
		{
			this.#state.sharedCount.value = 0;
			this.#state.sharedCountCap.value = 0;
			this.#state.sharedCountKnown.value = false;

			return;
		}

		this.#state.sharedCount.value = Math.max(0, Number(count) || 0);
		this.#state.sharedCountCap.value = Math.max(0, Number(cap) || 0);
		this.#state.sharedCountKnown.value = true;
	}

	// The article was opened in this tab. At the cap the real number is unknown, so it is left for the
	// server to correct.
	markSharedOpened(docId: number): void
	{
		const id = Number(docId);
		const roots = this.#state.sharedRootDocs.value;
		if (!roots.some((doc) => Number(doc.id) === id && doc.isUnread === true))
		{
			return;
		}

		this.#state.sharedRootDocs.value = roots.map((doc) => (
			Number(doc.id) === id ? { ...doc, isUnread: false } : doc
		));
		this.#sharedRowChangedAt.set(id, this.#tick());

		const count = this.#state.sharedUnreadCount.value;
		if (count > 0 && count < this.#state.sharedUnreadCountCap.value)
		{
			this.#state.sharedUnreadCount.value = count - 1;
			this.#sharedCountChangedAt = this.#tick();
		}
	}

	async markAllSharedSeen(): Promise<void>
	{
		const cleared = new Set();
		this.#state.sharedRootDocs.value = this.#state.sharedRootDocs.value.map((doc) => {
			if (doc.isUnread !== true)
			{
				return doc;
			}
			cleared.add(Number(doc.id));

			return { ...doc, isUnread: false };
		});
		const count = this.#state.sharedUnreadCount.value;
		this.#state.sharedUnreadCount.value = 0;
		const clearedAt = this.#tick();

		try
		{
			await this.#api.markAllSharedSeen();
		}
		catch (error)
		{
			// The dots and the count come back where nothing newer was told meanwhile: there its word stays.
			if (this.#sharedRowsChangedAt < clearedAt)
			{
				this.#state.sharedRootDocs.value = this.#state.sharedRootDocs.value.map((doc) => {
					const id = Number(doc.id);
					const untouched = (this.#sharedRowChangedAt.get(id) ?? 0) < clearedAt;

					return cleared.has(id) && untouched && doc.isUnread !== true ? { ...doc, isUnread: true } : doc;
				});
			}
			if (this.#sharedCountChangedAt < clearedAt)
			{
				this.#state.sharedUnreadCount.value = count;
			}
			this.#notify(this.#messages.sharedMarkAllFailed || error?.message || '');
		}
	}

	#tick(): number
	{
		this.#sharedUnreadClock++;

		return this.#sharedUnreadClock;
	}

	// Personal push: the new count and the rows that changed state. The list is not read for it.
	applySharedUnreadChange(params: Object): void
	{
		this.setSharedUnreadCount(params?.count, params?.cap);
		this.#state.sharedUnreadKnown.value = true;

		// "Mark all as seen" on another page of the reader: no row of the section stays new.
		if (params?.allRead === true)
		{
			this.#state.sharedRootDocs.value = this.#state.sharedRootDocs.value.map((doc) => (
				doc.isUnread === true ? { ...doc, isUnread: false } : doc
			));
			this.#sharedRowsChangedAt = this.#tick();

			return;
		}

		const read = this.#idSet(params?.read);
		const unread = this.#idSet(params?.unread);
		if (read.size === 0 && unread.size === 0)
		{
			return;
		}
		const changedAt = this.#tick();
		for (const id of [...read, ...unread])
		{
			this.#sharedRowChangedAt.set(id, changedAt);
		}

		this.#state.sharedRootDocs.value = this.#state.sharedRootDocs.value.map((doc) => {
			const id = Number(doc.id);
			if (unread.has(id))
			{
				return doc.isUnread === true ? doc : { ...doc, isUnread: true };
			}

			if (read.has(id))
			{
				return doc.isUnread === true ? { ...doc, isUnread: false } : doc;
			}

			return doc;
		});
	}

	#idSet(ids: mixed): Set<number>
	{
		const set = new Set();
		for (const rawId of (Array.isArray(ids) ? ids : []))
		{
			const id = Number(rawId);
			if (Number.isInteger(id) && id > 0)
			{
				set.add(id);
			}
		}

		return set;
	}

	// Pull cascade of a document-level ACL change. Arrives on the personal
	// channel (the receiver has no collection VIEW, so no NOTE_COLLECTION_* watch). A collapsed
	// section only marks itself stale - the refetch is deferred to the next expand (lazy). Both
	// the documentIds and requestRefetch shapes reload just the section, never the whole sidebar:
	// API-03 is a single flat-paginated endpoint, so a surgical per-branch refetch is not possible.
	// Returns whether the cascade concerns the section, i.e. whether favorites need a re-read too.
	applyDocumentAccessCascade(params: Object): boolean
	{
		if (!params || typeof params !== 'object')
		{
			return false;
		}

		const collectionId = Number(params.collectionId);
		if (!Number.isFinite(collectionId) || collectionId <= 0)
		{
			return false;
		}

		// Document grants inside a base the user can view cannot change this section, and the cascade
		// is also broadcast to every viewer of the base.
		if (this.#viewsCollection(collectionId))
		{
			return false;
		}

		// A grant narrowed on an ancestor takes its descendants out of the tree while the ancestor
		// itself stays a branch root, so the nested branches must be re-read, not just the page.
		this.#invalidateSection(true);

		return true;
	}

	// Bases beyond the loaded pages read as not viewable: at worst an extra re-read.
	#viewsCollection(collectionId: number): boolean
	{
		const collections = this.#state.collections.value || [];

		return collections.some((collection) => Number(collection.id) === collectionId);
	}

	// Tree events that arrive on the personal channel carry sharedScope and are applied in place,
	// exactly like the collection tree applies its own pull events - a rename or a new child must
	// not cost a section reload. Only changes that can move a branch ROOT in or out of the
	// accessible set fall back to a refetch: roots are derived server-side (a granted node whose
	// parent is outside the set), so no local patch can place them correctly.
	// A push names only what changed: a rename carries no emoji, an emoji change carries no title.
	applySharedDocumentUpdate(params: Object): boolean
	{
		const documentId = Number(params?.documentId);
		if (!Number.isFinite(documentId) || documentId <= 0)
		{
			return false;
		}

		const patch = {};
		if (Type.isStringFilled(params.title))
		{
			patch.title = params.title;
		}

		if ('emoji' in params)
		{
			patch.emoji = Type.isStringFilled(params.emoji) ? params.emoji : null;
		}

		if (Object.keys(patch).length === 0)
		{
			return false;
		}

		// Top-level rows and branches alike; neither field affects ordering, so nothing is re-sorted.
		const patched = this.#patchSharedDocument(documentId, patch);
		// A grant recipient learns of the change on this channel only, the row of his favorites included.
		const favoriteChanged = this.#patchFavorite('document', documentId, patch);

		return patched || favoriteChanged;
	}

	// The bell states come with the rows themselves, so a row is drawn with its bell at once. A state
	// already known is kept: it may be a toggle newer than the page that brings the row.
	#takeNotifyStates(documents: SidebarDocument[]): void
	{
		if (!this.#isNotifyEnabled() || !Array.isArray(documents))
		{
			return;
		}

		for (const doc of documents)
		{
			const key = String(Number(doc?.id));
			if (Type.isPlainObject(doc?.notify) && this.#state.favoritesCoverage[key] === undefined)
			{
				this.#state.favoritesCoverage[key] = doc.notify;
			}
		}
	}

	// documentCreate / documentRestore: a node appears inside an already granted subtree. A node created
	// next to a sibling (a copy under its original) moves the rows below it, and their places come along -
	// or, too many to name, requestRefetch says the branch has to be read again.
	applySharedDocumentUpsert(params: Object): boolean
	{
		const documentId = Number(params?.documentId);
		const collectionId = Number(params?.collectionId);
		if (
			!Number.isFinite(documentId) || documentId <= 0
			|| !Number.isFinite(collectionId) || collectionId <= 0
		)
		{
			return false;
		}

		if (params?.requestRefetch === true)
		{
			this.#invalidateSection(true);

			return true;
		}

		this.#applySharedPositions(params?.affectedPositions);

		const parentId = params?.parentId == null ? null : Number(params.parentId);
		if (parentId === null || !Number.isFinite(parentId) || parentId <= 0)
		{
			this.#invalidateSection();

			return true;
		}

		// The parent's disclosure must appear even when its branch has never been opened.
		this.#patchSharedDocument(parentId, { hasChildren: true });

		const key = this.#sharedKey(collectionId, parentId);
		if (this.#state.sharedDocsHydratedByParent[key] !== true)
		{
			// Branch not opened yet — the fetch happens on expand, the disclosure above is enough.
			return true;
		}

		const bucket = this.#state.sharedDocsByParent[key] || [];
		const node = {
			id: documentId,
			collectionId,
			parentId,
			position: Number.isFinite(Number(params?.position)) ? Number(params.position) : 0,
			title: typeof params?.title === 'string' ? params.title : '',
			emoji: Type.isStringFilled(params?.emoji) ? params.emoji : null,
			hasChildren: params?.hasChildren === true,
		};
		const index = bucket.findIndex((item) => Number(item.id) === documentId);
		const merged = [...bucket];
		if (index >= 0)
		{
			merged[index] = { ...merged[index], ...node };
		}
		else
		{
			merged.push(node);
		}
		this.#state.sharedDocsByParent[key] = sortDocuments(merged);

		return true;
	}

	// documentArchive / documentDelete / collectionArchive / collectionDelete: the ids leave the
	// accessible tree. The payload carries whole subtrees, so descendants arrive with their root.
	applySharedDocumentRemoval(params: Object): boolean
	{
		const collectionId = Number(params?.collectionId);
		if (!Number.isFinite(collectionId) || collectionId <= 0)
		{
			return false;
		}

		if (params?.requestRefetch === true)
		{
			// Too many ids to name, so what left the tree is unknown: the nested branches are as
			// suspect as the page.
			this.#invalidateSection(true);

			return true;
		}

		const documentIds = Array.isArray(params?.documentIds) ? params.documentIds : [];
		if (documentIds.length === 0)
		{
			return false;
		}

		const orphanedParents = new Set();
		let removed = false;

		for (const rawId of documentIds)
		{
			const documentId = Number(rawId);
			if (!Number.isFinite(documentId) || documentId <= 0)
			{
				continue;
			}

			const roots = this.#state.sharedRootDocs.value;
			if (roots.some((doc) => Number(doc.id) === documentId))
			{
				this.#state.sharedRootDocs.value = roots.filter((doc) => Number(doc.id) !== documentId);
				removed = true;
			}

			for (const [key, docs] of Object.entries(this.#state.sharedDocsByParent))
			{
				const index = docs.findIndex((doc) => Number(doc.id) === documentId);
				if (index < 0)
				{
					continue;
				}

				const parentId = docs[index].parentId == null ? null : Number(docs[index].parentId);
				this.#state.sharedDocsByParent[key] = docs.filter((doc) => Number(doc.id) !== documentId);
				removed = true;
				if (parentId !== null && parentId > 0)
				{
					orphanedParents.add(parentId);
				}
			}

			// The removed node may have parented a hydrated branch — drop it so a later expand of a
			// restored node does not render children swept together with it.
			this.#dropSharedBranch(collectionId, documentId);
			delete this.#state.expandedDocs[documentId];
		}

		// A parent that just lost its last visible child must lose its disclosure too.
		for (const parentId of orphanedParents)
		{
			const key = this.#sharedKey(collectionId, parentId);
			if ((this.#state.sharedDocsByParent[key] || []).length === 0)
			{
				this.#patchSharedDocument(parentId, { hasChildren: false });
			}
		}

		return removed;
	}

	// A base came back out of the bin, bringing documents back into the accessible tree. Which ones
	// is not something a local patch can decide - a document thrown away before the base stayed in
	// the bin - so the section is re-read, nested branches included.
	applySharedCollectionRestore(params: Object): boolean
	{
		const collectionId = Number(params?.collectionId);
		if (!Number.isFinite(collectionId) || collectionId <= 0)
		{
			return false;
		}

		this.#invalidateSection(true);

		return true;
	}

	// The base was removed for good. No ids travel with that push - the base is the whole address -
	// so its top-level documents and every branch hydrated under it go at once.
	applySharedCollectionDropped(params: Object): boolean
	{
		const collectionId = Number(params?.collectionId);
		if (!Number.isFinite(collectionId) || collectionId <= 0)
		{
			return false;
		}

		let dropped = false;
		for (const key of Object.keys(this.#state.sharedDocsByParent))
		{
			const coordinates = parseSharedKey(key);
			if (coordinates === null || coordinates.collectionId !== collectionId)
			{
				continue;
			}

			for (const doc of this.#state.sharedDocsByParent[key])
			{
				delete this.#state.expandedDocs[Number(doc.id)];
			}

			this.#dropSharedBranch(collectionId, coordinates.parentId);
			dropped = true;
		}

		const roots = this.#state.sharedRootDocs.value;
		const nextRoots = roots.filter((doc) => Number(doc.collectionId) !== collectionId);
		if (nextRoots.length !== roots.length)
		{
			this.#state.sharedRootDocs.value = nextRoots;
			dropped = true;
		}

		return dropped;
	}

	#applySharedPositions(entries: mixed): void
	{
		if (!Array.isArray(entries) || entries.length === 0)
		{
			return;
		}

		const positionById = new Map();
		for (const entry of entries)
		{
			const id = Number(entry?.id);
			const position = Number(entry?.position);
			if (Number.isInteger(id) && id > 0 && Number.isFinite(position))
			{
				positionById.set(id, position);
			}
		}

		for (const [key, docs] of Object.entries(this.#state.sharedDocsByParent))
		{
			if (!docs.some((doc) => positionById.has(Number(doc.id))))
			{
				continue;
			}

			this.#state.sharedDocsByParent[key] = sortDocuments(docs.map((doc) => (
				positionById.has(Number(doc.id)) ? { ...doc, position: positionById.get(Number(doc.id)) } : doc
			)));
		}
	}

	// A document may be both a top-level row and inside a branch, so both are patched.
	#patchSharedDocument(documentId: number, patch: Object): boolean
	{
		let patched = false;
		const roots = this.#state.sharedRootDocs.value;
		if (roots.some((doc) => Number(doc.id) === documentId))
		{
			this.#state.sharedRootDocs.value = roots.map(
				(doc) => (Number(doc.id) === documentId ? { ...doc, ...patch } : doc),
			);
			patched = true;
		}

		for (const docs of Object.values(this.#state.sharedDocsByParent))
		{
			const index = docs.findIndex((doc) => Number(doc.id) === documentId);
			if (index >= 0)
			{
				docs[index] = { ...docs[index], ...patch };
				patched = true;
			}
		}

		return patched;
	}

	#dropSharedBranch(collectionId: number, parentId: number | null): void
	{
		const key = this.#sharedKey(collectionId, parentId);
		delete this.#state.sharedDocsByParent[key];
		delete this.#state.sharedDocsHydratedByParent[key];
		delete this.#state.sharedDocsHasNextPageByParent[key];
		delete this.#state.sharedDocsCursorByParent[key];
	}

	// `staleNested` is for the events that can change what a branch HOLDS rather than merely add a
	// root: those have to reach the nested branches too, and the page alone never does.
	#invalidateSection(staleNested: boolean = false): void
	{
		this.markSharedStale();
		// Before the page, and regardless of whether this section is on screen: the marks are what make
		// the nested branches re-read at all (see #staleNestedBranches), and they are drawn elsewhere too.
		if (staleNested)
		{
			this.#staleNestedBranches();
		}

		// A collapsed or never hydrated section is read on the next expand (lazy).
		this.#markStale(RefreshKey.SHARED);
	}

	// An access change lands on a subtree, not on a page: a descendant can lose the grant
	// it was held by while its parent keeps one of its own. The page re-reads branch ROOTS and drops
	// only the branches it re-reads, so every nested branch stayed hydrated and kept showing a child
	// whose access had just been taken away - here, and in the favorites block, which draws its
	// branches out of this very namespace.
	//
	// Rows are deliberately left in place: what is on screen holds until its replacement arrives, so
	// a branch that is still granted does not blink. Only the hydration marks go - and they are what
	// makes the readers actually go back to the server, because the branch loader is a prefetch and
	// returns at once on a branch it believes it already holds.
	#staleNestedBranches(): void
	{
		const branches = [];
		for (const key of Object.keys(this.#state.sharedDocsHydratedByParent))
		{
			const coordinates = parseSharedKey(key);
			// Root branches belong to the page and are re-read by it.
			if (coordinates === null || coordinates.parentId === null)
			{
				continue;
			}

			delete this.#state.sharedDocsHydratedByParent[key];
			branches.push(coordinates);
		}

		if (branches.length > 0)
		{
			this.#onBranchesDropped(branches);
		}
	}

	markSharedStale(): void
	{
		this.#state.sharedStale.value = true;
		this.#state.sharedStaleToken++;
	}
}
