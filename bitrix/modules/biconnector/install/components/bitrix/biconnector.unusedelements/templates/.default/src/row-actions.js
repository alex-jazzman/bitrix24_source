import { Loc } from 'main.core';

/**
 * main.ui.grid names the row menu by the id of the row; the name of the element tells the rows apart.
 */
export const labelRowActionButtons = (rows: Array<BX.Grid.Row>): void => {
	for (const row of rows)
	{
		const title = row.getEditData()?.TITLE;
		const button = row.getActionsButton();
		if (title && button)
		{
			button.setAttribute(
				'aria-label',
				Loc.getMessage('BI_UNUSED_ELEMENTS_ROW_ACTIONS_ARIA', { '#TITLE#': title }) ?? '',
			);
		}
	}
};

/**
 * main before 26.1100.0 sends BX.Main.grid:paramsUpdated without the grid: it counts as an update of this grid.
 */
export const isParamsUpdateOf = (updatedGrid: ?BX.Main.grid, grid: BX.Main.grid): boolean => {
	return !updatedGrid || updatedGrid === grid;
};
