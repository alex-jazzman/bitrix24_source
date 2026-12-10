import { Type } from 'main.core';
import { PAGE_SIZE } from '../shared/constants';
import type { Collection, GlobalPermissions } from '../../../type';
import type { SidebarApi } from '../../../services/sidebar-api';

export class SidebarCollectionActions
{
	#api: SidebarApi;
	#state;
	#setError: (message: string, retry?: () => Promise<unknown>, error?: unknown) => void;
	#setGlobalPermissions: (permissions: GlobalPermissions) => void;
	#removeBranch: (collectionId: number, parentId: number | null) => void;
	#refreshCollectionWatches: () => void;
	#patchFavorite: (entityType: string, entityId: number, fields: { title?: mixed, emoji?: mixed }) => boolean;
	#markListStale: () => void;
	#markAccessStale: (collectionId: number) => void;

	constructor({
		api,
		state,
		setError,
		setGlobalPermissions,
		removeBranch,
		refreshCollectionWatches,
		patchFavorite = () => false,
		markListStale = null,
		markAccessStale = null,
	}: {
		api: SidebarApi,
		state: Object,
		setError: (message: string, retry?: () => Promise<unknown>, error?: unknown) => void,
		setGlobalPermissions: (permissions: GlobalPermissions) => void,
		removeBranch: (collectionId: number, parentId: number | null) => void,
		refreshCollectionWatches?: () => void,
		patchFavorite?: (entityType: string, entityId: number, fields: { title?: mixed, emoji?: mixed }) => boolean,
		markListStale?: () => void,
		markAccessStale?: (collectionId: number) => void,
	})
	{
		this.#api = api;
		this.#state = state;
		this.#setError = setError;
		this.#setGlobalPermissions = setGlobalPermissions;
		this.#removeBranch = removeBranch;
		this.#patchFavorite = patchFavorite;
		this.#refreshCollectionWatches = typeof refreshCollectionWatches === 'function' ? refreshCollectionWatches : () => {};
		// Every push that changes which bases the reader has asks for one re-read of the list, through the
		// refresh coordinator of the store: a base shared with him arrives as its creation and then as the
		// change of its access, and both are answered by the same read.
		this.#markListStale = Type.isFunction(markListStale) ? markListStale : () => this.reloadCollectionList();
		// The rights of a base are read the same way, one key per base.
		this.#markAccessStale = Type.isFunction(markAccessStale)
			? markAccessStale
			: (collectionId) => {
				this.refreshCollectionAccess(collectionId).catch((error) => {
					console.error('[NOTE PULL SIDEBAR] capability refresh failed', collectionId, error);
				});
			}
		;
	}

	insertCollectionLocal(collection: mixed): Collection | null
	{
		if (!collection)
		{
			return null;
		}

		const normalizedId = Number(collection.id);
		if (!Number.isFinite(normalizedId) || normalizedId <= 0)
		{
			return null;
		}

		const nextItem = {
			...collection,
			id: normalizedId,
			name: String(collection.name || ''),
			position: Number.isFinite(Number(collection.position)) ? Number(collection.position) : 0,
		};

		this.#state.collections.value = this.#mergeCollections(
			this.#state.collections.value,
			[nextItem],
		);

