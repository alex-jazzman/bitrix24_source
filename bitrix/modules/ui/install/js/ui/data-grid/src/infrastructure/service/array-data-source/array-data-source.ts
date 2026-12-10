import { HttpClient, Type } from 'main.core';

import { CellType, SortDirection } from '../../../const/const';
import { formatMoney, toCellValue } from '../../../lib/edit-value/edit-value';
import { getGroupKey } from '../../../lib/group-key/group-key';
import { countDistribution, countPeople } from '../../../lib/group-total/group-total';
import {
	type CellValue,
	type EditValue,
	type GridColumn,
	type GridAddResult,
	type GridDataSource,
	type GridDraft,
	type GridGroup,
	type GridGroupMove,
	type GridGroupPage,
	type GridPage,
	type GridQuery,
	type GridRow,
	type GridRowMove,
	type GroupTotal,
	type MoneyValue,
	type RowId,
} from '../../../model/grid/types';

/** What a value is sorted by: a number, a date, a name, or the text the value shows. */
function getSortKey(value: CellValue | undefined): number | string
{
	if (Type.isNumber(value))
	{
		return value;
	}

	if (Type.isBoolean(value))
	{
		return Number(value);
	}

	if (Type.isString(value))
	{
		return value.toLocaleLowerCase();
	}

	if (Type.isArray(value))
	{
		return getSortKey(value[0] as CellValue);
	}

	if (Type.isPlainObject(value))
	{
		const object = value as { [key: string]: unknown };
		for (const key of ['amount', 'value', 'text', 'name', 'id'])
		{
			if (Type.isNumber(object[key]) || Type.isString(object[key]))
			{
				return getSortKey(object[key] as CellValue);
			}
		}
	}

	return '';
}

/** The value a group shows: the first of a list of values. */
function getGroupValue(value: CellValue | undefined): CellValue | null
{
	if (Type.isArray(value))
	{
		return value.length > 0 ? [value[0]] as CellValue : null;
	}

	return value ?? null;
}

/** The sum of the numbers or the sums of a column; sums in several currencies have no total without a rate. */
function sumValues(values: Array<CellValue | undefined>): CellValue | undefined
{
	let amount = 0;
	let currency: string | null = null;
	let isMoney = false;
	let hasValue = false;
	const currencies = new Set<string>();
	for (const value of values)
	{
		if (Type.isNumber(value))
		{
			amount += value;
			hasValue = true;
		}
		else if (Type.isPlainObject(value) && Type.isNumber((value as MoneyValue).amount))
		{
			const money = value as MoneyValue;
			amount += money.amount;
			currency ??= money.currency ?? null;
			if (money.currency)
			{
				currencies.add(money.currency);
			}

			isMoney = true;
			hasValue = true;
		}
	}

	if (!hasValue || currencies.size > 1)
	{
		return undefined;
	}

	if (!isMoney || !currency)
	{
		return amount;
	}

	// A sum of whole amounts is written without the fractions, as the sums of the rows are.
	return formatMoney(amount, currency, undefined, Number.isInteger(amount) ? 0 : undefined);
}

/**
 * The total of a column over the rows of a group. The column grouped by has no people and no values to tell apart:
 * its rows all have the value of the group.
 */
function getGroupTotal(
	column: GridColumn,
	values: Array<CellValue | undefined>,
	groupedBy: string,
): GroupTotal | undefined
{
	if (column.aggregate === 'sum')
	{
		return sumValues(values);
	}

	if (column.id === groupedBy)
	{
		return undefined;
	}

	if (column.aggregate === 'people' && (column.type === CellType.User || column.type === CellType.Users))
	{
		return countPeople(values);
	}

	if (column.aggregate === 'distribution' && column.type === CellType.Enum)
	{
		return countDistribution(values, column.options ?? []);
	}

	return undefined;
}

// The collation of String.prototype.localeCompare, built once rather than on every comparison.
const collator = new Intl.Collator();

function compare(left: number | string, right: number | string): number
{
	if (Type.isNumber(left) && Type.isNumber(right))
	{
		return left - right;
	}

	return collator.compare(String(left), String(right));
}

type KeyedRow = [number | string, GridRow];

type SortedRows = {
	key: string,
	rows: GridRow[],
};

export type ArrayDataSourceOptions = {
	/** The columns of the grid: an edited value is stored the way its cell shows it, and totals are summed. */
	columns?: GridColumn[],
};

