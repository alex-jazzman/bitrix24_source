import { ajax, Type } from 'main.core';

import {
	type CatalogNavigationKey,
	type CatalogOverview,
	type CatalogSelection,
	type TabConfig,
} from './catalog';
import { type CatalogItem, CatalogItemStore, normalizeCount } from './catalog-item-store';

export type { CatalogItem } from './catalog-item-store';
export { normalizeCount };

export type CatalogSelectionResponse = {
	items: Array<mixed>,
	nextCursor: string | null,
	total: number | null,
};

export type CatalogLoadError = { code: string, message: string };
export type CatalogRequestError = {
	errors?: Array<{ code?: string, message?: string }>,
	code?: string,
	message?: string,
};
export type CatalogActionContext = { tab: TabConfig, archive: boolean };
export type CatalogItemAction = { itemId: number, isHidden: boolean, isPinned?: boolean };
export type CatalogItemActionCallbacks = {
	onItemActionPending?: (action: CatalogItemAction) => void,
	onItemActionCommitted?: (action: CatalogItemAction) => void,
	onItemActionError?: (action: CatalogItemAction, error: CatalogRequestError) => void,
};

export type CatalogListGroup = {
	key: CatalogSelection,
	controller: TabController,
	items: Array<CatalogItem>,
	loading: boolean,
	loaded: boolean,
	error: CatalogLoadError | null,
	nextCursor: string | null,
	total: number | null,
	actionContext: CatalogActionContext,
};

export type CatalogListState = {
	selectedKey: CatalogNavigationKey,
	query: string,
	groups: Array<CatalogListGroup>,
	overview: CatalogOverview,
	overviewLoading: boolean,
	overviewError: CatalogLoadError | null,
	scrollRevision: number,
	scrollReason: 'open' | 'navigation' | 'query',
};

// the server clamps the discovery page limit to the same bound
const DISCOVERY_MAX_LIMIT = 200;

export const CATALOG_SELECTIONS: Set<CatalogSelection> = new Set([
	'all', 'mine', 'favorite', 'archive', 'department', 'new', 'popular', 'search', 'search_archive',
]);

const ARCHIVE_SELECTIONS: Set<CatalogSelection> = new Set(['archive', 'search_archive']);

// the size of a page the web asks a selection for: its page size within the server bound
export function discoveryPageLimit(pageSize: mixed): number
{
	return Math.min(DISCOVERY_MAX_LIMIT, Math.max(1, normalizeCount(pageSize)));
}

export function normalizeError(error: CatalogRequestError): CatalogLoadError
{
	const errors = Type.isArray(error?.errors) ? error.errors : [];
	const firstError = errors.find((entry) => ['CATALOG_UNAVAILABLE', 'ACCESS_DENIED'].includes(entry?.code))
		?? errors[0] ?? error
	;

	return {
		code: Type.isStringFilled(firstError?.code) ? firstError.code : 'LOAD_FAILED',
		message: Type.isString(firstError?.message) ? firstError.message : '',
	};
}

/**
 * One server selection: the ordered item keys and the cursor of the loaded range. The items
 * themselves live in the shared CatalogItemStore, which every page read writes into.
 */
export class TabController
{
	#config: TabConfig;
	#pageSize: number;
	#store: CatalogItemStore;
	#ownsStore: boolean;
	#keys: Array<number> = [];
	#resolved: { keys: Array<number>, items: Array<CatalogItem> } | null = null;

	#hasMore: boolean = true;
	#loaded: boolean = false;
	#loading: boolean = false;
	#generation: number = 0;
	#query: string = '';
	#nextCursor: string | null = null;
	#total: number | null = null;
	#error: CatalogLoadError | null = null;
	#needsRefresh: boolean = false;

	constructor(config: TabConfig, pageSize: number, store: CatalogItemStore | null = null)
	{
		this.#config = config;
		this.#pageSize = pageSize;
		this.#ownsStore = store === null;
		this.#store = store ?? new CatalogItemStore();
	}

