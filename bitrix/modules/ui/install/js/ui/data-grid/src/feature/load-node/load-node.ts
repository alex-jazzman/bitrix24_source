import { NodeStatus } from '../../const/const';
import { getGroupNodeKey, getRowNodeKey } from '../../lib/body-entries/body-entries';
import { type GridStore } from '../../model/grid/grid';
import {
	type GridDataSource,
	type GridGroup,
	type GridNode,
	type GridPage,
	type GridQuery,
	type GridRow,
	type RowId,
} from '../../model/grid/types';
import { notifyLoadError } from '../load-rows/load-error';
import { fetchSettledPage, whenMovesSaved } from '../load-rows/settled-page';

/** The pages of the nodes asked for at once: a screen of collapsed groups opened together asks for each of them. */
const NODE_CONCURRENCY = 4;
/** The most rows a controller gives in one page (Bitrix\UI\DataGrid\Query::MAX_PAGE_SIZE). */
const MAX_PAGE_SIZE = 100;

type NodeQueue = {
	running: number,
	waiting: Array<() => void>,
};

const queues: WeakMap<GridStore, NodeQueue> = new WeakMap();

async function takeTurn<T>(grid: GridStore, work: () => Promise<T>): Promise<T>
{
	let queue = queues.get(grid);
	if (!queue)
	{
		queue = { running: 0, waiting: [] };
		queues.set(grid, queue);
	}

	const current = queue;
	if (current.running >= NODE_CONCURRENCY)
	{
		await new Promise<void>((resolve): void => {
			current.waiting.push(resolve);
		});
	}

	current.running++;
	try
	{
		return await work();
	}
	finally
	{
		current.running--;
		current.waiting.shift()?.();
	}
}

function findGroup(grid: GridStore, groupKey: string): GridGroup | null
{
	return grid.groups.find((group: GridGroup): boolean => group.key === groupKey) ?? null;
}

function findRow(grid: GridStore, rowId: string): GridRow | null
{
	return grid.rows.find((row: GridRow): boolean => String(row.id) === rowId) ?? null;
}

/** How many rows a node has before its first page tells: the count of its group or the children of its row. */
function getExpectedTotal(grid: GridStore, nodeKey: string): number
{
	const id = nodeKey.slice(2);
	if (nodeKey.startsWith('g:'))
	{
		return findGroup(grid, id)?.count ?? 0;
	}

	return findRow(grid, id)?.childCount ?? 0;
}

/**
 * The page the next rows of a node begin on. The rows moved out of it pull its rows up, those moved in push them
 * down: the page that holds the first row not shown yet, which may repeat some rows shown.
 */
function getNextPage(node: GridNode, pageSize: number): number
{
	const shift = node.shift ?? 0;

	return Math.max(1, Math.floor((node.loadedPages * pageSize + shift) / pageSize) + 1);
}

/** The rows moved into a node and out of it while its page was asked for: those moved in stay where they are. */
function getMovedMeanwhile(start: GridNode, current: GridNode): { came: Set<string>, left: Set<string> }
{
	const before = new Set(start.ids.map(String));
	const now = new Set(current.ids.map(String));

	return {
		came: new Set([...now].filter((id: string): boolean => !before.has(id))),
		left: new Set([...before].filter((id: string): boolean => !now.has(id))),
	};
}

/** The query of the grid narrowed to the rows of a group or to the children of a row. */
function getNodeQuery(grid: GridStore, nodeKey: string, page: number, pageSize: number): GridQuery
{
	const query: GridQuery = {
		page,
		pageSize,
		sort: grid.sort,
		columns: grid.visibleColumnIds,
		withTotal: true,
	};
	if (grid.isTree)
	{
		query.tree = true;
	}

	if (nodeKey.startsWith('g:'))
	{
		query.grouping = grid.grouping;
		query.group = nodeKey.slice(2);
	}
	else
	{
		const row = findRow(grid, nodeKey.slice(2));
		query.parentId = (row?.id ?? nodeKey.slice(2)) as RowId;
	}

	return query;
}

/**
 * Loads the first page of the rows of a group or of the children of a row, or the next one under those loaded.
 * A node being loaded is not asked for again; a page that comes after the groups or the tree were loaded anew is
 * dropped. A failed page leaves the node failed, for its row to ask for it again. A page is asked for once no move is
 * being saved, and again when a row is moved during it (fetchSettledPage): the rows moved into the node or out of it
 * meanwhile stay where the move put them.
 */
export async function loadNode(
	grid: GridStore,
	dataSource: GridDataSource,
	nodeKey: string,
	append: boolean = false,
): Promise<void>
{
	const node = grid.nodes[nodeKey];
	if (node?.status === NodeStatus.Loading)
	{
		return;
	}

	const version = grid.structureVersion;
	grid.setNodeStatus(nodeKey, NodeStatus.Loading, node?.total ?? getExpectedTotal(grid, nodeKey));
	const start = grid.nodes[nodeKey];
	let page = 1;
	let shown: Set<string> = new Set();
	try
	{
		const result: GridPage = await fetchSettledPage(grid, (): Promise<GridPage> => {
			// The rows as the moves before the page left them: the page that holds the first row not shown yet.
			const current = grid.nodes[nodeKey] ?? start;
			page = append && node ? getNextPage(current, grid.pageSize) : 1;
			shown = new Set(append && (current.shift ?? 0) > 0 ? current.ids.map(String) : []);

			return takeTurn(grid, (): Promise<GridPage> => {
				if (grid.structureVersion !== version)
				{
					return Promise.resolve({ rows: [] });
				}

				return dataSource.fetch(getNodeQuery(grid, nodeKey, page, grid.pageSize));
			});
		}, (): boolean => grid.structureVersion === version);
		if (grid.structureVersion !== version)
		{
			return;
		}

		const loaded = (page - 1) * grid.pageSize + result.rows.length;
		const total = result.totalCount ?? (result.hasMore ? loaded + 1 : loaded);
		const moved = getMovedMeanwhile(start, grid.nodes[nodeKey] ?? start);
		// The rows moved into the node push its rows down: those the page repeats stay where they are shown.
		const rows = result.rows.filter((row: GridRow): boolean => {
			const id = String(row.id);

			return !shown.has(id) && !moved.came.has(id) && !moved.left.has(id);
		});
		const kept = (grid.nodes[nodeKey]?.ids ?? []).filter((id: RowId): boolean => moved.came.has(String(id)));
		grid.setNodeRows(nodeKey, rows, total, page, kept);
	}
	catch (error)
	{
		if (grid.structureVersion === version)
		{
			grid.setNodeStatus(nodeKey, NodeStatus.Failed);
			notifyLoadError(error);
		}
	}
}

