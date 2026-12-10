import { type GridStore } from '../../model/grid/grid';
import { type RowId } from '../../model/grid/types';

/**
 * The requests of single rows, in the order they are sent, over all the grids: the refreshes, the saves of cells,
 * and the rows the host puts itself, which are newer than any answer on its way.
 */
let lastRequest: number = 0;

/** The request the row on screen came by, by the id of the row as a string. */
const versions: WeakMap<GridStore, Map<string, number>> = new WeakMap();

export function startRowRequest(): number
{
	lastRequest += 1;

	return lastRequest;
}

/** The row on screen is as new as the answer to the request given, or newer. */
export function markRowVersion(grid: GridStore, rowId: RowId, request: number): void
{
	let rows = versions.get(grid);
	if (!rows)
	{
		rows = new Map();
		versions.set(grid, rows);
	}

	const id = String(rowId);
	rows.set(id, Math.max(rows.get(id) ?? 0, request));
}

/** The answer to the request given is older than the row on screen: it came by a request sent after it. */
export function isOlderThanRow(grid: GridStore, rowId: RowId, request: number): boolean
{
	return (versions.get(grid)?.get(String(rowId)) ?? 0) > request;
}