		return nextItem;
	}

	#sortCollections(items: Array<Object>): Array<Object>
	{
		return [...items].sort((a, b) => {
			const leftPos = Number(a?.position || 0);
			const rightPos = Number(b?.position || 0);
			if (leftPos !== rightPos)
			{
				return rightPos - leftPos;
			}

			return Number(b?.id || 0) - Number(a?.id || 0);
		});
	}

	#mergeCollections(base: Array<Object>, incoming: Array<Object>): Array<Object>
	{
		const byId = new Map();
		for (const item of base)
		{
			const id = Number(item?.id);
			if (Number.isInteger(id) && id > 0)
			{
				byId.set(id, item);
			}
		}
		for (const item of incoming)
		{
			const id = Number(item?.id);
			if (!Number.isInteger(id) || id <= 0)
			{
				continue;
			}
			byId.set(id, byId.has(id) ? { ...byId.get(id), ...item } : item);
		}

		return this.#sortCollections([...byId.values()]);
	}

	updateCollectionLocal(collectionId: number, patch: Object = {}): boolean
	{
		const normalizedId = Number(collectionId);
		if (!Number.isFinite(normalizedId) || normalizedId <= 0)
		{
			return false;
		}

		const index = this.#state.collections.value.findIndex((item) => Number(item.id) === normalizedId);
		if (index >= 0)
		{
			const next = [...this.#state.collections.value];
			next[index] = { ...next[index], ...patch };
			this.#state.collections.value = next;
		}

		// A favorite base may be absent from the loaded pages. The row of the favorites block keeps its own copy of the name and the emoji (see patchFavorite).
		const favoriteFields = { title: patch.name };
		if ('emoji' in patch)
		{
			favoriteFields.emoji = patch.emoji;
		}
		const patchedFavorite = this.#patchFavorite('collection', normalizedId, favoriteFields);

		return index >= 0 || patchedFavorite;
	}

	// The global copy flagged granteesNotified has been answered by personalCollectionCreate already, or
	// the base is not the reader's to see. Without the flag it is the only signal there is.
	applyCollectionCreate(params: Object): void
	{
		if (params?.granteesNotified === true)
		{
			return;
		}

		this.#markListStale();
	}

	applyPersonalCollectionCreate(): void
	{
		this.#markListStale();
	}

	applyCollectionDelete(params: Object): boolean
	{
		if (!params)
		{
			return false;
		}

		const collectionId = Number(params.collectionId);
		if (!Number.isInteger(collectionId) || collectionId <= 0)
		{
			return false;
		}

		return this.removeCollectionLocal(collectionId);
	}

	applyCollectionArchive(params: Object): boolean
	{
		if (!params)
		{
			return false;
		}

		const collectionId = Number(params.collectionId);
		if (!Number.isInteger(collectionId) || collectionId <= 0)
		{
			return false;
		}

		// Archived collection lives on under /note/archive/ — lazy-refetch when user opens that view.
		return this.removeCollectionLocal(collectionId);
	}

	applyCollectionRestore(params: Object): Collection | null
	{
		if (!params)
		{
			return null;
		}

		const collectionId = Number(params.collectionId);
		if (!Number.isInteger(collectionId) || collectionId <= 0)
		{
			return null;
		}

		const inserted = this.insertCollectionLocal({
			id: collectionId,
			name: typeof params.name === 'string' ? params.name : '',
			position: Number.isFinite(Number(params.position)) ? Number(params.position) : 0,
			policyLevel: Number.isFinite(Number(params.policyLevel)) ? Number(params.policyLevel) : 0,
			emoji: Type.isStringFilled(params.emoji) ? params.emoji : null,
		});

		if (inserted)
		{
			this.#refreshCollectionWatches();
		}

		return inserted;
	}

	// The base came back out of the bin. The same command arrives twice: the global payload names the
	// base, the collection one names the documents that came back with it. Only the first is this
	// method's business, and it is the only one carrying a name.
	applyCollectionRestoreFromBin(params: Object): Collection | null
	{
		if (!params || !Type.isString(params.name))
		{
			return null;
		}

		if (params.isArchived === true)
		{
			// An archived base comes back to /note/archive/, not to the list.
			return null;
		}

		return this.applyCollectionRestore(params);
	}

	// The base is gone for good. It already left the list when it went to the bin, but a client that
	// was not listening then still shows it, so the removal is repeated rather than assumed.
	applyCollectionHardDelete(params: Object): boolean
	{
		return this.applyCollectionDelete(params);
	}

	applyCollectionCapabilities(params: Object): void
	{
		const collectionId = Number(params?.collectionId);
		if (!Number.isInteger(collectionId) || collectionId <= 0)
		{
			return;
		}

		this.#markAccessStale(collectionId);
	}

	applyCollectionListInvalidated(): void
	{
		this.#markListStale();
	}

	patchCollectionCapabilities(
		collectionId: number,
		capabilities: { level?: string, policyLevel?: string, canEditCollection?: boolean, canManagePermissions?: boolean },
	): boolean
	{
		const normalizedId = Number(collectionId);
		if (!Number.isInteger(normalizedId) || normalizedId <= 0)
		{
			return false;
		}

		const patch = {};
		if (typeof capabilities.policyLevel === 'string')
		{
			patch.policyLevel = capabilities.policyLevel;
		}
		if (typeof capabilities.canEditCollection === 'boolean')
		{
			patch.canEditCollection = capabilities.canEditCollection;
		}
		if (typeof capabilities.canManagePermissions === 'boolean')
		{
			patch.canManagePermissions = capabilities.canManagePermissions;
		}

		if (Object.keys(patch).length === 0)
		{
			return false;
		}

		return this.updateCollectionLocal(normalizedId, patch);
	}

	// The re-read a push asked for: the rights of the reader on the base as they are now. A failed read
	// throws, so the push stays unanswered and is read again.
	async refreshCollectionAccess(collectionId: number): Promise<void>
	{
		const access = await this.#api.getMyCollectionAccess(collectionId);
		if (!access)
		{
			return;
		}

		if (access.level === 'none')
		{
			// Lost-access path: collection drops out of the sidebar; /shared/ takes over via list-invalidation.
			this.removeCollectionLocal(collectionId);

			return;
		}

		this.patchCollectionCapabilities(collectionId, {
			policyLevel: access.policyLevel,
			canEditCollection: access.canEditCollection,
			canManagePermissions: access.canManagePermissions,
		});
	}

	// The re-read a push asked for: the first page again, and the pull tags of what it brought.
	async reloadCollectionList(): Promise<void>
	{
		await this.loadCollections(false);
		this.#refreshCollectionWatches();
	}

	applyCollectionUpdate(params: Object): boolean
	{
		if (!params)
		{
			return false;
		}

		const collectionId = Number(params.collectionId);
		if (!Number.isInteger(collectionId) || collectionId <= 0)
		{
			return false;
		}

		// A push names only what changed: a rename carries no emoji, an emoji change carries no name.
		const patch = {};
		if (typeof params.name === 'string')
		{
			patch.name = params.name;
		}

		if ('emoji' in params)
		{
			patch.emoji = Type.isStringFilled(params.emoji) ? params.emoji : null;
		}

		if (Object.keys(patch).length === 0)
		{
			return false;
		}

		return this.updateCollectionLocal(collectionId, patch);
	}

	removeCollectionLocal(collectionId: number): boolean
	{
		const normalizedId = Number(collectionId);
		if (!Number.isFinite(normalizedId) || normalizedId <= 0)
		{
			return false;
		}

		const nextCollections = this.#state.collections.value.filter((item) => Number(item.id) !== normalizedId);
		if (nextCollections.length === this.#state.collections.value.length)
		{
			return false;
		}

		this.#state.collections.value = nextCollections;
		this.#state.collectionsCursor.value = null;

		const keyPrefix = `${normalizedId}:`;
		const docIdsToCollapse = [];
		for (const [key, docs] of Object.entries(this.#state.docsByParent))
		{
			if (!key.startsWith(keyPrefix))
			{
				continue;
			}

			if (Array.isArray(docs))
			{
				for (const doc of docs)
				{
					const docId = Number(doc?.id);
					if (Number.isInteger(docId) && docId > 0)
					{
						docIdsToCollapse.push(docId);
					}
				}
			}

			const [, parentToken] = key.split(':');
			const parentId = parentToken === 'root' ? null : Number(parentToken);
			this.#removeBranch(normalizedId, parentId);
		}

		for (const docId of docIdsToCollapse)
		{
			delete this.#state.expandedDocs[docId];
		}

		if (this.#state.selectedCollectionId.value === normalizedId)
		{
			this.#state.selectedCollectionId.value = null;
			this.#state.selectedDocId.value = null;
		}

		return true;
	}

	moveCollectionLocal(dragId: number, targetId: number, placement: string): void
	{
		const list = this.#state.collections.value.filter((item) => Number(item.id) !== dragId);
		const dragItem = this.#state.collections.value.find((item) => Number(item.id) === dragId);
		if (!dragItem)
		{
			return;
		}

		const targetIndex = list.findIndex((item) => Number(item.id) === targetId);
		if (targetIndex < 0)
		{
			return;
		}

		// Synthesise a position above/below the target so the optimistic order matches the
		// upcoming server response. The server returns authoritative values via applyCollectionPositions.
		const beforeItem = placement === 'before'
			? list[targetIndex - 1] ?? null
			: list[targetIndex];
		const afterItem = placement === 'before'
			? list[targetIndex]
			: list[targetIndex + 1] ?? null;
		const beforePos = beforeItem ? Number(beforeItem.position) : null;
		const afterPos = afterItem ? Number(afterItem.position) : null;

		let optimisticPosition;
		if (beforePos !== null && afterPos !== null)
		{
			optimisticPosition = Math.floor((beforePos + afterPos) / 2);
		}
		else if (beforePos !== null)
		{
			optimisticPosition = beforePos - 1;
		}
		else if (afterPos !== null)
		{
			optimisticPosition = afterPos + 1;
		}
		else
		{
			optimisticPosition = Number(dragItem.position) || 0;
		}

		const insertIndex = placement === 'before' ? targetIndex : targetIndex + 1;
		list.splice(insertIndex, 0, { ...dragItem, position: optimisticPosition });
		this.#state.collections.value = this.#sortCollections(list);
		this.#state.collectionsCursor.value = null;
	}

	applyCollectionPositions(entries: Array<{ id: number, position: number }>): void
	{
		if (!Array.isArray(entries) || entries.length === 0)
		{
			return;
		}

		const patchById = new Map();
		for (const entry of entries)
		{
			const id = Number(entry?.id);
			const position = Number(entry?.position);
			if (!Number.isInteger(id) || id <= 0 || !Number.isFinite(position))
			{
				continue;
			}
			patchById.set(id, position);
		}

		if (patchById.size === 0)
		{
			return;
		}

		const next = this.#state.collections.value.map((item) => {
			const id = Number(item?.id);
			return patchById.has(id) ? { ...item, position: patchById.get(id) } : item;
		});
		this.#state.collections.value = this.#sortCollections(next);
	}

	async applyCollectionMove(params: Object): Promise<void>
	{
		if (!params)
		{
			return;
		}

		if (params.requestRefetch === true)
		{
			await this.loadCollections(false);

			return;
		}

		const entries = Array.isArray(params.affectedPositions) ? params.affectedPositions : [];
		if (entries.length > 0)
		{
			this.applyCollectionPositions(entries);
		}
	}

	async loadCollections(
		append: boolean = false,
		{ throughId = null }: { throughId?: number | null } = {},
	): Promise<boolean>
	{
		this.#state.collectionsLoading.value = true;

		try
		{
			const effectiveAppend = append && this.#state.collectionsCursor.value !== null;
			const cursor = effectiveAppend ? this.#state.collectionsCursor.value : null;
			const response = await this.#api.listCollections({ limit: PAGE_SIZE, cursor, throughId });
			if (this.#setGlobalPermissions && response?.permissions)
			{
				this.#setGlobalPermissions(response.permissions);
			}
			this.#state.collections.value = this.#mergeCollections(
				this.#state.collections.value,
				response.items,
			);
			this.#state.collectionsCursor.value = response.nextCursor;
			this.#state.collectionsHasNextPage.value = response.hasNextPage;

			return true;
		}
		catch (error)
		{
			this.#setError(error?.message || 'Collections loading failed', () => this.loadCollections(append), error);

			return false;
		}
		finally
		{
			this.#state.collectionsLoading.value = false;
		}
	}
}
