import { Type } from 'main.core';

import { LoadingState, LoadOutcome, type LoadingStateValue, type LoadOutcomeValue } from '../../const/const';
import { getPageBatches, getTotalCount, type PageBatch } from '../../lib/page-range/page-range';
import { type GridStore } from '../../model/grid/grid';
import {
	type GridDataSource,
	type GridFetchOptions,
	type GridGroup,
	type GridGroupPage,
	type GridPage,
	type GridQuery,
	type GridRow,
	type RowId,
} from '../../model/grid/types';
import { refreshNodes } from '../load-node/load-node';
import { notifyLoadError } from './load-error';
import { fetchSettledPage, isSavingAnyMove, whenAllMovesSaved, whenMovesSaved } from './settled-page';

/** The most rows a controller gives in one page (Bitrix\UI\DataGrid\Query::MAX_PAGE_SIZE). */
const MAX_PAGE_SIZE = 100;
/** The pages of a refresh asked for at once: a deep feed has tens of them, and they would come all together. */
const REFRESH_CONCURRENCY = 3;
/** The groups of a page of them: the rows of each come apart, so a page of groups is light. */
export const GROUPS_PAGE_SIZE = 50;
/** The most groups a controller gives in one page (Bitrix\UI\DataGrid\Query::MAX_GROUPS_PAGE_SIZE). */
const MAX_GROUPS_PAGE_SIZE = 500;

type Hold = {
	promise: Promise<void>,
	release: () => void,
};

type Refresh = {
	/** The last request sent when the refresh was asked for: rows asked for after it are fresh enough. */
	askedAfter: number,
	/** The request of the pages the refresh is asking for now, 0 while it waits for a load. */
	attempt: number,
	promise: Promise<void>,
};

type Requests = {
	/** The last request sent: an answer to an earlier one is dropped, so fast paging never ends on a stale page. */
	latest: number,
	/** The request the placeholders are up for: only it takes them down. */
	loading: number,
	/** Aborts the last request, so that the server does not build rows that would be dropped. */
	abort: AbortController | null,
	/** Settles when the placeholders go down, whichever load took them over meanwhile. */
	hold: Hold | null,
	/** The request the oldest of the rows on screen came with. */
	shownSince: number,
	refresh: Refresh | null,
	/**
	 * The last request sent when the count of the rows went stale, null while it is fresh. Every load asks for
	 * the count until a later request brings it: a load that overtakes the refresh asked for it must not lose it.
	 */
	staleCountSince: number | null,
};

const requests: WeakMap<GridStore, Requests> = new WeakMap();

function getRequests(grid: GridStore): Requests
{
	let state = requests.get(grid);
	if (!state)
	{
		state = { latest: 0, loading: 0, abort: null, hold: null, shownSince: 0, refresh: null, staleCountSince: null };
		requests.set(grid, state);
	}

	return state;
}

function startRequest(grid: GridStore): number
{
	const state = getRequests(grid);
	state.abort?.abort();
	state.abort = new AbortController();
	state.latest += 1;

	return state.latest;
}

function getFetchOptions(grid: GridStore): GridFetchOptions
{
	return { signal: getRequests(grid).abort?.signal };
}

function isLatest(grid: GridStore, requestId: number): boolean
{
	return getRequests(grid).latest === requestId;
}

function markCountStale(grid: GridStore): void
{
	const state = getRequests(grid);
	state.staleCountSince = state.latest;
}

function isCountStale(grid: GridStore): boolean
{
	return getRequests(grid).staleCountSince !== null;
}

/** A count asked for before the rows changed tells nothing of them: only a later request makes it fresh. */
function takeCount(grid: GridStore, requestId: number, page: GridPage): void
{
	const state = getRequests(grid);
	if (state.staleCountSince !== null && requestId > state.staleCountSince && Type.isNumber(page.totalCount))
	{
		state.staleCountSince = null;
	}
}

function getLastPage(grid: GridStore, totalCount: number): number
{
	return Math.max(1, Math.ceil(totalCount / grid.pageSize));
}

