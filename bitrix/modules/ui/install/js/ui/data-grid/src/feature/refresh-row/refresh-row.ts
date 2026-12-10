import { RowRefreshOutcome, type RowRefreshOutcomeValue } from '../../const/const';
import { type GridStore } from '../../model/grid/grid';
import { type CellValue, type GridDataSource, type GridRow, type RowId } from '../../model/grid/types';
import { getLastRowsRequest, getRowsVersion } from '../load-rows/load-rows';
import { getSavingColumns } from '../update-cell/update-cell';
import { isOlderThanRow, markRowVersion, startRowRequest } from './row-version';

/** The refreshes of each row on their way, by the id of the row as a string: the row is busy till the last one ends. */
const refreshes: WeakMap<GridStore, Map<string, number>> = new WeakMap();

function holdRow(grid: GridStore, rowId: RowId, delta: 1 | -1): void
{
	let rows = refreshes.get(grid);
	if (!rows)
	{
		rows = new Map();
		refreshes.set(grid, rows);
	}

	const id = String(rowId);
	const count = (rows.get(id) ?? 0) + delta;
	if (count > 0)
	{
		rows.set(id, count);
	}
	else
	{
		rows.delete(id);
	}

	grid.setRowRefreshing(rowId, count > 0);
}

/** The cells of a row the user is editing or saving: an answer that knows nothing of the edit leaves them alone. */
function getEditedColumns(grid: GridStore, rowId: RowId): string[]
{
	const columns = getSavingColumns(grid, rowId);
	const editing = grid.editingCell;
	if (editing && String(editing.rowId) === String(rowId))
	{
		columns.push(editing.columnId);
	}

	return columns;
}

/**
 * Puts a row in place of the one on screen with its id, as new as the answer to the request given; the cells the user
 * is editing or saving keep what they show. False when the row is not on screen.
 */
export function putRow(grid: GridStore, row: GridRow, request: number): boolean
{
	const current = grid.rows.find((item: GridRow): boolean => String(item.id) === String(row.id));
	if (!current)
	{
		return false;
	}

	const values: { [columnId: string]: CellValue } = { ...row.values };
	getEditedColumns(grid, current.id).forEach((columnId: string): void => {
		if (columnId in current.values)
		{
			values[columnId] = current.values[columnId];
		}
	});
	grid.replaceRow({ ...row, id: current.id, values });
	markRowVersion(grid, current.id, request);

	return true;
}

/** A row put by the host, as by a pull event: it is newer than any answer on its way. */
export function putHostRow(grid: GridStore, row: GridRow): boolean
{
	return putRow(grid, row, startRowRequest());
}

/**
 * Asks the source for a row once more and puts it in place of the one on screen; the row is busy meanwhile. The answer
 * is dropped when it is older than the row on screen: the rows came anew after it was asked for, or the row came by a
 * later request, as a later refresh of it, a save of its cell or a row the host put. Of several refreshes of a row,
 * the last one asked for stays, whatever order they come in. The error of a refresh dropped goes nowhere; the error
 * of the others goes on to the caller. For a source with fetchRow.
 */
export async function refreshRow(
	grid: GridStore,
	dataSource: GridDataSource,
	rowId: RowId,
): Promise<RowRefreshOutcomeValue>
{
	const rowsRequest = getLastRowsRequest(grid);
	const request = startRowRequest();
	const isDropped = (): boolean => getRowsVersion(grid) > rowsRequest || isOlderThanRow(grid, rowId, request);
	holdRow(grid, rowId, 1);
	try
	{
		const row = await (dataSource.fetchRow as NonNullable<GridDataSource['fetchRow']>)(rowId);
		if (isDropped())
		{
			return RowRefreshOutcome.Dropped;
		}

		return putRow(grid, row, request) ? RowRefreshOutcome.Refreshed : RowRefreshOutcome.Dropped;
	}
	catch (error)
	{
		if (isDropped())
		{
			return RowRefreshOutcome.Dropped;
		}

		throw error;
	}
	finally
	{
		holdRow(grid, rowId, -1);
	}
}
