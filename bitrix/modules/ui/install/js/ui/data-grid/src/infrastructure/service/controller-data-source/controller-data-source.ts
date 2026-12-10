import { HttpClient, Type } from 'main.core';

import {
	type EditValue,
	type GridAddResult,
	type GridColumn,
	type GridDraft,
	type GridDataSource,
	type GridFetchOptions,
	type GridGroupMove,
	type GridGroupPage,
	type GridPage,
	type GridQuery,
	type GridRow,
	type GridRowMove,
	type GridSelection,
	type GroupAction,
	type GroupActionStep,
	type GroupActionValue,
	type RowId,
} from '../../../model/grid/types';
import { COMPACT_FORMAT, CompactRows } from './compact-rows';
import {
	mapDtoToColumns,
	mapDtoToGroupActions,
	mapDtoToGroupActionStep,
	mapDtoToGroupPage,
	mapDtoToPage,
	mapDtoToRow,
	mapQueryToDto,
	mapSelectionToDto,
} from './mappers';
import {
	type GridAddResultDto,
	type GridGroupPageDto,
	type GridMoveResultDto,
	type GridPageDto,
	type GridRowDto,
	type GridSchemaDto,
	type GridUpdateResultDto,
	type GroupActionStepDto,
} from './types';

/**
 * The controller has no such action for its source: a source without RowDataSource has no `row`. The client
 * source has every method, so what the server lacks shows only in its answer.
 */
export function isActionNotSupported(error: unknown): boolean
{
	return error instanceof HttpClient.ControllerError
		&& error.errors.some((item: { code?: string | number }): boolean => item.code === 'ACTION_NOT_SUPPORTED');
}

/** The source has no such row, as one deleted since the page was loaded (ErrorCode::NOT_FOUND). */
export function isRowNotFound(error: unknown): boolean
{
	return error instanceof HttpClient.ControllerError
		&& error.errors.some((item: { code?: string | number }): boolean => item.code === 'NOT_FOUND');
}

export type ControllerDataSourceOptions = {
	/** Sent with every request, such as the company whose deals a card lists. */
	params?: { [name: string]: string | number | boolean },
	/**
	 * The schema as `<controller>.schema` gives it, rendered with the page: the first fetchSchema answers
	 * with it without a request, so that the grid asks for its first rows at once.
	 */
	schema?: GridSchemaDto,
};

type Schema = {
	columns: GridColumn[],
	groupActions: GroupAction[],
};

/**
 * Rows of a grid served by a module controller extending Bitrix\UI\DataGrid\Controller\GridController:
 * `<controller>.schema` gives the columns, `<controller>.list` gives a page of typed rows,
 * `<controller>.row` gives a single row. A row the source answers with carries the columns
 * the last page was asked for. Once the source knows the schema, it asks for the rows in the compact
 * format, where people, options and cell actions repeated over the rows come once, and expands them.
 */
export class ControllerDataSource implements GridDataSource
{
	/** The controller refuses a page that starts deeper (Bitrix\UI\DataGrid\Query::MAX_OFFSET). */
	readonly maxOffset: number = 100_000;

	#controller: string;
	#params: { [name: string]: string | number | boolean };
	#columns: string[] | null = null;
	#compactRows: CompactRows = new CompactRows();
	#pageSchema: Schema | null = null;

	constructor(controller: string, options: ControllerDataSourceOptions = {})
	{
		this.#controller = controller;
		this.#params = options.params ?? {};
		if (options.schema)
		{
			this.#pageSchema = this.#readSchema(options.schema);
		}
	}