function holdLoading(grid: GridStore, requestId: number, loading: LoadingStateValue): void
{
	const state = getRequests(grid);
	state.loading = requestId;
	if (!state.hold)
	{
		let release: () => void = (): void => {};
		const promise = new Promise<void>((resolve): void => {
			release = resolve;
		});
		state.hold = { promise, release };
	}

	grid.setLoading(loading);
}

function releaseLoading(grid: GridStore, requestId: number): void
{
	const state = getRequests(grid);
	if (state.loading === requestId)
	{
		grid.setLoading(LoadingState.Idle);
		state.hold?.release();
		state.hold = null;
	}
}

/**
 * The version of the rows on screen: it changes whenever they all come anew, by a load in place of them
 * or by a refresh, and stays while pages are added under them.
 */
export function getRowsVersion(grid: GridStore): number
{
	return getRequests(grid).shownSince;
}

/**
 * The last request of the rows sent so far: once the rows on screen come by a later one (getRowsVersion is past it),
 * whatever was asked for before it is older than they are.
 */
export function getLastRowsRequest(grid: GridStore): number
{
	return getRequests(grid).latest;
}

function getQuery(grid: GridStore, page: number, pageSize: number, withTotal: boolean): GridQuery
{
	const query: GridQuery = { page, pageSize, sort: grid.sort, columns: grid.visibleColumnIds, withTotal };
	if (grid.isTree)
	{
		query.tree = true;
	}

	return query;
}

/** A load asks for the count of the rows a refresh has not brought yet too. */
function getLoadQuery(grid: GridStore, page: number, withTotal: boolean): GridQuery
{
	return getQuery(grid, page, grid.pageSize, withTotal || isCountStale(grid));
}

/**
 * Puts the placeholders of the rows up at once, before the load that will replace them is sent,
 * as the page filter does while it saves its values. Whatever was under way is dropped. The
 * release takes them down unless a load has taken them over since.
 */
export function startReplacing(grid: GridStore): () => void
{
	const requestId = startRequest(grid);
	holdLoading(grid, requestId, LoadingState.Replace);

	return (): void => releaseLoading(grid, requestId);
}

/**
 * Reloads the rows on screen without placeholders, as after an action that moved rows or a column turned on:
 * every page loaded since the current one, so that a feed or "show more" keeps what it has shown. With
 * `withTotal` the count of the rows is asked for again, as after an action that may have taken rows out of the
 * list; else the rows are the same ones and the last page tells only whether there is more. A count asked for
 * is asked for by any load that comes first too, until one brings it. Pages that are gone give way to the last
 * page there is, as a load past the end does; a feed that has shrunk ends where its rows do.
 *
 * A load under way is not dropped for it: the refresh waits for its rows and follows them, since they were
 * asked for before what the refresh is for. A load sent meanwhile goes first, and the refresh asks again after
 * it unless its rows are all new. A refresh asked for while one is under way joins it.
 */
export function refreshRows(grid: GridStore, dataSource: GridDataSource, withTotal: boolean = false): Promise<void>
{
	const state = getRequests(grid);
	if (withTotal)
	{
		markCountStale(grid);
	}

	if (state.refresh)
	{
		const refresh = state.refresh;
		refresh.askedAfter = state.latest;
		// The pages on their way lack what has changed since they were asked for: they are asked for again.
		if (refresh.attempt === state.latest)
		{
			startRequest(grid);
		}

		return refresh.promise;
	}

	const refresh: Refresh = { askedAfter: state.latest, attempt: 0, promise: Promise.resolve() };
	state.refresh = refresh;
	refresh.promise = runRefresh(grid, dataSource).finally((): void => {
		state.refresh = null;
	});

	return refresh.promise;
}

