import { notifySaveError } from '../../lib/save-error/save-error';
import { type GridStore } from '../../model/grid/grid';
import { type GridDataSource, type GridGroup, type GridGroupMove } from '../../model/grid/types';
import { getRowsVersion } from '../load-rows/load-rows';

/** Whether a move leaves the group where it is: next to the same neighbour, or first already. */
function isOwnPlace(grid: GridStore, move: GridGroupMove): boolean
{
	const keys = grid.groups.map((group: GridGroup): string => group.key);
	const index = keys.indexOf(move.key);
	if (move.targetKey === null)
	{
		return index === 0;
	}

	const target = keys.indexOf(move.targetKey);

	return move.position === 'after' ? index === target + 1 : index === target - 1;
}

/**
 * Saves a group dragged by its header to its new place. The group, with its rows, stands there at once, and a refused
 * move puts the groups back in the order they had, unless they were loaded anew meanwhile. One move is saved at a time;
 * a drop at its own place, a source without moveGroup and the groups sorted by their column move nothing. The error
 * goes on to the caller.
 */
export async function moveGroup(grid: GridStore, dataSource: GridDataSource, move: GridGroupMove): Promise<void>
{
	const save = dataSource.moveGroup?.bind(dataSource);
	if (!save || !grid.canDragGroups || isOwnPlace(grid, move))
	{
		return;
	}

	grid.setMovingGroup(move.key);
	const rowsVersion = getRowsVersion(grid);
	const structureVersion = grid.structureVersion;
	const order = grid.applyGroupMove(move);
	try
	{
		await save(move);
	}
	catch (error)
	{
		// Groups loaded anew meanwhile show the order of the source already.
		if (order && getRowsVersion(grid) === rowsVersion && grid.structureVersion === structureVersion)
		{
			grid.restoreGroupMove(order);
		}

		throw error;
	}
	finally
	{
		grid.setMovingGroup(null);
	}
}

/** The same, for a component: a refused move is told to the user. False when the move failed. */
export async function dropGroup(grid: GridStore, dataSource: GridDataSource, move: GridGroupMove): Promise<boolean>
{
	try
	{
		await moveGroup(grid, dataSource, move);

		return true;
	}
	catch (error)
	{
		notifySaveError(error, 'UI_DATA_GRID_GROUP_DRAG_ERROR');

		return false;
	}
}
