import {
	LoadingState,
	LoadOutcome,
	SortDirection,
	type LoadOutcomeValue,
	type SortDirectionValue,
} from '../../const/const';
import { type GridStore } from '../../model/grid/grid';
import { type GridDataSource } from '../../model/grid/types';
import { getRowsVersion, loadRows } from '../load-rows/load-rows';

type QueryState = Pick<
	GridStore,
	| 'sort' | 'page' | 'lastLoadedPage' | 'topShift' | 'pageSize'
	| 'selectedIds' | 'isAllSelected' | 'selectionAnchorId'
>;

/**
 * What the rows on screen were loaded by, with the selection made on them. Taken by the first change
 * after they came and kept by the version of the rows while the changes after it have not loaded:
 * the store has the last change by then, whose rows may never come.
 */
const shownStates: WeakMap<GridStore, { version: number, state: QueryState }> = new WeakMap();

function getShownState(grid: GridStore): QueryState
{
	const version = getRowsVersion(grid);
	const kept = shownStates.get(grid);
	if (kept?.version === version)
	{
		return kept.state;
	}

	const state = {
		sort: grid.sort,
		page: grid.page,
		lastLoadedPage: grid.lastLoadedPage,
		topShift: grid.topShift,
		pageSize: grid.pageSize,
		selectedIds: grid.selectedIds,
		isAllSelected: grid.isAllSelected,
		selectionAnchorId: grid.selectionAnchorId,
	};
	shownStates.set(grid, { version, state });

	return state;
}

/**
 * Changes what the grid asks for and loads it. A load that fails puts the sort, the page and the
 * selection back as the rows on screen were loaded, so that they keep matching them, however many
 * changes have been dropped since. `withTotal` asks for the count of the rows again: a new sort
 * refreshes it, another page of the same list does not.
 */
async function changeQuery(
	grid: GridStore,
	dataSource: GridDataSource,
	change: () => void,
	withTotal: boolean,
): Promise<LoadOutcomeValue>
{
	const shown = getShownState(grid);

	change();
	grid.clearSelection();
	const outcome = await loadRows(grid, dataSource, false, withTotal, (): void => grid.$patch(shown));
	// A change overtaken by a newer one leaves the state to it; else the state is the one on screen now.
	if (outcome !== LoadOutcome.Dropped)
	{
		shownStates.delete(grid);
	}

	return outcome;
}

export async function sortByColumn(
	grid: GridStore,
	dataSource: GridDataSource,
	columnId: string,
	direction: SortDirectionValue | null = null,
): Promise<void>
{
	// The column of the order of the source toggles from it, as from a sort of the user.
	const shown = grid.shownSort;
	const toggled = shown?.columnId === columnId && shown.direction === SortDirection.Asc
		? SortDirection.Desc
		: SortDirection.Asc;

	await changeQuery(grid, dataSource, (): void => {
		grid.setSort({ columnId, direction: direction ?? toggled });
		grid.setPage(1);
	}, true);
}

/** The rows in the order of the source again, from the first page. */
export async function clearSort(grid: GridStore, dataSource: GridDataSource): Promise<void>
{
	await changeQuery(grid, dataSource, (): void => {
		grid.setSort(null);
		grid.setPage(1);
	}, true);
}

export async function goToPage(grid: GridStore, dataSource: GridDataSource, page: number): Promise<void>
{
	await changeQuery(grid, dataSource, (): void => {
		grid.setPage(Math.min(Math.max(1, page), grid.pageCount));
	}, false);
}

/**
 * A page asked for from outside the grid, whose count of the rows may be stale by then: the page is not held to the
 * count known, it is counted anew, and a page past the end gives way to the last one there is. The deepest page the
 * source gives is the limit, a number that is not finite is the first page. The page on screen is loaded anew too.
 */
export function goToCountedPage(grid: GridStore, dataSource: GridDataSource, page: number): Promise<LoadOutcomeValue>
{
	const deepest = grid.maxOffset === null ? Infinity : Math.floor(grid.maxOffset / grid.pageSize) + 1;
	const asked = Number.isFinite(page) ? Math.floor(page) : 1;

	return changeQuery(grid, dataSource, (): void => {
		grid.setPage(Math.min(Math.max(1, asked), deepest));
	}, true);
}

export async function changePageSize(grid: GridStore, dataSource: GridDataSource, pageSize: number): Promise<void>
{
	await changeQuery(grid, dataSource, (): void => {
		grid.setPageSize(pageSize);
		grid.setPage(1);
	}, false);
}

/** The next page under the rows; nothing while a load is under way, the rows it brings may be others. */
export async function showMore(grid: GridStore, dataSource: GridDataSource): Promise<void>
{
	if (!grid.isLoading)
	{
		await loadRows(grid, dataSource, true);
	}
}

/** Asks again for what failed to load: the next page of a feed, or the rows themselves with their count. */
export async function retryLoad(grid: GridStore, dataSource: GridDataSource): Promise<void>
{
	const append = grid.loadError === LoadingState.Append;
	grid.setLoadError(null);
	await loadRows(grid, dataSource, append);
}