/** The refresh under way, till it ends: the rows it asks for are all new, or it has failed. */
async function runRefresh(grid: GridStore, dataSource: GridDataSource): Promise<void>
{
	const state = getRequests(grid);
	const refresh = state.refresh as Refresh;
	for (;;)
	{
		refresh.attempt = 0;
		while (state.hold)
		{
			// eslint-disable-next-line no-await-in-loop
			await state.hold.promise;
		}

		if (state.shownSince > refresh.askedAfter)
		{
			return;
		}

		const refreshShown = isGrouped(grid, dataSource) ? refreshGroups : refreshPages;
		// eslint-disable-next-line no-await-in-loop
		const isDone = await refreshShown(grid, dataSource);
		if (isDone)
		{
			if (grid.isStructured)
			{
				// eslint-disable-next-line no-await-in-loop
				await refreshNodes(grid, dataSource);
			}

			return;
		}
	}
}

/** The rows come by the groups of a column: the source gives the groups, and the rows of each apart. */
function isGrouped(grid: GridStore, dataSource: GridDataSource): boolean
{
	return grid.grouping !== null && Type.isFunction(dataSource.fetchGroups);
}

function getGroupsQuery(grid: GridStore, page: number, pageSize: number): GridQuery
{
	return { ...getQuery(grid, page, pageSize, true), grouping: grid.grouping };
}

function getGroupsTotal(result: GridGroupPage, groups: GridGroup[]): number
{
	return result.totalCount ?? groups.reduce((count: number, group: GridGroup): number => count + group.count, 0);
}

/**
 * The groups loaded so far, asked for again in as few pages as the source gives: the rows loaded of the groups
 * that stay are kept for the nodes to refresh. False when a newer request or a move has overtaken it. The groups
 * asked for while a move of groups or rows is being saved, or with one made meanwhile, may be older than the move,
 * in its order and its counts: they are asked for again once it is saved.
 */
async function refreshGroups(grid: GridStore, dataSource: GridDataSource): Promise<boolean>
{
	if (isSavingAnyMove(grid))
	{
		await whenAllMovesSaved(grid);

		return false;
	}

	const moveVersion = grid.moveVersion;
	const refresh = getRequests(grid).refresh as Refresh;
	const requestId = startRequest(grid);
	refresh.attempt = requestId;
	const lastPage = Math.max(1, grid.lastLoadedPage);
	const shownCount = GROUPS_PAGE_SIZE * lastPage;
	// One page while the source gives them all at once, as many as were loaded, else pages of the most it gives.
	const batches = shownCount <= MAX_GROUPS_PAGE_SIZE
		? [{ page: 1, pageSize: shownCount }]
		: getPageBatches(1, lastPage, GROUPS_PAGE_SIZE, MAX_GROUPS_PAGE_SIZE);
	const groups: GridGroup[] = [];
	let result: GridGroupPage | null = null;
	try
	{
		for (const batch of batches)
		{
			// eslint-disable-next-line no-await-in-loop
			result = await (dataSource.fetchGroups as NonNullable<GridDataSource['fetchGroups']>)(
				getGroupsQuery(grid, batch.page, batch.pageSize),
				getFetchOptions(grid),
			);
			if (!isLatest(grid, requestId) || result === null)
			{
				return false;
			}

			groups.push(...result.groups);
			if (!result.hasMore)
			{
				break;
			}
		}
	}
	catch (error)
	{
		if (!isLatest(grid, requestId))
		{
			return false;
		}

		notifyLoadError(error);

		return true;
	}

	if (!isLatest(grid, requestId) || result === null || isSavingAnyMove(grid) || grid.moveVersion !== moveVersion)
	{
		return false;
	}

	// The last batch may reach past the pages loaded: the groups over them wait for "more", as they did.
	const shown = groups.slice(0, shownCount);
	grid.updateGroups(shown, getGroupsTotal(result, groups), groups.length > shownCount || Boolean(result.hasMore));
	getRequests(grid).staleCountSince = null;
	getRequests(grid).shownSince = requestId;

	return true;
}

/**
 * The counts and the totals of the groups loaded asked for anew, as after a row moved from one to another: their order,
 * their rows and the requests of the grid stay as they are. A failure, or a grouping changed meanwhile, leaves them.
 */