/** A row of the array: in a tree, the row it is a child of. */
export { getGroupKey };

export type ArrayRow = GridRow & { parentId?: RowId | null };

/**
 * Rows kept on the page: a table embedded in a text or a chat has its data at hand and
 * needs no controller. Sorting and paging happen here, rows are added and removed here,
 * and an edited value is stored the way the cell shows it.
 */
export class ArrayDataSource implements GridDataSource
{
	#rows: GridRow[];
	#columns: GridColumn[];
	/** The rows in the order of the last sort: a feed asks for its pages one by one in the same order. */
	#sorted: SortedRows | null = null;
	/** The order of the groups of a column the user has moved them into (moveGroup). */
	#groupOrder: Map<string, string[]> = new Map();
	/** The order of the groups of a column as the last page of groups had them: a first move starts from it. */
	#shownGroupOrder: Map<string, string[]> = new Map();

	constructor(rows: GridRow[], options: ArrayDataSourceOptions = {})
	{
		this.#rows = [...rows];
		this.#columns = options.columns ?? [];
	}

	/** A row added outside the grid; one of the tree keeps its parent, told or of the row itself. */
	add(row: GridRow, parentId: RowId | null = null): void
	{
		const added: ArrayRow = { ...row, parentId: parentId ?? (row as ArrayRow).parentId ?? null };
		this.#rows = [added, ...this.#rows.filter((item: GridRow): boolean => item.id !== row.id)];
		this.#sorted = null;
	}

	remove(id: RowId): void
	{
		this.#rows = this.#rows.filter((row: GridRow): boolean => row.id !== id);
		this.#sorted = null;
	}

	setRows(rows: GridRow[]): void
	{
		this.#rows = [...rows];
		this.#sorted = null;
	}

	fetch(query: GridQuery): Promise<GridPage>
	{
		const rows = this.#getQueryRows(query);
		const start = (query.page - 1) * query.pageSize;

		return Promise.resolve({ rows: rows.slice(start, start + query.pageSize), totalCount: rows.length });
	}

