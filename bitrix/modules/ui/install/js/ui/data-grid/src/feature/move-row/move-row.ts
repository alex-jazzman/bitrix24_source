import { notifySaveError } from '../../lib/save-error/save-error';
import { type DropSlot } from '../../lib/row-drag/drop-slots';
import { type GridStore } from '../../model/grid/grid';
import { type GridDataSource, type GridRow, type RowId, type RowMoveSnapshot } from '../../model/grid/types';
import { getRowsVersion, hasStaleGroupTotals, refreshGroupTotals } from '../load-rows/load-rows';

/**
 * The place a move goes to that is not seen: a group collapsed or not loaded, the children of a row closed or not
 * loaded. Null for a place in sight.
 */
export function getHiddenPlace(grid: GridStore, slot: DropSlot): { groupKey: string } | { parentId: RowId } | null
{
	const nodeKey = slot.nodeKey;
	if (nodeKey === null)
	{
		return null;
	}

	const isLoaded = Boolean(grid.nodes[nodeKey]);
	if (slot.parentId === null && slot.groupKey !== null)
	{
		return grid.collapsedGroupKeys.includes(slot.groupKey) || !isLoaded ? { groupKey: slot.groupKey } : null;
	}

	if (slot.parentId !== null)
	{
		return grid.isRowExpanded(slot.parentId) && isLoaded ? null : { parentId: slot.parentId };
	}

	return null;
}

/**
 * Saves a row, or the block of rows it leads, dragged to a slot, in one request. The rows stand in their new place at
 * once, the rows the source answers with replace them, and a refused move takes each row back to where it was, with
 * the counts; edits made meanwhile stay. Rows loaded anew meanwhile show the order of the source already and stay as
 * they are. A place not seen, such as a collapsed group, flashes; the totals of the groups are asked for anew after a
 * move between them. One move is saved at a time; a drop at the origin, a source without moveRow and a sorted list
 * move nothing. The error goes on to the caller, who tells the user.
 */
export async function moveRow(grid: GridStore, dataSource: GridDataSource, slot: DropSlot): Promise<void>
{
	const save = dataSource.moveRow?.bind(dataSource);
	if (slot.isOrigin || !save || !grid.canDragRows)
	{
		return;
	}

	grid.setMovingRow(slot.move.id);
	const rowsVersion = getRowsVersion(grid);
	const structureVersion = grid.structureVersion;
	const hidden = getHiddenPlace(grid, slot);
	const snapshots = grid.applyRowMove(slot);
	if (hidden && 'groupKey' in hidden)
	{
		grid.highlightGroup(hidden.groupKey);
	}
	else if (hidden)
	{
		grid.highlightRow(hidden.parentId);
	}

	try
	{
		const saved = await save(slot.move);
		saved.forEach((row: GridRow): void => grid.replaceRow(row));
	}
	catch (error)
	{
		if (snapshots && getRowsVersion(grid) === rowsVersion && grid.structureVersion === structureVersion)
		{
			grid.restoreRowMove(snapshots);
		}

		grid.setMovingRow(null);
		refreshTotals(grid, dataSource, false);

		throw error;
	}

	grid.setMovingRow(null);
	const changesGroup = (snapshot: RowMoveSnapshot): boolean => snapshot.groupColumnId !== null;
	refreshTotals(grid, dataSource, (snapshots ?? []).some(changesGroup));
}

/** The totals of the groups asked for anew after a move between groups, or after an answer older than a move. */
function refreshTotals(grid: GridStore, dataSource: GridDataSource, changesGroup: boolean): void
{
	if (changesGroup || hasStaleGroupTotals(grid))
	{
		void refreshGroupTotals(grid, dataSource);
	}
}

/** The same, for a component: a refused move is told to the user. False when the move failed. */
export async function dropRow(grid: GridStore, dataSource: GridDataSource, slot: DropSlot): Promise<boolean>
{
	try
	{
		await moveRow(grid, dataSource, slot);

		return true;
	}
	catch (error)
	{
		notifySaveError(error, 'UI_DATA_GRID_ROW_DRAG_ERROR');

		return false;
	}
}