export async function refreshGroupTotals(grid: GridStore, dataSource: GridDataSource): Promise<void>
{
	if (!isGrouped(grid, dataSource))
	{
		return;
	}

	staleTotals.delete(grid);
	const version = grid.structureVersion;
	const moveVersion = grid.moveVersion;
	const lastPage = Math.max(1, grid.lastLoadedPage);
	const shownCount = GROUPS_PAGE_SIZE * lastPage;
	const batches = shownCount <= MAX_GROUPS_PAGE_SIZE
		? [{ page: 1, pageSize: shownCount }]
		: getPageBatches(1, lastPage, GROUPS_PAGE_SIZE, MAX_GROUPS_PAGE_SIZE);
	const groups: GridGroup[] = [];
	try
	{
		for (const batch of batches)
		{
			// eslint-disable-next-line no-await-in-loop
			const result = await (dataSource.fetchGroups as NonNullable<GridDataSource['fetchGroups']>)(
				getGroupsQuery(grid, batch.page, batch.pageSize),
			);
			groups.push(...(result?.groups ?? []));
			if (!result?.hasMore)
			{
				break;
			}
		}
	}
	catch
	{
		return;
	}

	if (grid.structureVersion !== version)
	{
		return;
	}

	// A move made meanwhile is not in the answer: its counts stay, and the totals are asked for again after it.
	if (grid.moveVersion === moveVersion)
	{
		grid.updateGroupTotals(groups);
	}
	else
	{
		staleTotals.add(grid);
	}
}

/** The grids whose totals came older than a move made meanwhile: they are to be asked for once the move ends. */
const staleTotals: WeakSet<GridStore> = new WeakSet();

export function hasStaleGroupTotals(grid: GridStore): boolean
{
	return staleTotals.has(grid);
}

/**
 * The first page of the groups in place of the rows, or the next page of them under those loaded. The rows of
 * the groups come apart, as the groups are shown (loadNode).
 */
async function loadGroups(
	grid: GridStore,
	dataSource: GridDataSource,
	append: boolean,
	onFailed: (() => void) | null,
): Promise<LoadOutcomeValue>
{
	const requestId = startRequest(grid);
	const page = append ? grid.lastLoadedPage + 1 : 1;
	holdLoading(grid, requestId, append ? LoadingState.Append : LoadingState.Replace);
	try
	{
		const result = await (dataSource.fetchGroups as NonNullable<GridDataSource['fetchGroups']>)(
			getGroupsQuery(grid, page, GROUPS_PAGE_SIZE),
			getFetchOptions(grid),
		);
		if (!isLatest(grid, requestId))
		{
			return LoadOutcome.Dropped;
		}

		const groups = append ? [...grid.groups, ...result.groups] : result.groups;
		if (!append)
		{
			grid.clearAdded();
		}

		grid.setGroups(result.groups, getGroupsTotal(result, groups), Boolean(result.hasMore), append);
		if (append)
		{
			grid.setLastLoadedPage(page);
		}
		else
		{
			grid.setPage(1);
			getRequests(grid).shownSince = requestId;
		}

		getRequests(grid).staleCountSince = null;
		grid.setLoadError(null);

		return LoadOutcome.Loaded;
	}
	catch (error)
	{
		if (!isLatest(grid, requestId))
		{
			return LoadOutcome.Dropped;
		}

		onFailed?.();
		grid.setLoadError(append ? LoadingState.Append : LoadingState.Replace);
		notifyLoadError(error);

		return LoadOutcome.Failed;
	}
	finally
	{
		releaseLoading(grid, requestId);
	}
}

/**
 * One attempt of the refresh under way: false when a newer request or a row move has overtaken it. The pages asked
 * for while a move is being saved, or with a row moved meanwhile, may be older than the move: they are asked for
 * again once it is saved.
 */