	/**
	 * The groups of the rows by the values of a column, in the order of the values; the rows without a value go
	 * last. Shown as a tree, a group counts the rows at the top of the tree.
	 */
	fetchGroups(query: GridQuery): Promise<GridGroupPage>
	{
		const grouping = query.grouping;
		if (!grouping)
		{
			return Promise.resolve({ groups: [], totalCount: 0 });
		}

		const rows = this.#getTreeRows(this.#rows, query);
		const byKey = new Map<string, GridRow[]>();
		rows.forEach((row: GridRow): void => {
			const key = getGroupKey(row.values[grouping.columnId]);
			const groupRows = byKey.get(key);
			if (groupRows)
			{
				groupRows.push(row);
			}
			else
			{
				byKey.set(key, [row]);
			}
		});

		const factor = grouping.direction === SortDirection.Desc ? -1 : 1;
		const getKey = this.#getGroupOrder(grouping.columnId);
		const kept = this.#groupOrder.get(grouping.columnId) ?? [];
		const groups = [...byKey.entries()]
			.map(([key, groupRows]): GridGroup => this.#makeGroup(key, groupRows, grouping.columnId))
			.sort((one: GridGroup, other: GridGroup): number => {
				// The order the groups were moved into goes first; the groups it does not know go after it.
				const places = [kept.indexOf(one.key), kept.indexOf(other.key)];
				if (places[0] !== -1 || places[1] !== -1)
				{
					return places[0] === -1 || places[1] === -1 ? places[1] - places[0] : places[0] - places[1];
				}

				if (one.key === '' || other.key === '')
				{
					return Number(one.key === '') - Number(other.key === '');
				}

				return compare(getKey(one), getKey(other)) * factor;
			});
		this.#shownGroupOrder.set(grouping.columnId, groups.map((group: GridGroup): string => group.key));
		const start = (query.page - 1) * query.pageSize;

		return Promise.resolve({
			groups: groups.slice(start, start + query.pageSize),
			totalCount: rows.length,
			hasMore: start + query.pageSize < groups.length,
		});
	}

	/**
	 * What the groups go in the order of: the order of the options of a column of a list, such as the stages of
	 * a funnel, else their values.
	 */
	#getGroupOrder(columnId: string): (group: GridGroup) => number | string
	{
		const options = this.#columns.find((column: GridColumn): boolean => column.id === columnId)?.options ?? [];
		const places = new Map(options.map((option, index: number): [string, number] => [option.id, index]));

		return (group: GridGroup): number | string => places.get(group.key) ?? getSortKey(group.value ?? '');
	}

	#makeGroup(key: string, rows: GridRow[], columnId: string): GridGroup
	{
		const group: GridGroup = { key, value: key === '' ? null : getGroupValue(rows[0].values[columnId]), count: rows.length };
		const aggregates: { [columnId: string]: GroupTotal } = {};
		this.#columns
			.filter((column: GridColumn): boolean => column.aggregate !== undefined)
			.forEach((column: GridColumn): void => {
				const values = rows.map((row: GridRow): CellValue | undefined => row.values[column.id]);
				const total = getGroupTotal(column, values, columnId);
				if (total !== undefined)
				{
					aggregates[column.id] = total;
				}
			});
		if (Object.keys(aggregates).length > 0)
		{
			group.aggregates = aggregates;
		}

		return group;
	}

	/** The rows a query asks for, sorted: of a group, the children of a row, or the top of the tree. */
	#getQueryRows(query: GridQuery): GridRow[]
	{
		let rows = this.#getTreeRows(this.#getSortedRows(query.sort), query);
		if (query.grouping && query.group !== undefined)
		{
			const { columnId } = query.grouping;
			rows = rows.filter((row: GridRow): boolean => getGroupKey(row.values[columnId]) === query.group);
		}

		return rows;
	}

	/**
	 * Shown as a tree, the children of `parentId` or the rows at the top, each with the count of its children;
	 * the rows as they are otherwise.
	 */
	#getTreeRows(rows: GridRow[], query: GridQuery): GridRow[]
	{
		if (!query.tree)
		{
			return rows;
		}

		const ids = new Set(this.#rows.map((row: GridRow): string => String(row.id)));
		const childCounts = new Map<string, number>();
		this.#rows.forEach((row: ArrayRow): void => {
			const parentId = Type.isNil(row.parentId) ? null : String(row.parentId);
			if (parentId !== null && ids.has(parentId))
			{
				childCounts.set(parentId, (childCounts.get(parentId) ?? 0) + 1);
			}
		});
		const parentOf = (row: ArrayRow): string | null => {
			const parentId = Type.isNil(row.parentId) ? null : String(row.parentId);

			return parentId !== null && ids.has(parentId) ? parentId : null;
		};
		const wanted = Type.isNil(query.parentId) ? null : String(query.parentId);

		return rows
			.filter((row: ArrayRow): boolean => parentOf(row) === wanted)
			.map((row: GridRow): GridRow => ({ ...row, childCount: childCounts.get(String(row.id)) ?? 0 }));
	}

	/**
	 * A row out of the fields of the composer: the next id, the value of the group it goes to and its parent. The rows
	 * of the array have no filter of the page, so it is always found.
	 */
	create(draft: GridDraft): Promise<GridAddResult>
	{
		const id = this.#getNextId();
		const values: { [columnId: string]: CellValue } = {};
		for (const [columnId, value] of Object.entries(draft.values))
		{
			// What the cell of the composer showed is kept as it is: a person with the name, not the bare id.
			const shown = draft.display?.[columnId];
			const column = this.#columns.find((item: GridColumn): boolean => item.id === columnId);
			if (shown === undefined)
			{
				values[columnId] = column ? toCellValue(column, value, null) : value as CellValue;
			}
			else
			{
				values[columnId] = shown;
			}
		}

		if (draft.group && draft.group.value !== null)
		{
			values[draft.group.columnId] = draft.group.value;
		}

		const row: ArrayRow = { id, values, parentId: draft.parentId ?? null };
		this.#rows = [row, ...this.#rows];
		this.#sorted = null;
		const { parentId, ...shown } = row;

		return Promise.resolve({
			row: Type.isNil(draft.parentId) ? shown : { ...shown, childCount: 0 },
			group: draft.group?.key,
			parentId: draft.parentId ?? null,
			matchesFilter: true,
		});
	}

