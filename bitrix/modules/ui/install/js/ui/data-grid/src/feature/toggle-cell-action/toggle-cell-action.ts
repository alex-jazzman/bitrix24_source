import { refreshRows } from '../load-rows/load-rows';
import { notifySaveError } from '../../lib/save-error/save-error';
import { type GridStore } from '../../model/grid/grid';
import { type CellAction, type GridDataSource, type GridRow, type RowId } from '../../model/grid/types';

/**
 * Flips a cell action such as pin at once, lets the data source answer with the row
 * and puts the action back if the source refuses. The source is told the state the switch
 * is to reach, so a second click before the row of the first comes back does not undo it.
 * An action that moves rows, as pinning does, reloads them and marks the row where it has gone.
 */
export async function toggleCellAction(
	grid: GridStore,
	dataSource: GridDataSource,
	rowId: RowId,
	columnId: string,
	actionId: string,
): Promise<void>
{
	const row = grid.rows.find((item: GridRow): boolean => item.id === rowId);
	const previous = row?.actions?.[columnId];
	const toggled = previous?.find((item: CellAction): boolean => item.id === actionId);
	if (!dataSource.cellAction || !previous || !toggled)
	{
		return;
	}

	const active = !toggled.active;
	grid.setCellActions(rowId, columnId, previous.map((action: CellAction): CellAction => {
		return action.id === actionId ? { ...action, active } : action;
	}));

	try
	{
		grid.replaceRow(await dataSource.cellAction(rowId, columnId, actionId, active));
	}
	catch (error)
	{
		grid.setCellActions(rowId, columnId, previous);
		notifySaveError(error);

		return;
	}

	if (toggled.reorder)
	{
		await refreshRows(grid, dataSource);
		grid.highlightRow(rowId);
	}
}