async function refreshPages(grid: GridStore, dataSource: GridDataSource): Promise<boolean>
{
	if (grid.movingRowId !== null)
	{
		await whenMovesSaved(grid);

		return false;
	}

	const moveVersion = grid.moveVersion;
	const refresh = getRequests(grid).refresh as Refresh;
	const requestId = startRequest(grid);
	refresh.attempt = requestId;
	const lastPage = Math.max(grid.page, grid.lastLoadedPage);
	const shownCount = (lastPage - grid.page + 1) * grid.pageSize;

	const batches = getPageBatches(grid.page, lastPage, grid.pageSize, MAX_PAGE_SIZE);
	const lastBatch = batches[batches.length - 1];
	const withTotal = isCountStale(grid);
	const options = getFetchOptions(grid);
	let results: GridPage[] = [];
	try
	{
		results = await fetchBatches(
			batches,
			(batch: PageBatch): Promise<GridPage> => {
				// The count of the list is the same whatever page tells it: the last one, which tells where the list ends.
				const query = getQuery(grid, batch.page, batch.pageSize, withTotal && batch === lastBatch);

				return dataSource.fetch(query, options);
			},
			(): boolean => isLatest(grid, requestId),
		);
	}
	catch (error)
	{
		if (!isLatest(grid, requestId))
		{
			return false;
		}

		notifyLoadError(error);

		return true;
	}

	if (!isLatest(grid, requestId) || grid.movingRowId !== null || grid.moveVersion !== moveVersion)
	{
		return false;
	}

	const seen: Set<RowId> = new Set();
	const shown = results.flatMap((result: GridPage): GridRow[] => result.rows).slice(0, shownCount);
	const rows = shown.filter((row: GridRow): boolean => {
		const isNew = !seen.has(row.id);
		seen.add(row.id);

		return isNew;
	});
	const last = batches[results.length - 1];
	const lastResult = results[results.length - 1];
	const totalCount = last
		? getTotalCount(lastResult, (last.page - 1) * last.pageSize, last.pageSize, grid.totalCount)
		: grid.totalCount;
	if (rows.length === 0 && grid.page > getLastPage(grid, totalCount))
	{
		const onScreen = { page: grid.page, lastLoadedPage: grid.lastLoadedPage };
		const outcome = await loadLastPage(grid, dataSource, totalCount, (): void => grid.$patch(onScreen));

		// The rows of the last page are fresh for the refresh unless it has been asked for again meanwhile.
		return outcome === LoadOutcome.Failed;
	}

	grid.setRows(rows, totalCount);
	grid.setLastLoadedPage(Math.max(grid.page, Math.min(lastPage, grid.pageCount)));
	if (lastResult)
	{
		takeCount(grid, requestId, lastResult);
	}
	getRequests(grid).shownSince = requestId;

	return true;
}

/** The last page there is in place of one past the end: the rows before it are gone too, so they are counted anew. */
function loadLastPage(
	grid: GridStore,
	dataSource: GridDataSource,
	totalCount: number,
	onFailed: (() => void) | null,
): Promise<LoadOutcomeValue>
{
	grid.setPage(getLastPage(grid, totalCount));

	return loadRows(grid, dataSource, false, true, onFailed);
}

/**
 * The pages in their order, a few at a time. A refresh overtaken by a newer load or failed on a page
 * asks for no more of them.
 */
async function fetchBatches(
	batches: PageBatch[],
	fetchBatch: (batch: PageBatch) => Promise<GridPage>,
	isCurrent: () => boolean,
): Promise<GridPage[]>
{
	const results: GridPage[] = [];
	let next = 0;
	let failed = false;
	const work = async (): Promise<void> => {
		while (next < batches.length && !failed && isCurrent())
		{
			const index = next;
			next += 1;
			try
			{
				// eslint-disable-next-line no-await-in-loop
				results[index] = await fetchBatch(batches[index]);
			}
			catch (error)
			{
				failed = true;
				throw error;
			}
		}
	};

	await Promise.all(Array.from({ length: Math.min(REFRESH_CONCURRENCY, batches.length) }, work));

	return results;
}

