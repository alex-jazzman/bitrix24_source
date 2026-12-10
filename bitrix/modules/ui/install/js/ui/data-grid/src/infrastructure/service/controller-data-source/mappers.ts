import { Type } from 'main.core';

import { CellType, type CellTypeValue } from '../../../const/const';
import {
	type GridColumn,
	type GridGroup,
	type GridGroupPage,
	type GridPage,
	type GridQuery,
	type GridRow,
	type GridSelection,
	type GroupAction,
	type GroupActionStep,
} from '../../../model/grid/types';
import {
	type GridColumnDto,
	type GridGroupDto,
	type GridGroupPageDto,
	type GridPageDto,
	type GridQueryDto,
	type GridRowDto,
	type GridSchemaDto,
	type GridSelectionDto,
	type GroupActionDto,
	type GroupActionStepDto,
} from './types';

const CELL_TYPES: Set<string> = new Set(Object.values(CellType));

export function mapQueryToDto(query: GridQuery): GridQueryDto
{
	const dto: GridQueryDto = {
		page: query.page,
		pageSize: query.pageSize,
	};

	if (query.columns)
	{
		dto.columns = query.columns;
	}

	if (query.withTotal === false)
	{
		dto.withTotal = 'N';
	}

	if (query.sort)
	{
		dto.sort = {
			columnId: query.sort.columnId,
			direction: query.sort.direction,
		};
	}

	return Object.assign(dto, mapStructureToDto(query));
}

/** The grouping, the group and the tree of a query. */
function mapStructureToDto(query: GridQuery): Partial<GridQueryDto>
{
	const dto: Partial<GridQueryDto> = {};
	if (query.grouping)
	{
		dto.grouping = { columnId: query.grouping.columnId, direction: query.grouping.direction };
		if (Type.isString(query.group))
		{
			dto.group = query.group;
		}
	}

	if (query.tree)
	{
		dto.tree = 'Y';
		if (!Type.isNil(query.parentId))
		{
			dto.parentId = query.parentId;
		}
	}

	return dto;
}

export function mapDtoToGroupPage(dto: GridGroupPageDto): GridGroupPage
{
	const page: GridGroupPage = {
		groups: dto.groups.map((group: GridGroupDto): GridGroup => {
			const result: GridGroup = { key: String(group.key), value: group.value ?? null, count: group.count };
			if (group.aggregates)
			{
				result.aggregates = group.aggregates;
			}

			return result;
		}),
	};
	if (Type.isNumber(dto.totalCount))
	{
		page.totalCount = dto.totalCount;
	}

	if (Type.isBoolean(dto.hasMore))
	{
		page.hasMore = dto.hasMore;
	}

	return page;
}

/**
 * The rows a group action runs on: all of them, or the ids checked one by one with the groups selected whole, whose
 * rows the source finds by the filter of the page.
 */
export function mapSelectionToDto(selection: GridSelection): GridSelectionDto
{
	if (selection.isAll)
	{
		return { all: 'Y' };
	}

	const dto: GridSelectionDto = { ids: selection.ids };
	if (selection.groups && selection.groups.length > 0 && selection.grouping)
	{
		dto.groups = selection.groups;
		dto.grouping = selection.grouping.columnId;
	}

	return dto;
}

export function mapDtoToRow(row: GridRowDto): GridRow
{
	return {
		id: row.id,
		values: row.values,
		editable: row.editable ?? false,
		counters: row.counters,
		// Expanded by CompactRows already, if the answer was compact.
		actions: row.actions as GridRow['actions'],
		quickActions: row.quickActions,
		editableCells: row.editableCells,
		options: row.options,
		...(Type.isNumber(row.childCount) ? { childCount: row.childCount } : {}),
		...(row.muted === true ? { muted: true } : {}),
		...(row.selectable === false ? { selectable: false } : {}),
		...(Type.isPlainObject(row.meta) ? { meta: row.meta } : {}),
	};
}

export function mapDtoToPage(dto: GridPageDto): GridPage
{
	const page: GridPage = { rows: dto.rows.map((row: GridRowDto): GridRow => mapDtoToRow(row)) };
	if (Type.isNumber(dto.totalCount))
	{
		page.totalCount = dto.totalCount;
	}

	if (Type.isBoolean(dto.hasMore))
	{
		page.hasMore = dto.hasMore;
	}

	return page;
}

/** Group actions of the schema: the grid runs them through the data source, they carry no handler. */
export function mapDtoToGroupActions(dto: GridSchemaDto): GroupAction[]
{
	return (dto.groupActions ?? []).map((action: GroupActionDto): GroupAction => ({
		id: action.id,
		title: action.title,
		icon: action.icon,
		isDangerous: action.dangerous ?? false,
		control: action.control,
		confirm: action.confirm,
	}));
}

export function mapDtoToGroupActionStep(dto: GroupActionStepDto): GroupActionStep
{
	return {
		processed: dto.processed,
		total: dto.total,
		finished: dto.finished,
		cursor: dto.cursor ?? null,
		rows: (dto.rows ?? []).map((row: GridRowDto): GridRow => mapDtoToRow(row)),
		reload: dto.reload ?? false,
		message: dto.message,
		errors: dto.errors ?? [],
		failed: dto.failed ?? 0,
		ids: dto.ids ?? [],
	};
}

export function mapDtoToColumns(dto: GridSchemaDto): GridColumn[]
{
	return dto.columns.map((column: GridColumnDto): GridColumn => ({
		id: column.id,
		title: column.title,
		type: CELL_TYPES.has(column.type) ? column.type as CellTypeValue : CellType.Text,
		sortable: column.sortable ?? false,
		width: column.width,
		editable: column.editable ?? false,
		options: column.options,
		currencies: column.currencies,
		multiple: column.multiple ?? false,
		filter: column.filter,
		lines: column.lines,
		view: column.view,
		hidden: column.hidden,
		section: column.section,
		quickAction: column.quickAction,
		renderer: column.renderer,
		params: column.params,
		groupable: column.groupable ?? false,
		emptyGroupTitle: column.emptyGroupTitle,
		aggregate: column.aggregate,
		viewer: column.viewer ?? false,
		hint: column.hint,
		hintHtml: column.hintHtml ?? false,
		locked: column.locked ?? false,
	}));
}