	/** The id of a new row: the next number among numbers, else a text one no row has, as the removed leave gaps. */
	#getNextId(): RowId
	{
		const numeric = this.#rows.map((row: GridRow): number => Number(row.id)).filter(Number.isFinite);
		if (numeric.length === this.#rows.length)
		{
			return Math.max(0, ...numeric) + 1;
		}

		const taken = new Set(this.#rows.map((row: GridRow): string => String(row.id)));
		let next = this.#rows.length + 1;
		while (taken.has(`row-${next}`))
		{
			next += 1;
		}

		return `row-${next}`;
	}

	/**
	 * Puts a row, or a block of rows in the order of their ids, next to the neighbour in the array, or before the first
	 * row of the group and the parent they go to. The rows going to another group take its value, their children keep
	 * their own; the rows changed so are given back.
	 */
	moveRow(move: GridRowMove): Promise<GridRow[]>
	{
		const ids = (move.ids ?? [move.id]).map(String);
		const byId = new Map(this.#rows.map((row: ArrayRow): [string, ArrayRow] => [String(row.id), row]));
		const missing = ids.find((id: string): boolean => !byId.has(id));
		const refusal = missing === undefined ? this.#getMoveRefusal(move, ids) : `Row ${missing} not found`;
		if (refusal !== null)
		{
			return Promise.reject(new Error(refusal));
		}

		const block = new Set(ids);
		const rows = this.#rows.filter((row: GridRow): boolean => !block.has(String(row.id)));
		const { group } = move;
		const changed: GridRow[] = [];
		const moved = ids.map((id: string): ArrayRow => {
			let row = byId.get(id) as ArrayRow;
			if (group && getGroupKey(row.values[group.columnId]) !== group.key)
			{
				row = { ...row, values: { ...row.values, [group.columnId]: group.value } };
				const { parentId, ...shown } = row;
				changed.push(shown);
			}

			return 'parentId' in move ? { ...row, parentId: move.parentId ?? null } : row;
		});

		rows.splice(this.#getMoveIndex(rows, move, moved[0]), 0, ...moved);
		this.#rows = rows;
		this.#sorted = null;

		return Promise.resolve(changed);
	}

	/** Why a move cannot be made: the neighbour gone or in the block, or a parent under a row of the block. */
	#getMoveRefusal(move: GridRowMove, ids: string[]): string | null
	{
		if (move.targetId !== null)
		{
			if (ids.includes(String(move.targetId)))
			{
				return `Row ${move.targetId} is in the block moved`;
			}

			if (!this.#rows.some((row: GridRow): boolean => String(row.id) === String(move.targetId)))
			{
				return `Row ${move.targetId} not found`;
			}
		}

		const parentId = 'parentId' in move ? (move.parentId ?? null) : null;
		const under = ids.find((id: string): boolean => this.#isUnder(parentId, id));

		return under === undefined ? null : `Row ${under} cannot go under itself`;
	}

	/**
	 * Puts a group before or after another one of the same column, or first. The order is kept for the column and goes
	 * before the order of the values whatever the direction; the groups that come later go after it.
	 */
	moveGroup(move: GridGroupMove): Promise<void>
	{
		const keys = this.#getGroupKeys(move.columnId);
		const unknown = [move.key, move.targetKey].find((key: string | null): boolean => {
			return key !== null && !keys.includes(key);
		});
		if (unknown !== undefined)
		{
			return Promise.reject(new Error(`Group ${unknown} not found`));
		}

		const order = keys.filter((key: string): boolean => key !== move.key);
		let index = 0;
		if (move.targetKey !== null)
		{
			index = order.indexOf(move.targetKey) + (move.position === 'after' ? 1 : 0);
		}

		order.splice(index, 0, move.key);
		this.#groupOrder.set(move.columnId, order);

		return Promise.resolve();
	}

	/** The groups of a column as the user saw them last, the groups of the rows not shown yet after them. */
	#getGroupKeys(columnId: string): string[]
	{
		const keys = this.#groupOrder.get(columnId) ?? this.#shownGroupOrder.get(columnId) ?? [];
		const values = new Map<string, CellValue | null>();
		this.#rows.forEach((row: GridRow): void => {
			const key = getGroupKey(row.values[columnId]);
			if (!values.has(key))
			{
				values.set(key, key === '' ? null : getGroupValue(row.values[columnId]));
			}
		});
		const known = keys.filter((key: string): boolean => values.has(key));
		const getKey = this.#getGroupOrder(columnId);
		const sortKey = (key: string): number | string => getKey({ key, value: values.get(key) ?? null, count: 0 });
		const rest = [...values.keys()]
			.filter((key: string): boolean => !known.includes(key))
			.sort((one: string, other: string): number => {
				if (one === '' || other === '')
				{
					return Number(one === '') - Number(other === '');
				}

				return compare(sortKey(one), sortKey(other));
			});

		return [...known, ...rest];
	}

	/** The place of a row moved among the other rows: by its neighbour, else the first of its group and parent. */
	#getMoveIndex(rows: ArrayRow[], move: GridRowMove, moved: ArrayRow): number
	{
		if (move.targetId !== null)
		{
			const index = rows.findIndex((item: GridRow): boolean => item.id === move.targetId);

			return move.position === 'after' ? index + 1 : index;
		}

		const { group } = move;
		const inTree = 'parentId' in move;
		const parentKey = Type.isNil(moved.parentId) ? null : String(moved.parentId);
		const first = rows.findIndex((item: ArrayRow): boolean => {
			const isOfGroup = !group || getGroupKey(item.values[group.columnId]) === group.key;
			const isOfParent = !inTree || (Type.isNil(item.parentId) ? null : String(item.parentId)) === parentKey;

			return isOfGroup && isOfParent;
		});

		return Math.max(first, 0);
	}

	/** Whether a parent is the row itself or one of its descendants. */
	#isUnder(parentId: RowId | null, id: RowId): boolean
	{
		const parents = new Map(this.#rows.map((row: ArrayRow): [string, string | null] => [
			String(row.id),
			Type.isNil(row.parentId) ? null : String(row.parentId),
		]));
		const seen = new Set<string>();
		let current = Type.isNil(parentId) ? null : String(parentId);
		while (current !== null && !seen.has(current))
		{
			if (current === String(id))
			{
				return true;
			}

			seen.add(current);
			current = parents.get(current) ?? null;
		}

		return false;
	}

	update(id: RowId, columnId: string, value: EditValue, display?: CellValue): Promise<GridRow>
	{
		const index = this.#rows.findIndex((row: GridRow): boolean => row.id === id);
		if (index === -1)
		{
			return Promise.reject(new Error(`Row ${id} not found`));
		}

		const previous = this.#rows[index].values[columnId] ?? null;
		const column = this.#columns.find((item: GridColumn): boolean => item.id === columnId);
		let shown: CellValue = value as CellValue;
		if (display !== undefined)
		{
			shown = display;
		}
		else if (column)
		{
			shown = toCellValue(column, value, previous);
		}
		else if (Type.isPlainObject(value))
		{
			// A sum is the one raw value no cell shows as it is: it needs its text even without the columns.
			const { amount, currency } = value as { amount: number, currency: string };
			shown = formatMoney(amount, currency);
		}

		const row = { ...this.#rows[index], values: { ...this.#rows[index].values, [columnId]: shown } };
		this.#rows[index] = row;
		this.#sorted = null;

		return Promise.resolve(row);
	}

	/**
	 * A row it has not is gone, as the controller tells it: NOT_FOUND. Ids match by their text, as the grid finds
	 * the row on screen: a row it has must not be taken for gone and removed for the type of its id.
	 */
	fetchRow(id: RowId): Promise<GridRow>
	{
		const row = this.#rows.find((item: GridRow): boolean => String(item.id) === String(id));
		if (row)
		{
			return Promise.resolve(row);
		}

		return Promise.reject(new HttpClient.ControllerError({
			errors: [{ code: 'NOT_FOUND', message: `Row ${id} not found` }],
		}));
	}

	/** Keeps a row the host puts in the grid in place of its own, under the same parent, so that a reload finds it. */
	takeRow(row: GridRow): GridRow
	{
		const index = this.#rows.findIndex((item: GridRow): boolean => String(item.id) === String(row.id));
		if (index !== -1)
		{
			const parentId = (this.#rows[index] as ArrayRow).parentId ?? null;
			const kept: ArrayRow = { ...row, id: this.#rows[index].id, parentId };
			this.#rows[index] = kept;
			this.#sorted = null;
		}

		return row;
	}

	/** The sort keys are taken once per row, not on every comparison. */
	#getSortedRows(sort: GridQuery['sort']): GridRow[]
	{
		if (!sort)
		{
			return this.#rows;
		}

		const key = `${sort.columnId}:${sort.direction}`;
		if (this.#sorted?.key !== key)
		{
			const factor = sort.direction === SortDirection.Desc ? -1 : 1;
			const keyed = this.#rows.map((row: GridRow): KeyedRow => [getSortKey(row.values[sort.columnId]), row]);
			keyed.sort((a: KeyedRow, b: KeyedRow): number => compare(a[0], b[0]) * factor);
			this.#sorted = { key, rows: keyed.map((item: KeyedRow): GridRow => item[1]) };
		}

		return this.#sorted.rows;
	}
}
