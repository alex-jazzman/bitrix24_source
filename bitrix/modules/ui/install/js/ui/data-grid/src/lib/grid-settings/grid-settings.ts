import { Type } from 'main.core';

import { ColumnWidth } from '../../const/const';
import { type GridColumn, type GridGrouping, type GridSettings, type GridSort } from '../../model/grid/types';
import { getColumnLines, getWrapToggle } from '../cell-type/cell-type';
import { clampColumnWidth } from '../column-layout/column-layout';

/** The part of a grid the settings of the user change. */
export type SettingsState = {
	columns: GridColumn[],
	hiddenColumnIds: string[],
	pinnedColumnIds: string[],
	columnWidths: { [columnId: string]: number },
	sort: GridSort | null,
	pageSize: number,
	grouping: GridGrouping | null,
	collapsedGroupKeys: string[],
	isTree: boolean,
};

/** The collapsed groups kept at most: a user collapses a few, a list of hundreds would weigh on every save. */
const MAX_COLLAPSED_GROUPS = 200;

function isSameList(one: string[], other: string[]): boolean
{
	return one.length === other.length && one.every((item: string, index: number): boolean => item === other[index]);
}

function isSameSort(one: GridSort | null, other: GridSort | null): boolean
{
	return one?.columnId === other?.columnId && one?.direction === other?.direction;
}

function isWrapped(column: GridColumn): boolean
{
	return getWrapToggle(column).isWrapped;
}

type ColumnOverrides = Pick<GridSettings, 'visible' | 'wrap' | 'widths'>;

/** What the user changed in the columns themselves: shown or not, wrapped or not, and their widths. */
function readColumnOverrides(state: SettingsState, defaults: SettingsState): ColumnOverrides
{
	const defaultColumns: Map<string, GridColumn> = new Map(
		defaults.columns.map((column: GridColumn): [string, GridColumn] => [column.id, column]),
	);
	const visible: { [columnId: string]: boolean } = {};
	const wrap: { [columnId: string]: boolean } = {};
	const widths: { [columnId: string]: number } = {};
	for (const column of state.columns)
	{
		const shown = !state.hiddenColumnIds.includes(column.id);
		if (shown === defaults.hiddenColumnIds.includes(column.id))
		{
			visible[column.id] = shown;
		}

		const defaultColumn = defaultColumns.get(column.id);
		if (defaultColumn && isWrapped(column) !== isWrapped(defaultColumn))
		{
			wrap[column.id] = isWrapped(column);
		}

		const width = state.columnWidths[column.id];
		if (width !== undefined && width !== (defaults.columnWidths[column.id] ?? defaultColumn?.width))
		{
			widths[column.id] = Math.round(width);
		}
	}

	return { visible, wrap, widths };
}

/**
 * The settings of a grid: what differs in it from the grid the code describes (`defaults`), and nothing else.
 */
export function readGridSettings(state: SettingsState, defaults: SettingsState): GridSettings
{
	const settings: GridSettings = {};
	const ids = state.columns.map((column: GridColumn): string => column.id);
	if (!isSameList(ids, defaults.columns.map((column: GridColumn): string => column.id)))
	{
		settings.order = ids;
	}

	if (!isSameList(state.pinnedColumnIds, defaults.pinnedColumnIds))
	{
		settings.pinned = [...state.pinnedColumnIds];
	}

	const overrides = Object.entries(readColumnOverrides(state, defaults))
		.filter(([, columns]: [string, object]): boolean => Object.keys(columns).length > 0);
	Object.assign(settings, Object.fromEntries(overrides));

	if (!isSameSort(state.sort, defaults.sort))
	{
		settings.sort = state.sort ? { ...state.sort } : null;
	}

	if (state.pageSize !== defaults.pageSize)
	{
		settings.pageSize = state.pageSize;
	}

	Object.assign(settings, readStructureSettings(state, defaults));

	return settings;
}

/** The grouping of the rows, the groups collapsed in it and the tree, as the user changed them. */
function readStructureSettings(state: SettingsState, defaults: SettingsState): GridSettings
{
	const settings: GridSettings = {};
	if (!isSameSort(state.grouping, defaults.grouping))
	{
		settings.grouping = state.grouping ? { ...state.grouping } : null;
	}

	if (state.grouping !== null && state.collapsedGroupKeys.length > 0)
	{
		settings.collapsed = state.collapsedGroupKeys.slice(0, MAX_COLLAPSED_GROUPS);
	}

	if (state.isTree !== defaults.isTree)
	{
		settings.tree = state.isTree;
	}

	return settings;
}

