import { ajax, Loc, Type } from 'main.core';
import { Center as NotificationCenter } from 'ui.notification';

import {
	type CatalogDiscoveryConfig,
	type CatalogNavigationCounts,
	type CatalogNavigationKey,
	type CatalogOverview,
	type CatalogSelection,
	type CatalogShelfKey,
} from './catalog';
import {
	type CatalogItem,
	type CatalogItemFields,
	type CatalogItemListener,
	CatalogItemStore,
	normalizeCount,
} from './catalog-item-store';
import {
	type CatalogItemAction,
	type CatalogListState,
	type CatalogLoadError,
	type CatalogSelectionResponse,
	CATALOG_SELECTIONS,
	discoveryPageLimit,
	normalizeError,
	TabController,
} from './tab-controller';

type CatalogControllerConfig = { ...CatalogDiscoveryConfig, previewUserId?: mixed };

// asked for with withFirstPage: the first pages of the start tab, keyed by selection
type CatalogOverviewResponse = { ...CatalogOverview, firstPages?: { [CatalogSelection]: CatalogSelectionResponse } };

const NAVIGATION_SELECTIONS: { [CatalogNavigationKey]: CatalogSelection | null } = {
	shelves: null,
	all: 'all',
	mine: 'mine',
	favorite: 'favorite',
	archive: 'archive',
};

/**
 * The catalog session: the overview, one TabController per selection and the item store they
 * all point to. Reactions, bookmarks and pins are commands here; the view only reports intents
 * and draws what the store holds.
 */
export class CatalogController
{
	#config: CatalogControllerConfig;
	#store: CatalogItemStore = new CatalogItemStore();
	// a command answered after its session ended must not touch the next one
	#actionSession: number = 0;
	#controllers: Map<string, TabController> = new Map();
	#listeners: Set<(state: CatalogListState) => void> = new Set();
	#overview: CatalogOverview;
	#overviewLoading: boolean = false;
	#overviewError: CatalogLoadError | null = null;
	#overviewSequence: number = 0;
	#generation: number = 0;
	#selectedKey: CatalogNavigationKey = 'all';
	#query: string = '';
	#stateSelectedByUser: boolean = false;
	#defaultApplied: boolean = false;
	#opened: boolean = false;
	#scrollRevision: number = 0;
	#scrollReason: 'open' | 'navigation' | 'query' = 'open';

	constructor(config: CatalogDiscoveryConfig = {})
	{
		const rawPreviewUserId = config.previewUserId ?? config.extraData?.previewUserId
			?? config.tabs?.find((tab) => tab.extraData?.previewUserId > 0)?.extraData?.previewUserId
		;
		const previewUserId = Number.isInteger(rawPreviewUserId) && rawPreviewUserId > 0 ? rawPreviewUserId : null;
		this.#config = { ...config, previewUserId, extraData: { ...config.extraData } };
		this.#overview = this.#normalizeOverview(null);
	}

	subscribe(listener: (state: CatalogListState) => void): () => void
	{
		this.#listeners.add(listener);

		return () => this.#listeners.delete(listener);
	}

	/**
	 * Fields of the listed items changed: the listener gets their ids and redraws those cards
	 * in place. Membership and order of the selections come through subscribe().
	 */
	subscribeItems(listener: CatalogItemListener): () => void
	{
		return this.#store.subscribe(listener);
	}

