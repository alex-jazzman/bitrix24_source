import { Type } from 'main.core';

import { type EditedRow, type PropertyUpdateFields } from '../../infrastructure/service/product-property-grid/types';

const editableFields = [
	'NAME', 'SORT', 'ACTIVE', 'IS_REQUIRED', 'MULTIPLE', 'FILTRABLE', 'XML_ID',
] as const;

type GridRow = {
	getId: () => string | number,
	isShown: () => boolean,
	getEditData: () => Record<string, unknown>,
	getEditorValue: () => Record<string, unknown>,
};

type GridRows = {
	getSelectedIds: () => Array<string | number>,
	getSelected: () => GridRow[],
	getBodyChild: () => GridRow[],
};

export type SelectedGrid = { getRows: () => GridRows };

export function collectSelectedIds(grid: SelectedGrid): number[]
{
	return [...new Set(grid.getRows().getSelectedIds()
		.map((value) => Number(value))
		.filter((id) => Number.isSafeInteger(id) && id > 0))];
}

export function collectVisibleIds(grid: SelectedGrid): number[]
{
	return grid.getRows().getBodyChild()
		.filter((row) => row.isShown())
		.map((row) => Number(row.getId()))
		.filter((id) => Number.isSafeInteger(id) && id > 0);
}

export function collectEditedRows(grid: SelectedGrid): EditedRow[]
{
	return grid.getRows().getSelected().flatMap((row) => {
		const id = Number(row.getId());
		if (!Number.isSafeInteger(id) || id <= 0)
		{
			return [];
		}

		const original = row.getEditData();
		const current = row.getEditorValue();
		const fields: PropertyUpdateFields = {};
		for (const field of editableFields)
		{
			const value = current[field];
			if ((Type.isString(value) || Type.isNumber(value)) && String(value) !== String(original[field] ?? ''))
			{
				fields[field] = value;
			}
		}

		return Object.keys(fields).length > 0 ? [{ id, fields }] : [];
	});
}