/**
 * Loads the current page of the grid in place of the rows, or the page after the last one loaded
 * under them. A page past the end, as after the rows of the last page were deleted, gives way to
 * the last page there is. A failed load leaves the rows as they were, tells the user and stays
 * failed until a load succeeds: a feed does not ask for the page again by itself.
 *
 * The count of the rows is asked for only when it may have changed: a new filter, sort or a changed
 * list, or a count a refresh has not brought yet. The next page of the same list keeps the count known
 * and learns only whether there is more.
 *
 * `onFailed` puts back what the rows on screen were loaded by, before anything that waits for the load,
 * as a refresh does, goes on.
 */
export function loadRows(
	grid: GridStore,
	dataSource: GridDataSource,
	append: boolean = false,
	withTotal: boolean = !append,
	onFailed: (() => void) | null = null,
): Promise<LoadOutcomeValue>
{
	if (isGrouped(grid, dataSource))
	{
		return loadGroups(grid, dataSource, append, onFailed);
	}

	return loadPage(grid, dataSource, append, withTotal, onFailed);
}

/**
 * The page the next rows of the list begin on. The rows moved from its top, as under a parent, pull its rows up,
 * those moved to it push them down: the page that holds the first row not shown yet, which may repeat some rows shown.
 */
function getNextTopPage(lastLoadedPage: number, pageSize: number, topShift: number): number
{
	return Math.max(1, Math.floor((lastLoadedPage * pageSize + topShift) / pageSize) + 1);
}

/** A page of the rows of the list, in place of those on screen or under them (loadRows). */
async function loadPage(
	grid: GridStore,
	dataSource: GridDataSource,
	append: boolean,
	withTotal: boolean,
	onFailed: (() => void) | null,
): Promise<LoadOutcomeValue>
{
	const requestId = startRequest(grid);
	let page = grid.page;
	holdLoading(grid, requestId, append ? LoadingState.Append : LoadingState.Replace);

	try
	{
		const fetchPage = (): Promise<GridPage> => {
			if (append)
			{
				// The rows as the moves before the page left them: the page that holds the first row not shown yet.
				page = getNextTopPage(grid.lastLoadedPage, grid.pageSize, grid.topShift);
			}

			return dataSource.fetch(getLoadQuery(grid, page, withTotal), getFetchOptions(grid));
		};
		// The next page is asked for once no move is being saved, and again after a move made during it.
		const result = append
			? await fetchSettledPage(grid, fetchPage, (): boolean => isLatest(grid, requestId))
			: await fetchPage();
		if (!isLatest(grid, requestId))
		{
			return LoadOutcome.Dropped;
		}

		const totalCount = getTotalCount(result, (page - 1) * grid.pageSize, grid.pageSize, grid.totalCount);
		if (!append && result.rows.length === 0 && page > getLastPage(grid, totalCount))
		{
			return await loadLastPage(grid, dataSource, totalCount, onFailed);
		}

		if (append)
		{
			grid.appendRows(result.rows, totalCount);
			grid.setLastLoadedPage(page);
		}
		else
		{
			if (grid.isTree)
			{
				// The children loaded under the rows of the last query belong to none of the rows to come; they stay
				// until those come, so that a failed load leaves the tree as it was.
				grid.clearStructure();
			}

			// The rows added on the page take their places among the rows loaded anew, if the query finds them.
			grid.clearAdded();
			grid.setRows(result.rows, totalCount);
			grid.setPage(page);
			getRequests(grid).shownSince = requestId;
		}
		takeCount(grid, requestId, result);
		grid.setLoadError(null);

		return LoadOutcome.Loaded;
	}
	catch (error)
	{
		if (!isLatest(grid, requestId))
		{
			return LoadOutcome.Dropped;
		}

		onFailed?.();
		grid.setLoadError(append ? LoadingState.Append : LoadingState.Replace);
		notifyLoadError(error);

		return LoadOutcome.Failed;
	}
	finally
	{
		releaseLoading(grid, requestId);
	}
}