	async open(): Promise<void>
	{
		if (this.#opened)
		{
			return;
		}

		this.#opened = true;
		this.#resetScroll('open');
		const generation = this.#generation;
		const loaded = await this.loadOverview(true);
		if (loaded && this.#opened && generation === this.#generation)
		{
			await this.loadActive();
		}
	}

	close(): void
	{
		this.#opened = false;
		this.#actionSession += 1;
		this.#cancelPendingLoads();
		for (const controller of this.#controllers.values())
		{
			controller.endSession();
		}
		this.#controllers.clear();
		this.#store.clear();
		this.#generation += 1;
		this.#overviewSequence += 1;
		this.#overviewLoading = false;
		this.#overviewError = null;
		this.#overview = this.#normalizeOverview(null);
		this.#selectedKey = 'all';
		this.#query = '';
		this.#stateSelectedByUser = false;
		this.#defaultApplied = false;
	}

	destroy(): void
	{
		this.close();
		this.#listeners.clear();
		this.#store.destroy();
	}

	getListState(): CatalogListState
	{
		const groups = this.#getActiveSelections().map((key) => {
			const controller = this.getSelectionController(key);

			return {
				key,
				controller,
				items: controller.getItems(),
				loading: controller.isLoading(),
				loaded: controller.isLoaded(),
				error: controller.getError(),
				nextCursor: controller.getNextCursor(),
				total: controller.getTotal(),
				actionContext: controller.getActionContext(),
			};
		});

		return {
			selectedKey: this.#selectedKey,
			query: this.#query,
			groups,
			overview: this.#overview,
			overviewLoading: this.#overviewLoading,
			overviewError: this.#overviewError,
			scrollRevision: this.#scrollRevision,
			scrollReason: this.#scrollReason,
		};
	}

	selectNavigation(key: CatalogNavigationKey): void
	{
		if (!this.#opened || !Object.hasOwn(NAVIGATION_SELECTIONS, key))
		{
			return;
		}

		this.#stateSelectedByUser = true;
		if (key === this.#selectedKey)
		{
			return;
		}

		this.#cancelPendingLoads();
		this.#selectedKey = key;
		this.#resetScroll('navigation');
		this.#emit();
		void this.loadActive();
	}

	setQuery(query: string): void
	{
		const normalizedQuery = query.trim();
		if (!this.#opened || normalizedQuery === this.#query)
		{
			return;
		}

		this.#cancelPendingLoads();
		this.#query = normalizedQuery;
		this.#resetScroll('query');
		this.#emit();
		void this.loadActive();
	}

	getSelectionController(selection: CatalogSelection): TabController
	{
		if (!CATALOG_SELECTIONS.has(selection))
		{
			throw new Error('INVALID_SELECTION');
		}

		const query = ['search', 'search_archive'].includes(selection) ? this.#query : '';
		const key = this.#controllerKey(selection);
		let controller = this.#controllers.get(key);
		if (!controller)
		{
			const tab = this.#config.tabs?.find((entry) => entry.id === selection);
			const previewUserId = this.#config.previewUserId;
			// item actions send extraData as is: an undefined previewUserId would reach the server as "undefined"
			const extraData = { ...tab?.extraData, ...this.#config.extraData };
			delete extraData.previewUserId;
			controller = new TabController({
				...tab,
				id: selection,
				title: tab?.title ?? '',
				action: this.#config.selectionAction ?? 'vibecodeconnector.Catalog.catalogSelection',
				selection,
				extraData: previewUserId === null ? extraData : { ...extraData, previewUserId },
			}, this.#getPageSize(), this.#store);
			controller.setQuery(query);
			this.#controllers.set(key, controller);
		}

		return controller;
	}

	async loadOverview(applyDefault: boolean = false): Promise<boolean>
	{
		if (!this.#opened)
		{
			return false;
		}

		const sequence = ++this.#overviewSequence;
		// the load that chooses the start tab brings its first pages along, so the first screen
		// takes one request; later re-reads refill the loaded ranges and ask for the counts alone
		const withFirstPage = applyDefault && !this.#defaultApplied;
		const readToken = withFirstPage ? this.#store.beginRead() : 0;
		const previewUserId = this.#config.previewUserId;
		const data = previewUserId === null ? {} : { previewUserId };
		if (withFirstPage)
		{
			Object.assign(data, { withFirstPage: true, limit: discoveryPageLimit(this.#getPageSize()) });
		}
		this.#overviewLoading = true;
		this.#overviewError = null;
		this.#emit();
		try
		{
			const response: { data?: CatalogOverviewResponse } = await ajax.runAction(
				this.#config.overviewAction ?? 'vibecodeconnector.Catalog.catalogOverview',
				{ method: 'POST', data },
			);
			if (sequence !== this.#overviewSequence || !this.#opened)
			{
				return false;
			}

			const hadShelves = this.#overview.shelves.length > 0;
			this.#overview = this.#normalizeOverview(response?.data);
			this.#reconcileNavigation(applyDefault, hadShelves);
			if (withFirstPage)
			{
				this.#applyFirstPages(response?.data?.firstPages, readToken);
			}

			return true;
		}
		catch (error)
		{
			if (sequence === this.#overviewSequence && this.#opened)
			{
				this.#overviewError = normalizeError(error);
			}

			return false;
		}
		finally
		{
			if (sequence === this.#overviewSequence && this.#opened)
			{
				this.#overviewLoading = false;
				this.#emit();
			}
		}
	}

	/**
	 * The overview brought the first pages of the start tab: every selection of the tab that
	 * has not been read yet takes its page and cursor from there, the others are read by
	 * loadActive() through catalogSelection as before. A selection the overview did not page,
	 * such as one an older server leaves out, is read that way too.
	 */
	#applyFirstPages(firstPages: mixed, readToken: number): void
	{
		if (!Type.isPlainObject(firstPages))
		{
			return;
		}

		const { defaultTab, shelves } = this.#overview;
		const selections = defaultTab === 'shelves' ? shelves.map((shelf) => shelf.key) : [defaultTab];
		for (const selection of selections)
		{
			if (Type.isPlainObject(firstPages[selection]))
			{
				this.getSelectionController(selection).applyFirstPage(firstPages[selection], readToken);
			}
		}
	}

	#getPageSize(): number
	{
		return this.#config.pageSize ?? 20;
	}

	#reconcileNavigation(applyDefault: boolean, hadShelves: boolean): void
	{
		if (applyDefault && !this.#defaultApplied)
		{
			if (!this.#stateSelectedByUser)
			{
				this.#selectedKey = this.#overview.defaultTab;
			}
			this.#defaultApplied = true;
		}

		if (hadShelves && this.#overview.shelves.length === 0 && this.#selectedKey === 'shelves')
		{
			this.#selectedKey = 'all';
			if (this.#query === '')
			{
				this.#resetScroll('navigation');
			}
		}
	}

	async loadActive(): Promise<void>
	{
		if (!this.#opened)
		{
			return;
		}

		await Promise.all(this.#getActiveSelections()
			.filter((key) => !this.getSelectionController(key).isLoaded())
			.map((key) => this.loadNext(key)))
		;
	}

	async loadNext(selection: CatalogSelection): Promise<void>
	{
		if (!this.#opened || !this.#getActiveSelections().includes(selection))
		{
			return;
		}

		const controller = this.getSelectionController(selection);
		if (!controller.shouldLoadMore())
		{
			return;
		}

		const generation = this.#generation;
		const revision = this.#scrollRevision;
		const request = controller.loadNext();
		this.#emit();
		await request;
		if (this.#opened && generation === this.#generation && revision === this.#scrollRevision)
		{
			this.#emit();
		}
	}

	async retry(selection: CatalogSelection): Promise<void>
	{
		if (!this.#opened || !this.#getActiveSelections().includes(selection))
		{
			return;
		}

		const controller = this.getSelectionController(selection);
		const generation = this.#generation;
		const revision = this.#scrollRevision;
		const request = controller.isLoaded() && controller.getError() ? controller.retry() : controller.refresh();
		this.#emit();
		await request;
		if (this.#opened && generation === this.#generation && revision === this.#scrollRevision)
		{
			this.#emit();
		}
	}

	async invalidate(): Promise<void>
	{
		if (!this.#opened)
		{
			return;
		}

		const active = this.#getActiveSelections().map((selection) => ({
			selection,
			controller: this.getSelectionController(selection),
		}));
		this.#cancelPendingLoads();
		this.#controllers.clear();
		this.#generation += 1;
		for (const { selection, controller } of active)
		{
			this.#controllers.set(this.#controllerKey(selection), controller);
		}

		const generation = this.#generation;
		const overviewLoad = this.loadOverview();
		const retries = Promise.all(active.map(({ selection }) => this.retry(selection)));
		const overviewLoaded = await overviewLoad;
		const activeLoad = overviewLoaded && this.#opened && generation === this.#generation
			? this.loadActive()
			: Promise.resolve()
		;
		await Promise.all([retries, activeLoad]);
	}

	handleItemActionCommitted(action: CatalogItemAction): void
	{
		if (!this.#opened || !Number.isInteger(action.itemId) || action.itemId <= 0)
		{
			return;
		}

		const fields: CatalogItemFields = { isHidden: action.isHidden };
		if (action.isHidden || Type.isBoolean(action.isPinned))
		{
			fields.isPinned = action.isHidden ? false : action.isPinned;
		}
		this.#store.patch(action.itemId, fields);
		for (const controller of this.#controllers.values())
		{
			controller.applyHiddenState(action);
		}
		void this.invalidate();
	}

	handleItemDeleted(itemId: number): void
	{
		if (!this.#opened || !Number.isInteger(itemId) || itemId <= 0)
		{
			return;
		}

		for (const controller of this.#controllers.values())
		{
			controller.removeItem(itemId);
		}
		void this.invalidate();
	}

	/**
	 * A card action changed a field the server confirms on its own, such as a chat binding: every
	 * card of the item is redrawn from the store.
	 */
	updateItem(itemId: number, fields: CatalogItemFields): void
	{
		if (this.#opened && Number.isInteger(itemId) && itemId > 0)
		{
			this.#store.patch(itemId, fields);
		}
	}

	/**
	 * The pin command: the mark changes at once, the request goes out, a refusal returns the mark
	 * the item had before. A second command for the item waits until the first one is answered.
	 * After a successful pin or unpin, the loaded flat selections read their order from the server.
	 */
	async setPinned(itemId: number, pinned: boolean): Promise<void>
	{
		const item = this.#getOpenItem(itemId);
		if (!item || !Type.isBoolean(pinned) || item.isPinned === pinned
			|| !this.#store.startChange(itemId, 'pin', { isPinned: pinned }))
		{
			return;
		}

		const session = this.#actionSession;
		const committed = await this.#sendPin(itemId, pinned);
		if (session !== this.#actionSession || !this.#opened)
		{
			return;
		}

		if (!committed)
		{
			this.#store.revertChange(itemId, 'pin');

			return;
		}

		this.#store.settleChange(itemId, 'pin', { isPinned: pinned });
		await this.#refreshPinOrder();
	}

	async #sendPin(itemId: number, pinned: boolean): Promise<boolean>
	{
		const previewUserId = this.#config.previewUserId;
		try
		{
			await ajax.runAction(pinned ? 'vibecodeconnector.Catalog.pin' : 'vibecodeconnector.Catalog.unpin', {
				data: previewUserId === null ? { catalogItemId: itemId } : { previewUserId, catalogItemId: itemId },
			});

			return true;
		}
		catch (error)
		{
			console.error('[vibecodeconnector.catalog] failed to toggle pin', itemId, error);

			return false;
		}
	}

	async #refreshPinOrder(): Promise<void>
	{
		const activeKeys = new Set(this.#getActiveSelections().map((selection) => this.#controllerKey(selection)));
		const refreshes = [];
		for (const [key, controller] of this.#controllers)
		{
			if (['search', 'search_archive'].includes(controller.getConfig().selection) && !activeKeys.has(key))
			{
				this.#controllers.delete(key);
				continue;
			}

			if (!['department', 'new', 'popular'].includes(controller.getConfig().selection)
				&& (controller.isLoaded() || controller.isLoading() || controller.getItems().length > 0))
			{
				refreshes.push(controller.refresh());
			}
		}

		if (refreshes.length > 0)
		{
			this.#emit();
			await Promise.all(refreshes);
			this.#emit();
		}
	}

	/**
	 * The bookmark command: the mark changes at once, the request goes out, a refusal rolls the
	 * mark back. A second command for the item waits until the first one is answered.
	 */
	async setFavorite(itemId: number, selected: boolean): Promise<void>
	{
		const item = this.#getOpenItem(itemId);
		if (!item || !Type.isBoolean(selected) || item.isFavorite === selected
			|| !this.#store.startChange(itemId, 'favorite', { isFavorite: selected }))
		{
			return;
		}

		const session = this.#actionSession;
		try
		{
			await ajax.runAction(
				selected ? 'vibecodeconnector.Catalog.favorite' : 'vibecodeconnector.Catalog.unfavorite',
				{ data: { catalogItemId: itemId } },
			);
		}
		catch (error)
		{
			if (session === this.#actionSession && this.#opened)
			{
				this.#store.revertChange(itemId, 'favorite');
			}
			console.error('[vibecodeconnector.catalog] failed to toggle favorite', itemId, error);

			return;
		}

		if (session === this.#actionSession && this.#opened)
		{
			void this.handleFavoriteCommitted(itemId, selected);
		}
	}

	/**
	 * A bookmark changes the counts and the Favorite listing only: no other selection depends
	 * on it in order or membership, so the item is updated in the store instead of re-read.
	 */
	async handleFavoriteCommitted(itemId: number, selected: boolean): Promise<void>
	{
		if (!this.#opened || !Number.isInteger(itemId) || itemId <= 0 || !Type.isBoolean(selected))
		{
			return;
		}

		this.#store.settleChange(itemId, 'favorite', { isFavorite: selected });

		const favorite = this.#controllers.get(this.#controllerKey('favorite')) ?? null;
		if (favorite && !selected)
		{
			favorite.removeItem(itemId);
		}

		const overviewRefresh = this.#refreshOverview();
		let favoriteRefresh: Promise<mixed> = Promise.resolve();
		if (this.#getActiveSelections().includes('favorite'))
		{
			favoriteRefresh = this.retry('favorite');
		}
		else if (favorite?.isLoaded())
		{
			favoriteRefresh = favorite.refresh();
		}
		await Promise.all([overviewRefresh, favoriteRefresh]);
	}

	/**
	 * Only a search depends on the title in membership: every other selection keeps its order,
	 * so the item is updated in the store instead of re-read. The open search is re-read at
	 * once, a search for another query is dropped and read anew when it returns.
	 */
	async handleItemRenamed(renamed: CatalogItem): Promise<void>
	{
		const { id, title, description, isDescriptionDefault, iconUrl } = renamed ?? {};
		if (!this.#opened || !Number.isInteger(id) || id <= 0)
		{
			return;
		}

		this.#store.settleChange(id, 'rename', { title, description, isDescriptionDefault, iconUrl });

		const searches = this.#getActiveSelections()
			.filter((selection) => ['search', 'search_archive'].includes(selection))
		;
		const openSearchKeys = new Set(searches.map((selection) => this.#controllerKey(selection)));
		for (const [key, controller] of this.#controllers)
		{
			if (['search', 'search_archive'].includes(controller.getConfig().selection) && !openSearchKeys.has(key))
			{
				this.#controllers.delete(key);
			}
		}

		if (searches.length === 0)
		{
			this.#emit();

			return;
		}

		await Promise.all(searches.map((selection) => this.retry(selection)));
	}

	async #refreshOverview(): Promise<void>
	{
		const generation = this.#generation;
		const loaded = await this.loadOverview();
		if (loaded && this.#opened && generation === this.#generation)
		{
			await this.loadActive();
		}
	}

	/**
	 * The reaction command: the mark and the count change at once, the server answer replaces
	 * them, a refusal rolls them back. A second command waits until the first one is answered.
	 */
	async setReaction(itemId: number, selected: boolean): Promise<void>
	{
		const item = this.#getOpenItem(itemId);
		if (!item || !Type.isBoolean(selected) || item.isReacted === selected
			|| !this.#store.startChange(itemId, 'reaction', {
				isReacted: selected,
				reactionCount: Math.max(0, item.reactionCount + (selected ? 1 : -1)),
			}))
		{
			return;
		}

		const session = this.#actionSession;
		try
		{
			const response = await ajax.runAction('vibecodeconnector.Catalog.setReaction', {
				method: 'POST',
				data: { catalogItemId: itemId, selected },
			});
			if (session !== this.#actionSession || !this.#opened)
			{
				return;
			}
			const data = response?.data;
			if (data?.catalogItemId !== itemId || !Type.isBoolean(data?.isReacted)
				|| !Number.isInteger(data?.reactionCount) || data.reactionCount < 0)
			{
				throw new Error('INVALID_REACTION_RESPONSE');
			}
			this.#store.settleChange(itemId, 'reaction', {
				isReacted: data.isReacted,
				reactionCount: data.reactionCount,
			});
		}
		catch
		{
			if (session === this.#actionSession && this.#opened)
			{
				this.#store.revertChange(itemId, 'reaction');
				NotificationCenter.notify({ content: Loc.getMessage('VIBECODECONNECTOR_CATALOG_REACTION_ERROR') });
			}
		}
	}

	#getOpenItem(itemId: number): CatalogItem | null
	{
		return this.#opened && Number.isInteger(itemId) && itemId > 0 ? this.#store.get(itemId) : null;
	}

	#controllerKey(selection: CatalogSelection): string
	{
		const query = ['search', 'search_archive'].includes(selection) ? this.#query : '';

		return JSON.stringify([selection, query, this.#generation]);
	}

	#getActiveSelections(): Array<CatalogSelection>
	{
		if (this.#query !== '')
		{
			return ['search', 'search_archive'];
		}

		const selection = NAVIGATION_SELECTIONS[this.#selectedKey];

		return selection === null ? this.#overview.shelves.map((shelf) => shelf.key) : [selection];
	}

	#cancelPendingLoads(): void
	{
		for (const controller of this.#controllers.values())
		{
			controller.cancelPendingLoad();
		}
	}

	#resetScroll(reason: 'open' | 'navigation' | 'query'): void
	{
		this.#scrollRevision += 1;
		this.#scrollReason = reason;
	}

	#emit(): void
	{
		if (this.#opened)
		{
			const state = this.getListState();
			for (const listener of this.#listeners)
			{
				listener(state);
			}
		}
	}

	#normalizeOverview(raw: ?CatalogOverview): CatalogOverview
	{
		const counts: CatalogNavigationCounts = { shelves: 0, all: 0, mine: 0, favorite: 0, archive: 0 };
		const newCounts: CatalogNavigationCounts = { ...counts };
		for (const key of Object.keys(counts))
		{
			counts[key] = normalizeCount(raw?.counts?.[key]);
			newCounts[key] = normalizeCount(raw?.newCounts?.[key]);
		}

		const seen: Set<CatalogShelfKey> = new Set();
		const rawShelves = raw?.shelves;
		const shelves = (Type.isArray(rawShelves) ? rawShelves ?? [] : [])
			.filter((shelf) => {
				if (!['department', 'new', 'popular'].includes(shelf?.key)
					|| normalizeCount(shelf?.count) === 0 || seen.has(shelf.key))
				{
					return false;
				}

				seen.add(shelf.key);

				return true;
			})
			.map((shelf) => ({ key: shelf.key, count: normalizeCount(shelf.count) }))
		;

		const defaultTab = raw?.defaultTab === 'shelves' || raw?.defaultTab === 'all'
			? raw.defaultTab
			: (shelves.length > 0 ? 'shelves' : 'all')
		;

		return { counts, newCounts, shelves, defaultTab };
	}
}