/** The grouping of the settings, null for none; one by a column that cannot group is left out. */
function applyGrouping(
	defaultGrouping: GridGrouping | null,
	grouping: GridSettings['grouping'],
	columns: GridColumn[],
): GridGrouping | null
{
	if (grouping === undefined)
	{
		return defaultGrouping;
	}

	if (grouping === null)
	{
		return null;
	}

	const column = columns.find((item: GridColumn): boolean => item.id === grouping.columnId);

	return column?.groupable ? { ...grouping } : defaultGrouping;
}

/**
 * The columns in the order of the settings. A column the settings do not know, added by the code after them,
 * comes right after the column it follows in the code.
 */
function orderColumns(columns: GridColumn[], order: string[] | undefined): GridColumn[]
{
	if (!order)
	{
		return columns;
	}

	const byId = new Map(columns.map((column: GridColumn): [string, GridColumn] => [column.id, column]));
	const result = [...new Set(order)]
		.filter((id: string): boolean => byId.has(id))
		.map((id: string): GridColumn => byId.get(id) as GridColumn);
	columns.forEach((column: GridColumn, index: number): void => {
		if (result.includes(column))
		{
			return;
		}

		const before = columns.slice(0, index).reverse().find((item: GridColumn): boolean => result.includes(item));
		result.splice(before ? result.indexOf(before) + 1 : 0, 0, column);
	});

	return result;
}

/** A column wrapped or not as the settings have it, through «Wrap text» as the user turned it. */
function wrapColumn(column: GridColumn, wrap: boolean | undefined): GridColumn
{
	if (wrap === undefined || wrap === isWrapped(column))
	{
		return column;
	}

	const { lines, wrap: isOn } = getWrapToggle(column);

	return { ...column, defaultLines: column.defaultLines ?? getColumnLines(column), lines, wrap: isOn };
}

function applyVisibility(hiddenIds: string[], visible: GridSettings['visible'], ids: Set<string>): string[]
{
	const hidden = new Set(hiddenIds);
	for (const [id, isShown] of Object.entries(visible ?? {}))
	{
		if (!ids.has(id))
		{
			continue;
		}

		if (isShown)
		{
			hidden.delete(id);
		}
		else
		{
			hidden.add(id);
		}
	}

	return [...hidden];
}

function applyWidths(
	columnWidths: { [columnId: string]: number },
	widths: GridSettings['widths'],
	ids: Set<string>,
): { [columnId: string]: number }
{
	const result = { ...columnWidths };
	for (const [id, width] of Object.entries(widths ?? {}))
	{
		if (ids.has(id) && Number.isFinite(width))
		{
			result[id] = clampColumnWidth(width, ColumnWidth.Min);
		}
	}

	return result;
}

/** The sort of the settings, null for the one the user took away; one by a column that cannot sort is left out. */
function applySort(defaultSort: GridSort | null, sort: GridSettings['sort'], columns: GridColumn[]): GridSort | null
{
	if (sort === undefined)
	{
		return defaultSort;
	}

	if (sort === null)
	{
		return null;
	}

	const column = columns.find((item: GridColumn): boolean => item.id === sort.columnId);

	return column?.sortable ? { ...sort } : defaultSort;
}

/**
 * The grid the code describes (`defaults`) with the settings of the user on it. What the settings name and the
 * grid no longer has is left out: a column taken away, a sort by a column that cannot sort, a page size the grid
 * does not offer.
 */
export function applyGridSettings(defaults: SettingsState, settings: GridSettings, pageSizes: number[]): SettingsState
{
	const columns = orderColumns(defaults.columns, settings.order)
		.map((column: GridColumn): GridColumn => wrapColumn(column, settings.wrap?.[column.id]));
	const ids = new Set(columns.map((column: GridColumn): string => column.id));
	const pageSize = settings.pageSize ?? defaults.pageSize;

	return {
		columns,
		hiddenColumnIds: applyVisibility(defaults.hiddenColumnIds, settings.visible, ids),
		pinnedColumnIds: settings.pinned?.filter((id: string): boolean => ids.has(id)) ?? defaults.pinnedColumnIds,
		columnWidths: applyWidths(defaults.columnWidths, settings.widths, ids),
		sort: applySort(defaults.sort, settings.sort, columns),
		pageSize: pageSizes.includes(pageSize) ? pageSize : defaults.pageSize,
		grouping: applyGrouping(defaults.grouping, settings.grouping, columns),
		collapsedGroupKeys: settings.collapsed?.filter((key: unknown): boolean => Type.isString(key)) ?? [],
		isTree: settings.tree ?? defaults.isTree,
	};
}