	getConfig(): TabConfig
	{
		return this.#config;
	}

	getActionContext(): CatalogActionContext
	{
		return { tab: this.#config, archive: this.#isArchive() };
	}

	#isArchive(): boolean
	{
		return ARCHIVE_SELECTIONS.has(this.#config.selection);
	}

	getNextCursor(): string | null
	{
		return this.#nextCursor;
	}

	getTotal(): number | null
	{
		return this.#total;
	}

	getError(): CatalogLoadError | null
	{
		return this.#error;
	}

	cancelPendingLoad(): void
	{
		this.#generation += 1;
		this.#loading = false;
	}

	removeItem(itemId: number): void
	{
		this.#keys = this.#keys.filter((key) => key !== itemId);
	}

	retry(): Promise<void>
	{
		this.#error = null;

		return this.loadNext();
	}

	/**
	 * The archive mark of an item has changed: it leaves the selection whose side of the
	 * archive it no longer belongs to.
	 */
	applyHiddenState(action: CatalogItemAction): void
	{
		if (action.isHidden !== this.#isArchive())
		{
			this.removeItem(action.itemId);
		}
	}

	isLoading(): boolean
	{
		return this.#loading;
	}

	isLoaded(): boolean
	{
		return this.#loaded && !this.#needsRefresh;
	}

	getItems(): Array<CatalogItem>
	{
		if (this.#resolved?.keys !== this.#keys)
		{
			this.#resolved = { keys: this.#keys, items: this.#store.resolve(this.#keys) };
		}

		return this.#resolved.items;
	}

	/**
	 * The catalog session is over. Everything the session owns goes with it: the loaded list
	 * with its query, so the next opening loads the list anew instead of rendering what is
	 * left in memory.
	 */
	endSession(): void
	{
		this.#query = '';
		this.#reset();
		if (this.#ownsStore)
		{
			this.#store.clear();
		}
	}

	shouldLoadMore(): boolean
	{
		if (this.#loading || this.#error !== null)
		{
			return false;
		}

		return !this.isLoaded() || this.#hasMore;
	}

	// whether the listing in hand is the whole thing, regardless of a load being in flight
	hasMorePages(): boolean
	{
		return this.#hasMore;
	}

	setQuery(query: string): void
	{
		if (query === this.#query)
		{
			return;
		}
		this.#query = query;
		this.#reset();
	}

	async loadNext(): Promise<void>
	{
		await this.#loadDiscoveryPage(this.#needsRefresh);
	}

	/**
	 * The first page of the selection came with another answer, read under the given token.
	 * It is taken as a page of its own only while the selection has neither read nor started
	 * reading anything: a read in flight or done keeps its result.
	 */
	applyFirstPage(page: mixed, readToken: number): boolean
	{
		if (this.#loaded || this.#loading || this.#error !== null)
		{
			return false;
		}

		this.#applyDiscoveryPage({ data: page }, true, readToken);

		return true;
	}

	async refresh(): Promise<boolean>
	{
		this.cancelPendingLoad();
		this.#needsRefresh = true;

		return this.#loadDiscoveryPage(true);
	}

	async #loadDiscoveryPage(replace: boolean = false): Promise<boolean>
	{
		if (this.#loading || (!replace && this.#loaded && !this.#hasMore))
		{
			return false;
		}

		this.#loading = true;
		this.#error = null;
		const generation = this.#generation;
		const readToken = this.#store.beginRead();
		try
		{
			const page = await this.#requestDiscoveryRange(replace, generation);
			if (page === null || generation !== this.#generation)
			{
				return false;
			}
			this.#applyDiscoveryPage(page.response, page.replaceItems, readToken);

			return true;
		}
		catch (error)
		{
			if (generation === this.#generation)
			{
				this.#error = normalizeError(error);
			}

			return false;
		}
		finally
		{
			if (generation === this.#generation)
			{
				this.#loading = false;
			}
		}
	}

	async #requestDiscoveryRange(replace: boolean, generation: number): Promise<{
		response: { data?: CatalogSelectionResponse },
		replaceItems: boolean,
	} | null>
	{
		let replaceItems = replace;
		let cursor = replaceItems ? null : this.#nextCursor;
		const targetCount = Math.max(this.#getDiscoveryLimit(), this.#keys.length);
		let rawItems = [];
		let restarted = false;
		while (true)
		{
			let response: { data?: CatalogSelectionResponse } | null = null;
			try
			{
				const limit = replaceItems
					? Math.min(DISCOVERY_MAX_LIMIT, targetCount - rawItems.length)
					: this.#getDiscoveryLimit();
				// eslint-disable-next-line no-await-in-loop -- Each page depends on the previous cursor.
				response = await this.#requestDiscoveryPage(cursor, limit);
			}
			catch (error)
			{
				if (
					generation !== this.#generation || cursor === null
					|| restarted || normalizeError(error).code !== 'INVALID_CURSOR'
				)
				{
					throw error;
				}

				cursor = null;
				replaceItems = true;
				rawItems = [];
				restarted = true;
				continue;
			}

			if (generation !== this.#generation)
			{
				return null;
			}

			const page = this.#normalizeDiscoveryPage(response);
			rawItems.push(...page.items);
			cursor = page.nextCursor;
			if (!replaceItems || rawItems.length >= targetCount || cursor === null)
			{
				return { response: { data: { ...page, items: rawItems } }, replaceItems };
			}
		}
	}

	#normalizeDiscoveryPage(response: { data?: CatalogSelectionResponse } | null): CatalogSelectionResponse
	{
		return {
			items: Type.isArray(response?.data?.items) ? response.data.items : [],
			nextCursor: Type.isStringFilled(response?.data?.nextCursor) ? response.data.nextCursor : null,
			total: Number.isInteger(response?.data?.total) && response.data.total >= 0 ? response.data.total : null,
		};
	}

	#applyDiscoveryPage(
		response: { data?: CatalogSelectionResponse },
		replaceItems: boolean,
		readToken: number,
	): void
	{
		const page = this.#normalizeDiscoveryPage(response);
		const keys = this.#store.writeServerItems(page.items, readToken);
		if (replaceItems)
		{
			this.#keys = keys;
		}
		else
		{
			this.#appendPage(keys);
		}

		this.#nextCursor = page.nextCursor;
		this.#total = page.total;
		this.#hasMore = this.#nextCursor !== null;
		this.#loaded = true;
		this.#needsRefresh = false;
	}

	#getDiscoveryLimit(): number
	{
		return discoveryPageLimit(this.#pageSize);
	}

	#requestDiscoveryPage(cursor: string | null, limit: number): Promise<{ data?: CatalogSelectionResponse }>
	{
		const previewUserId = this.#config.extraData?.previewUserId;

		return ajax.runAction(this.#config.action, {
			method: 'POST',
			data: {
				selection: this.#config.selection,
				q: this.#query,
				cursor,
				limit,
				// paging goes by the cursor and the web shows no total, so the server skips counting it
				withTotal: false,
				...(Number.isInteger(previewUserId) && previewUserId > 0 ? { previewUserId } : {}),
			},
		});
	}

	/**
	 * Opening an app moves it in the server order, so a page loaded afterwards can bring an
	 * item the previous pages already had. The store has taken its fresh data; the item keeps
	 * its place in the list.
	 */
	#appendPage(keys: Array<number>): void
	{
		const loaded = new Set(this.#keys);
		this.#keys = [...this.#keys, ...keys.filter((key) => !loaded.has(key))];
	}

	#reset(): void
	{
		this.#nextCursor = null;
		this.#total = null;
		this.#error = null;
		this.#needsRefresh = false;
		this.#keys = [];
		this.#hasMore = true;
		this.#loaded = false;
		this.#loading = false;
		this.#generation += 1;
	}
}
