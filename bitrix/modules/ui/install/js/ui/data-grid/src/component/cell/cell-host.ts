import { inject } from 'ui.vue3';

import { GRID_CONTEXT_KEY } from '../../const/const';
import { openCellLink } from '../../feature/open-link/open-link';
import { type GridStore, useGridStore } from '../../model/grid/grid';
import { type ButtonValue, type GridColumn, type GridContext, type GridRow, type RowId } from '../../model/grid/types';

export type CellButtonPress = {
	rowId: RowId,
	column: GridColumn,
	button: ButtonValue,
	/** The id of the button when the button has none, such as its place in the cell. */
	buttonId?: string,
	/** The button pressed, for a popup to stand by. */
	anchor: HTMLElement,
	/** The click, for a link opened with a modifier key to go to a new tab. */
	event?: MouseEvent | null,
};

/** What a cell asks of the grid it is in. */
export type CellHost = {
	/**
	 * A button of the cell pressed: one with a url opens as a link of a cell does, the rest go to the host of
	 * the grid as DataGridEvent.CellButton, as the buttons of the buttons type do.
	 */
	pressButton: (press: CellButtonPress) => void,
	/** Asks the data source for a row once more, after something in the cell changed it. */
	refreshRow: (rowId: RowId) => Promise<void>,
};

export function pressCellButton(context: GridContext, grid: GridStore, press: CellButtonPress): void
{
	const { rowId, column, button, anchor, event = null } = press;
	if (button.url)
	{
		openCellLink(context, event, { rowId, column, url: button.url });

		return;
	}

	const row = grid.rows.find((item: GridRow): boolean => item.id === rowId);
	if (!row)
	{
		return;
	}

	context.cellButton({
		row,
		column,
		button,
		buttonId: button.id ?? press.buttonId ?? button.text,
		anchor,
		refresh: (): Promise<void> => context.refreshRow(rowId),
	});
}

/**
 * The grid of a cell a module registers (DataGrid.registerCellType), for the setup of its component: the cell tells
 * the page of its buttons and refreshes its row through it, as the cells of the grid do.
 */
export function useCellHost(): CellHost
{
	const context = inject<GridContext>(GRID_CONTEXT_KEY) as GridContext;
	const grid = useGridStore();

	return {
		pressButton: (press: CellButtonPress): void => pressCellButton(context, grid, press),
		refreshRow: (rowId: RowId): Promise<void> => context.refreshRow(rowId),
	};
}
