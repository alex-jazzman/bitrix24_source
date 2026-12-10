import { addCustomEvent, removeCustomEvent, Type } from 'main.core';

/**
 * The grid names itself in every request it sends (`BX.Grid.Data.request`), and the failure of a request
 * carries the settings of that request only - so this is how a failure is told to be about this grid.
 */
function isRequestOfGrid(requestConfig: ?Object, gridId: string): boolean
{
	if (!Type.isStringFilled(requestConfig?.url))
	{
		return false;
	}

	try
	{
		return new URL(requestConfig.url, window.location.href).searchParams.get('grid_id') === gridId;
	}
	catch
	{
		return false;
	}
}

/**
 * Asks the grid for the page it shows, and is settled once the grid has answered or given up.
 *
 * The grid reports a reload it answered (`Grid::updated`) and keeps silent about one that failed: its
 * request is sent with no callback of failure, and the grid stays faded under its loader. The failure is
 * still reported by the transport (`onAjaxFailure`), so a failed request settles the reload at once and
 * gives the grid back to the person. A request that never comes back is given up on after `timeoutMs`.
 */
export function reloadGridPage(grid: BX.Main.grid, timeoutMs: number): Promise<void>
{
	const gridId = grid.getId();

	return new Promise((resolve) => {
		let timeoutId = null;

		const settle = () => {
			removeCustomEvent('Grid::updated', handleUpdated);
			removeCustomEvent('onAjaxFailure', handleFailure);
			clearTimeout(timeoutId);
			resolve();
		};

		const handleUpdated = (updatedGrid) => {
			if (updatedGrid && updatedGrid !== grid && updatedGrid.getId?.() !== gridId)
			{
				return;
			}

			settle();
		};

		const handleFailure = (reason: string, status: mixed, requestConfig: ?Object) => {
			if (!isRequestOfGrid(requestConfig, gridId))
			{
				return;
			}

			settle();
			grid.tableUnfade();
			grid.enableCheckAllCheckboxes();
		};

		addCustomEvent('Grid::updated', handleUpdated);
		addCustomEvent('onAjaxFailure', handleFailure);
		timeoutId = setTimeout(settle, timeoutMs);

		grid.reload();
	});
}
