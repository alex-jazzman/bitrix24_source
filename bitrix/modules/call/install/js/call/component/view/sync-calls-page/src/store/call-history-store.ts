import { markRaw } from 'ui.vue3';
import { defineStore } from 'ui.vue3.pinia';

import {
	type CallHistoryCursor,
	type CallHistoryGateway,
	type CallHistoryQuery,
} from '../types/call-history-gateway';
import { CallListFilter, type CallListFilterType } from '../types/call-list-enums';
import { type CallListRow } from '../types/call-list-row';
import { appliedSearch, isSameQuery, type CallHistoryQuerySnapshot } from './call-history-query';

// A decision of the screen about the density of loading; the limit of the source is kept by the
// adapter behind the port.
export const PAGE_SIZE = 25;

function isSameCursor(left: CallHistoryCursor, right: CallHistoryCursor): boolean
{
	return left.lastId === right.lastId && left.lastStatusTime === right.lastStatusTime;
}

// Plain copies: the port gets the values of the snapshot and the pair, not a reactive view of the state.
function pageQueryOf(query: CallHistoryQuerySnapshot, cursor: CallHistoryCursor | null): CallHistoryQuery
{
	return {
		filter: query.filter,
		search: query.search,
		cursor: cursor === null ? null : { ...cursor },
		limit: PAGE_SIZE,
	};
}

type CallHistoryStoreState = {
	rows: CallListRow[];
	// position of the next page as the last answer gave it; null when there is none
	cursor: CallHistoryCursor | null;
	hasMore: boolean;
	isLoading: boolean;
	// the journal has answered at least once; until then an empty list is not an empty journal
	hasAnswered: boolean;
	// the port refused the first page
	hasError: boolean;
	isLoadingNextPage: boolean;
	// the port refused a next page; the rows already loaded stay on the screen
	hasNextPageError: boolean;
	// The choice of the header as it was written, the search untrimmed: the list does not follow it
	// until it is applied.
	filter: CallListFilterType;
	search: string;
	// The query the list was last asked for; null until a first load has started. A new object on
	// every request: an answer is applied only while its own snapshot is still this one.
	appliedQuery: CallHistoryQuerySnapshot | null;
	// The query the rows on the screen came back for; null until an answer has arrived. Told apart
	// from the one above for the length of a request and after a refused reload.
	loadedQuery: CallHistoryQuerySnapshot | null;
	// the list is asked again under another query; its rows stay until the answer
	isReloading: boolean;
	// the port refused a reload; the rows and the loaded query stay on the screen
	hasReloadError: boolean;
	gateway: CallHistoryGateway | null;
};