/** Expands a row to its children, loading them the first time, or collapses it. */
export function toggleRow(grid: GridStore, dataSource: GridDataSource, rowId: RowId): void
{
	grid.toggleRowExpanded(rowId);
	const nodeKey = getRowNodeKey(rowId);
	if (grid.isRowExpanded(rowId) && !grid.nodes[nodeKey])
	{
		void loadNode(grid, dataSource, nodeKey);
	}
}

/** Expands a group, loading its rows the first time, or collapses it. */
export function toggleGroup(grid: GridStore, dataSource: GridDataSource, groupKey: string): void
{
	grid.toggleGroup(groupKey);
	if (grid.collapsedGroupKeys.includes(groupKey))
	{
		grid.forgetCascade([groupKey]);

		return;
	}

	cascadeGroups(grid, [groupKey]);
	const nodeKey = getGroupNodeKey(groupKey);
	if (!grid.nodes[nodeKey])
	{
		void loadNode(grid, dataSource, nodeKey);
	}
}

/**
 * How long the rows rendered for a group just expanded come in as a cascade, ms: the rows of its first page loaded
 * meanwhile too, those a scroll brings later as they are.
 */
const CASCADE_WINDOW = 500;

/** The last cascade of each group: the timer of an earlier one leaves the moment of a group expanded again whole. */
const cascadeMarks: WeakMap<GridStore, Map<string, number>> = new WeakMap();
let lastCascadeMark = 0;

/** The rows of the groups the user has just expanded come in as a cascade (body-row.css) for a moment. */
export function cascadeGroups(grid: GridStore, groupKeys: string[]): void
{
	if (groupKeys.length === 0)
	{
		return;
	}

	lastCascadeMark += 1;
	const mark = lastCascadeMark;
	const marks = cascadeMarks.get(grid) ?? new Map();
	cascadeMarks.set(grid, marks);
	groupKeys.forEach((key: string): void => {
		marks.set(key, mark);
	});
	grid.markCascade(groupKeys);
	setTimeout((): void => {
		const ended = groupKeys.filter((key: string): boolean => marks.get(key) === mark);
		ended.forEach((key: string): void => {
			marks.delete(key);
		});
		grid.forgetCascade(ended);
	}, CASCADE_WINDOW);
}

/**
 * Loads anew the pages loaded of every node, as after an action that changed the rows: the rows of the groups
 * and the children of the rows come in one page each, as many rows as were shown. The nodes of the groups gone
 * are gone already; a node failed is left for its row to ask for again, and a node whose next page came or was
 * asked for meanwhile, or a row was moved into or out of, keeps its rows. The pages are asked for once no move is
 * being saved: a page asked for during the save may be older than the move.
 */
export async function refreshNodes(grid: GridStore, dataSource: GridDataSource): Promise<void>
{
	if (grid.movingRowId !== null)
	{
		await whenMovesSaved(grid);
	}

	const version = grid.structureVersion;
	const nodes = Object.entries(grid.nodes).filter(([, node]): boolean => {
		return node.status === NodeStatus.Idle && node.loadedPages > 0;
	});
	await Promise.all(nodes.map(async ([nodeKey, node]): Promise<void> => {
		// A controller gives a hundred rows at most: a node shown deeper keeps the pages that fit in them.
		const pages = Math.max(1, Math.min(node.loadedPages, Math.floor(MAX_PAGE_SIZE / grid.pageSize)));
		const pageSize = grid.pageSize * pages;
		try
		{
			const result = await takeTurn(grid, (): Promise<GridPage> => {
				return dataSource.fetch(getNodeQuery(grid, nodeKey, 1, pageSize));
			});
			// A page the user loaded or asked for meanwhile is newer than this refresh: the node keeps it.
			// So is a node a row was moved into or out of meanwhile: the page may be older than the move.
			const current = grid.nodes[nodeKey];
			const isChanged = !current || current.status !== NodeStatus.Idle || current.loadedPages !== node.loadedPages
				|| current.ids !== node.ids;
			if (grid.structureVersion !== version || isChanged)
			{
				return;
			}

			grid.setNodeRows(nodeKey, result.rows, result.totalCount ?? result.rows.length, 1);
			grid.setNodeStatus(nodeKey, NodeStatus.Idle);
			// The rows shown count as the pages they were loaded by, for the next page to follow them.
			grid.setNodePages(nodeKey, pages);
		}
		catch
		{
			// The rows on screen stay as they were: a refresh in the background does not trouble the user.
		}
	}));
}
