import { defineStore } from 'ui.vue3.pinia';

import { getErrorCode } from '../../../shared/utils/response';
import {
	fragmentLibraryApi,
	FragmentLibraryErrorCode,
	isSurfaceRefusal,
	type FragmentListItem,
	type StockFragmentListItem,
} from '../api/fragment-library-api';

type FragmentLibraryState = {
	items: Array<FragmentListItem>,
	hasMore: boolean,
	isLoading: boolean,
	errorCode: ?string,
	lastFetchId: number,
	stockItems: Array<StockFragmentListItem>,
	isStockLoading: boolean,
	stockErrorCode: ?string,
	lastStockFetchId: number,
};

/** How many rows one page of the library holds; the server refuses anything above its own ceiling. */
const PAGE_SIZE = 20;

export const useFragmentLibraryStore = defineStore('bizprocdesigner-editor-fragment-library', {
	state: (): FragmentLibraryState => ({
		items: [],
		hasMore: false,
		isLoading: false,
		errorCode: null,
		lastFetchId: 0,
		stockItems: [],
		isStockLoading: false,
		stockErrorCode: null,
		lastStockFetchId: 0,
	}),
	getters:
	{
		isEmpty: (state: FragmentLibraryState): boolean => {
			return !state.isLoading
				&& !state.isStockLoading
				&& state.errorCode === null
				&& state.stockErrorCode === null
				&& state.items.length === 0
				&& state.stockItems.length === 0
			;
		},
		isSurfaceUnavailable: (state: FragmentLibraryState): boolean => {
			return isSurfaceRefusal(state.errorCode) || isSurfaceRefusal(state.stockErrorCode);
		},
	},
	actions:
	{
		/**
		 * The list is never kept between openings of the window: other people add and remove fragments,
		 * so what was read the last time is shown to nobody, not even for a frame.
		 */
		async loadFirstPage(): Promise<void>
		{
			this.items = [];
			this.hasMore = false;

			await this.loadPage(0);
		},
		/**
		 * The stock set is read anew on every opening as well: a new version of the module may change it.
		 * It is never paged, and the rows of the employees do not depend on it.
		 */
		async loadStock(): Promise<void>
		{
			const fetchId = ++this.lastStockFetchId;
			this.stockItems = [];
			this.isStockLoading = true;
			this.stockErrorCode = null;
			try
			{
				const items = await fragmentLibraryApi.listStock();
				if (this.lastStockFetchId !== fetchId)
				{
					return;
				}

				this.stockItems = items;
			}
			catch (error)
			{
				if (this.lastStockFetchId !== fetchId)
				{
					return;
				}

				this.stockErrorCode = getErrorCode(error) ?? FragmentLibraryErrorCode.unknown;
			}
			finally
			{
				if (this.lastStockFetchId === fetchId)
				{
					this.isStockLoading = false;
				}
			}
		},
		async loadMore(): Promise<void>
		{
			if (this.isLoading || !this.hasMore)
			{
				return;
			}

			await this.loadPage(this.items.length);
		},
		async loadPage(offset: number): Promise<void>
		{
			const fetchId = ++this.lastFetchId;
			this.isLoading = true;
			this.errorCode = null;
			try
			{
				const page = await fragmentLibraryApi.list(PAGE_SIZE, offset);
				if (this.lastFetchId !== fetchId)
				{
					return;
				}

				this.items = offset === 0 ? page.items : [...this.items, ...page.items];
				this.hasMore = page.hasMore;
			}
			catch (error)
			{
				if (this.lastFetchId !== fetchId)
				{
					return;
				}

				// The rows already read stay on the screen: a page that did not load leaves the earlier
				// ones usable, and `hasMore` still offers the retry.
				this.errorCode = getErrorCode(error) ?? FragmentLibraryErrorCode.unknown;
			}
			finally
			{
				if (this.lastFetchId === fetchId)
				{
					this.isLoading = false;
				}
			}
		},
		/**
		 * The row as the server answered with it after a change of its own. The list is the one place the
		 * rows of the library live, so a window showing them never edits a row of its own. A stock fragment
		 * is never changed, so neither this nor the removal looks at the stock set.
		 */
		applyItem(item: FragmentListItem): void
		{
			const index = this.items.findIndex((row) => row.id === item.id);
			if (index !== -1)
			{
				this.items.splice(index, 1, item);
			}
		},
		removeItem(id: number): void
		{
			this.items = this.items.filter((item) => item.id !== id);
		},
		/**
		 * A refusal about the surface, met by an action of a row. It is not fixable there, so it is told
		 * here: the window says the same about it as a failed reading of the list does.
		 */
		markSurfaceUnavailable(errorCode: string): void
		{
			this.errorCode = errorCode;
		},
	},
});