export const useCallHistoryStore = defineStore('call-history', {
	state: (): CallHistoryStoreState => ({
		rows: [],
		cursor: null,
		hasMore: false,
		isLoading: false,
		hasAnswered: false,
		hasError: false,
		isLoadingNextPage: false,
		hasNextPageError: false,
		filter: CallListFilter.All,
		search: '',
		appliedQuery: null,
		loadedQuery: null,
		isReloading: false,
		hasReloadError: false,
		gateway: null,
	}),

	getters: {
		// The single list of conditions for a next page: the column reads it before it measures its
		// area, and loadNextPage() reads the very same getter.
		canLoadNextPage: (state): boolean => state.hasMore
			&& state.cursor !== null
			&& !state.isLoading
			&& !state.isLoadingNextPage
			&& !state.hasError
			// a refusal is cleared by retryNextPage(), not by the next scroll event
			&& !state.hasNextPageError
			// The cursor belongs to the loaded query and a page is asked under the applied one: the two
			// differ while a reload is on its way and after it was refused.
			&& !state.isReloading
			&& !state.hasReloadError,

		isEmpty: (state): boolean => state.hasAnswered && !state.hasError && state.rows.length === 0,
	},

	actions: {
		// markRaw keeps the adapter out of reactivity: it is a collaborator, not state to observe.
		setGateway(gateway: CallHistoryGateway): void
		{
			this.gateway = markRaw(gateway);
		},

		// The choice of the header is written down and nothing more: the header applies it with
		// reloadList() once the typing has settled.
		setFilter(filter: CallListFilterType): void
		{
			this.filter = filter;
		},

		setSearch(search: string): void
		{
			this.search = search;
		},

		// A load already on its way is no reason to leave: the snapshot tells the requests apart, and
		// only the answer of the applied one is written down.
		async loadFirstPage(): Promise<void>
		{
			const gateway = this.gateway;

			if (gateway === null)
			{
				return;
			}

			this.appliedQuery = { filter: this.filter, search: appliedSearch(this.search) };
			// Read back from the state: only its reactive view keeps one identity across the reads below.
			const query = this.appliedQuery;

			// A reload on its way is replaced by this request, and its answer will never be applied.
			this.isReloading = false;
			this.hasReloadError = false;
			this.isLoading = true;
			this.hasError = false;
			this.hasNextPageError = false;

			try
			{
				const page = await gateway.fetchPage(pageQueryOf(query, null));

				if (this.appliedQuery !== query)
				{
					return;
				}

				this.rows = page.rows;
				this.cursor = page.cursor;
				this.hasMore = page.hasMore;
				this.hasAnswered = true;
				this.loadedQuery = query;
			}
			catch
			{
				if (this.appliedQuery !== query)
				{
					return;
				}

				// A refusal is a state of the journal the column draws, not an exception of the caller.
				this.rows = [];
				this.cursor = null;
				this.hasMore = false;
				this.hasError = true;
				this.loadedQuery = null;
			}
			finally
			{
				// A replaced request leaves the flag to the one that replaced it.
				if (this.appliedQuery === query)
				{
					this.isLoading = false;
				}
			}
		},

		async retryFirstPage(): Promise<void>
		{
			if (!this.hasError)
			{
				return;
			}

			await this.loadFirstPage();
		},

		// The choice of the header applied to the list. A choice the list already stands on, or is
		// about to stand on, costs no request; a refused reload is asked again whatever was chosen.
		async reloadList(): Promise<void>
		{
			const snapshot = { filter: this.filter, search: appliedSearch(this.search) };
			const isRequestOnItsWay = this.isLoading || this.isReloading;
			const awaitedQuery = isRequestOnItsWay ? this.appliedQuery : this.loadedQuery;
			const hasRefusal = this.hasError || this.hasReloadError;

			if (!hasRefusal && awaitedQuery !== null && isSameQuery(snapshot, awaitedQuery))
			{
				return;
			}

			// A list that has not answered has no rows to keep under a strip: its reload is a first page.
			if (this.loadedQuery === null)
			{
				await this.loadFirstPage();

				return;
			}

			const gateway = this.gateway;

			if (gateway === null)
			{
				return;
			}

			this.appliedQuery = snapshot;
			const query = this.appliedQuery;

			// A first page on its way is replaced by this request, and its answer will never be applied.
			this.isLoading = false;
			this.isReloading = true;
			this.hasReloadError = false;
			// A refusal of a next page does not outlive the list it was asked for.
			this.hasNextPageError = false;

			try
			{
				const page = await gateway.fetchPage(pageQueryOf(query, null));

				if (this.appliedQuery !== query)
				{
					return;
				}

				this.rows = page.rows;
				this.cursor = page.cursor;
				this.hasMore = page.hasMore;
				this.hasAnswered = true;
				this.loadedQuery = query;
			}
			catch
			{
				if (this.appliedQuery !== query)
				{
					return;
				}

				this.hasReloadError = true;
			}
			finally
			{
				if (this.appliedQuery === query)
				{
					this.isReloading = false;
				}
			}
		},

		// Every exit here is silent: the scroll of the column and its measurement after an answer
		// call far more often than a page is due.
		async loadNextPage(): Promise<void>
		{
			const gateway = this.gateway;
			const cursor = this.cursor;
			const query = this.appliedQuery;

			if (!this.canLoadNextPage || gateway === null || cursor === null || query === null)
			{
				return;
			}

			this.isLoadingNextPage = true;

			try
			{
				const page = await gateway.fetchPage(pageQueryOf(query, cursor));

				// The list was replaced while the page was on its way: these rows belong to another query.
				if (this.appliedQuery !== query)
				{
					return;
				}

				// A page and the list may overlap, and a row with a known id would be a duplicated key.
				const knownIds = new Set(this.rows.map((row: CallListRow): number => row.id));
				const newRows = page.rows.filter((row: CallListRow): boolean => !knownIds.has(row.id));

				// The pair is compared by value: an answer standing on the same position would bring the
				// same page back on every request. Such an answer ends the list rather than marking an
				// error, since a retry would only repeat it.
				const hasMoved = newRows.length > 0
					&& page.cursor !== null
					&& !isSameCursor(page.cursor, cursor)
				;

				this.rows = [...this.rows, ...newRows];
				this.cursor = page.cursor;
				this.hasMore = hasMoved && page.hasMore;
			}
			catch
			{
				if (this.appliedQuery !== query)
				{
					return;
				}

				this.hasNextPageError = true;
			}
			finally
			{
				this.isLoadingNextPage = false;
			}
		},

		async retryNextPage(): Promise<void>
		{
			if (!this.hasNextPageError)
			{
				return;
			}

			// lowered first, otherwise loadNextPage() leaves by its own guard
			this.hasNextPageError = false;

			await this.loadNextPage();
		},
	},
});
