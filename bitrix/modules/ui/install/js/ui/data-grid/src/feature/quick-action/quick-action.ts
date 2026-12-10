import { Loc, Type } from 'main.core';
import { Outline } from 'ui.icon-set.api.core';

import { CellType } from '../../const/const';
import { getColumnMeta } from '../../lib/cell-type/cell-type';
import { notifySaveError } from '../../lib/save-error/save-error';
import { type GridStore } from '../../model/grid/grid';
import { type CellValue, type GridColumn, type GridDataSource, type GridRow, type QuickAction, type RowId } from '../../model/grid/types';

const TITLE_BY_EDITOR: { [editor: string]: string } = {
	user: 'UI_DATA_GRID_QUICK_ASSIGN',
	date: 'UI_DATA_GRID_QUICK_SET_DATE',
	datetime: 'UI_DATA_GRID_QUICK_SET_DATE',
	enum: 'UI_DATA_GRID_QUICK_CHOOSE',
};

export function isEmptyValue(value: CellValue | undefined): boolean
{
	return Type.isNil(value) || value === '' || (Type.isArray(value) && value.length === 0);
}

/**
 * The quick action a cell offers: the row may take it away, an editor action needs a cell
 * the user may edit and a server one a data source that answers cell actions.
 */
export function getQuickAction(
	column: GridColumn,
	row: GridRow,
	editable: boolean,
	dataSource: GridDataSource,
): QuickAction | null
{
	const action = column.quickAction;
	if (!action || row.quickActions?.[column.id] === false)
	{
		return null;
	}

	if (action.target === 'editor' && !editable)
	{
		return null;
	}

	return action.target === 'server' && !dataSource.cellAction ? null : action;
}

export function getQuickActionTitle(column: GridColumn, action: QuickAction): string
{
	if (action.title)
	{
		return action.title;
	}

	const editor = getColumnMeta(column).editor ?? '';
	const code = column.type === CellType.Deadline ? 'UI_DATA_GRID_QUICK_SET_DEADLINE' : TITLE_BY_EDITOR[editor];

	return Loc.getMessage(code ?? 'UI_DATA_GRID_QUICK_ADD') ?? '';
}

export function getQuickActionIcon(column: GridColumn, action: QuickAction): string
{
	if (action.icon)
	{
		return action.icon;
	}

	return getColumnMeta(column).editor === 'user' ? Outline.ADD_PERSON : Outline.PLUS_M;
}

/** Sends a server quick action and puts the row the data source answers with in place. */
export async function runServerQuickAction(
	grid: GridStore,
	dataSource: GridDataSource,
	rowId: RowId,
	columnId: string,
	actionId: string,
): Promise<void>
{
	if (!dataSource.cellAction)
	{
		return;
	}

	grid.setSaving(rowId, columnId, true);
	try
	{
		grid.replaceRow(await dataSource.cellAction(rowId, columnId, actionId));
	}
	catch (error)
	{
		notifySaveError(error);
	}
	finally
	{
		grid.setSaving(rowId, columnId, false);
	}
}