	#data(data: { [key: string]: unknown }): { [key: string]: unknown }
	{
		const result = { ...data };
		if (Object.keys(this.#params).length > 0)
		{
			result.params = this.#params;
		}

		if (this.#columns !== null && !('query' in data))
		{
			result.columns = this.#columns;
		}

		if (this.#compactRows.hasColumns())
		{
			result.format = COMPACT_FORMAT;
		}

		return result;
	}

	#expandRow(dto: GridUpdateResultDto): GridRow
	{
		return mapDtoToRow(this.#compactRows.expand([dto.row], dto)[0]);
	}

	async fetch(query: GridQuery, options: GridFetchOptions = {}): Promise<GridPage>
	{
		this.#columns = query.columns ?? null;
		const dto = await HttpClient.action<GridPageDto>(`${this.#controller}.list`, {
			data: this.#data({ query: mapQueryToDto(query) }),
			signal: options.signal,
		});

		const page = dto ?? { rows: [], totalCount: 0 };

		return mapDtoToPage({ ...page, rows: this.#compactRows.expand(page.rows, page) });
	}

	/** Creates a row the user started in the grid and tells where it belongs (GridController::createAction). */
	async create(draft: GridDraft): Promise<GridAddResult>
	{
		const dto = await HttpClient.action<GridAddResultDto>(`${this.#controller}.create`, {
			// A place the row has not is left out: a null goes as an empty string, which the action takes for a value.
			data: this.#data({
				values: draft.values,
				group: draft.group ? { columnId: draft.group.columnId, key: draft.group.key } : undefined,
				parentId: draft.parentId ?? undefined,
			}),
		});

		if (!dto?.row)
		{
			throw new Error(`${this.#controller}.create answered without a row`);
		}

		const result: GridAddResult = { row: this.#expandRow(dto) };
		if (Type.isBoolean(dto.matchesFilter))
		{
			result.matchesFilter = dto.matchesFilter;
		}

		if (!Type.isNil(dto.group))
		{
			result.group = String(dto.group);
		}

		if (!Type.isNil(dto.parentId))
		{
			result.parentId = dto.parentId;
		}

		return result;
	}

	/**
	 * Keeps the new place of a row or a block of rows dragged (GridController::moveAction); answers with the rows that
	 * have changed.
	 */
	async moveRow(move: GridRowMove): Promise<GridRow[]>
	{
		// A null goes as nothing, as in create: an empty string is a value to the action.
		const data: { [key: string]: unknown } = { id: move.id, position: move.position };
		if (move.ids && move.ids.length > 1)
		{
			data.ids = move.ids;
		}

		if (!Type.isNil(move.targetId))
		{
			data.targetId = move.targetId;
		}

		if (move.group)
		{
			data.group = { columnId: move.group.columnId, key: move.group.key };
		}

		if (!Type.isNil(move.parentId))
		{
			data.parentId = move.parentId;
		}

		data.tree = 'parentId' in move ? 'Y' : 'N';

		const dto = await HttpClient.action<GridMoveResultDto>(`${this.#controller}.move`, {
			data: this.#data(data),
		});
		if (!dto?.rows)
		{
			return [];
		}

		return this.#compactRows.expand(dto.rows, dto).map((row: GridRowDto): GridRow => mapDtoToRow(row));
	}

	/** Keeps the new place of a group dragged by its header (GridController::moveGroupAction). */
	async moveGroup(move: GridGroupMove): Promise<void>
	{
		const data: { [key: string]: unknown } = { columnId: move.columnId, key: move.key, position: move.position };
		if (move.targetKey !== null)
		{
			data.targetKey = move.targetKey;
		}

		await HttpClient.action(`${this.#controller}.moveGroup`, { data: this.#data(data) });
	}

	/** The groups of the rows by the grouping of the query, a page of them (GridController::groupsAction). */
	async fetchGroups(query: GridQuery, options: GridFetchOptions = {}): Promise<GridGroupPage>
	{
		const dto = await HttpClient.action<GridGroupPageDto>(`${this.#controller}.groups`, {
			data: this.#data({ query: mapQueryToDto(query) }),
			signal: options.signal,
		});

		return mapDtoToGroupPage(dto ?? { groups: [] });
	}

	async fetchRow(id: RowId): Promise<GridRow>
	{
		const dto = await HttpClient.action<GridUpdateResultDto>(`${this.#controller}.row`, {
			data: this.#data({ id }),
		});

		if (!dto?.row)
		{
			throw new Error(`${this.#controller}.row answered without a row`);
		}

		return this.#expandRow(dto);
	}

	/**
	 * A row the host has, as Row::toArray() gives it, read as the rows of the controller are: the option ids and the
	 * people met in earlier answers are expanded, as in a compact answer.
	 */
	takeRow(row: GridRow): GridRow
	{
		return mapDtoToRow(this.#compactRows.expandKnown(row as GridRowDto));
	}

	async update(id: RowId, columnId: string, value: EditValue): Promise<GridRow>
	{
		const dto = await HttpClient.action<GridUpdateResultDto>(`${this.#controller}.update`, {
			data: this.#data({ id, fieldId: columnId, value }),
		});

		if (!dto?.row)
		{
			throw new Error(`${this.#controller}.update answered without a row`);
		}

		return this.#expandRow(dto);
	}

	async cellAction(id: RowId, columnId: string, actionId: string, active?: boolean): Promise<GridRow>
	{
		const data: { [key: string]: unknown } = { id, columnId, actionId };
		if (active !== undefined)
		{
			data.active = active ? 'Y' : 'N';
		}

		const dto = await HttpClient.action<GridUpdateResultDto>(`${this.#controller}.cellAction`, {
			data: this.#data(data),
		});
		if (!dto?.row)
		{
			throw new Error(`${this.#controller}.cellAction answered without a row`);
		}

		return this.#expandRow(dto);
	}

	async fetchColumns(): Promise<GridColumn[]>
	{
		return (await this.fetchSchema()).columns;
	}

	/** The columns and the group actions the server declares for the grid. */
	async fetchSchema(): Promise<Schema>
	{
		if (this.#pageSchema)
		{
			const schema = this.#pageSchema;
			this.#pageSchema = null;

			return schema;
		}

		const dto = await HttpClient.action<GridSchemaDto>(`${this.#controller}.schema`, { data: this.#data({}) });

		return this.#readSchema(dto ?? { columns: [] });
	}

	#readSchema(dto: GridSchemaDto): Schema
	{
		const columns = mapDtoToColumns(dto);
		this.#compactRows.setColumns(columns);

		return { columns, groupActions: mapDtoToGroupActions(dto) };
	}

	async groupAction(
		actionId: string,
		selection: GridSelection,
		value: GroupActionValue,
		cursor: string | number | null,
	): Promise<GroupActionStep>
	{
		const dto = await HttpClient.action<GroupActionStepDto>(`${this.#controller}.groupAction`, {
			data: this.#data({
				actionId,
				selection: mapSelectionToDto(selection),
				value,
				cursor,
			}),
		});
		if (!dto)
		{
			throw new Error(`${this.#controller}.groupAction answered without a step`);
		}

		return mapDtoToGroupActionStep(dto.rows ? { ...dto, rows: this.#compactRows.expand(dto.rows, dto) } : dto);
	}
}
