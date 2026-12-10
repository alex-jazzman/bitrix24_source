import { watch } from 'ui.vue3';

import { type GridStore } from '../../model/grid/grid';

function whenSaved(isSaving: () => boolean): Promise<void>
{
	if (!isSaving())
	{
		return Promise.resolve();
	}

	return new Promise((resolve): void => {
		const stop = watch(isSaving, (saving: boolean): void => {
			if (!saving)
			{
				stop();
				resolve();
			}
		}, { flush: 'sync' });
	});
}

/** Waits until no row move is being saved: the source has every move the grid shows, and no other. */
export function whenMovesSaved(grid: GridStore): Promise<void>
{
	return whenSaved((): boolean => grid.movingRowId !== null);
}

/** Whether a move of rows or of groups is being saved: the groups the source gives meanwhile may be older than it. */
export function isSavingAnyMove(grid: GridStore): boolean
{
	return grid.movingRowId !== null || grid.movingGroupKey !== null;
}

/** Waits until no move of rows or of groups is being saved: their order and counts are the source's own. */
export function whenAllMovesSaved(grid: GridStore): Promise<void>
{
	return whenSaved((): boolean => isSavingAnyMove(grid));
}

/**
 * A page of the rows as the grid shows them after its moves. A page asked for while a move was being saved, or one a
 * row was moved during, may have been made before the move or after it, and the client cannot tell which: where it
 * meets the rows shown, a row may be missed or repeated. Such a page is asked for again once the move is saved, with
 * the rows as the move left them. `fetch` asks for the page anew each time; once `isCurrent` is false the page goes
 * as it is, for the caller to drop.
 */
export async function fetchSettledPage<T>(
	grid: GridStore,
	fetch: () => Promise<T>,
	isCurrent: () => boolean,
): Promise<T>
{
	for (;;)
	{
		// The page goes out at once when nothing is being saved, as the caller asks for it.
		while (grid.movingRowId !== null)
		{
			// eslint-disable-next-line no-await-in-loop
			await whenMovesSaved(grid);
		}

		const moveVersion = grid.moveVersion;
		// eslint-disable-next-line no-await-in-loop
		const result = await fetch();
		if ((grid.movingRowId === null && grid.moveVersion === moveVersion) || !isCurrent())
		{
			return result;
		}
	}
}
