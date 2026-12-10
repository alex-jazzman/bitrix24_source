import { Dom, Reflection, Runtime, Tag, Text, Type } from 'main.core';
import { Center } from 'ui.notification';

import { CellType } from '../../const/const';
import { getColumnMeta } from '../../lib/cell-type/cell-type';
import {
	type CellValue,
	type ColumnFilter,
	type EnumOption,
	type EnumValue,
	type FilterItem,
	type GridColumn,
	type LinkValue,
	type StageValue,
	type UserValue,
} from '../../model/grid/types';

type FilterValues = { [field: string]: unknown };

type FilterFieldData = { NAME: string, HTML?: string };

export type FilterInstance = {
	getApi: () => {
		extendFilter: (fields: FilterValues) => void,
		setFields: (fields: FilterValues) => void,
		apply: () => void,
	},
	getFilterFieldsValues: () => FilterValues,
	/** The fields or the search of the filter are filled. */
	isAppliedUserFilter: () => boolean,
	getPreset: () => {
		getFields: () => HTMLElement[],
		addField: (field: FilterFieldData, disableSaveFieldsSort: boolean) => void,
	},
	/** A field the filter may not take, as one past the tariff, is vetoed by a listener of its own. */
	isFieldsChangePrevented: (fields: string[], current: string[]) => boolean,
	/** The fields asked for, or an object with the ERROR of the server when it refuses. */
	fetchFields: (names: string[], current: string[]) => Promise<FilterFieldData[] | { ERROR?: string }>,
	getHiddenElement: () => HTMLElement,
	saveFieldsSort: () => void,
	params: { FIELDS: FilterFieldData[] },
};

type FilterManager = {
	getById: (id: string) => FilterInstance | null,
};

function getFilter(filterId: string): FilterInstance | null
{
	return (Reflection.getClass('BX.Main.filterManager') as FilterManager | null)?.getById(filterId) ?? null;
}

type FilterItemReader = (value: CellValue, column: GridColumn) => FilterItem | null;

const readText: FilterItemReader = (value) => {
	return Type.isStringFilled(value) ? { id: value as string, label: value as string } : null;
};

const readUser: FilterItemReader = (value) => {
	const user = value as UserValue;

	return Type.isPlainObject(value) ? { id: String(user.id), label: user.name } : null;
};

const FILTER_ITEM_READERS: { [type: string]: FilterItemReader } = {
	// A list of users is filtered by one of them at a time.
	[CellType.User]: readUser,
	[CellType.Users]: readUser,
	[CellType.Enum]: (value) => {
		const option = value as EnumValue;

		return Type.isPlainObject(value) ? { id: option.id, label: option.text } : null;
	},
	[CellType.Stage]: (value, column) => {
		const id = (value as StageValue).id;
		const option = column.options?.find((item: EnumOption): boolean => item.id === id);

		return { id, label: option?.text ?? id };
	},
	[CellType.Boolean]: (value, column) => {
		return Type.isBoolean(value) ? { id: value ? 'Y' : 'N', label: column.title } : null;
	},
	[CellType.Link]: (value) => {
		const link = value as LinkValue;

		return Type.isNil(link.id) ? null : { id: String(link.id), label: link.text };
	},
	[CellType.Text]: readText,
	[CellType.Tags]: readText,
};

/**
 * The value of a cell the way the filter names it, or null when the column is not filtered
 * by value or the cell is empty. A custom type names its value itself.
 */
export function getFilterItem(column: GridColumn, value: CellValue): FilterItem | null
{
	if (!column.filter || Type.isNil(value))
	{
		return null;
	}

	const reader = getColumnMeta(column).filterValue ?? FILTER_ITEM_READERS[column.type];

	return reader ? reader(value, column) : null;
}

/** The fields of the filter that show only the rows with this value. */
export function buildFilterFields(filter: ColumnFilter, item: FilterItem): FilterValues
{
	switch (filter.format)
	{
		case 'user':
			return { [filter.field]: [item.id], [`${filter.field}_label`]: [item.label] };
		case 'entity':
			return { [filter.field]: [`${filter.prefix ?? ''}${item.id}`], [`${filter.field}_label`]: [item.label] };
		case 'enum':
			// A multiple list of main.ui.filter takes its choice as an object by index and drops an array.
			return { [filter.field]: { 0: item.id } };
		case 'select':
		case 'boolean':
			return { [filter.field]: item.id };
		default:
			return { [filter.field]: item.label };
	}
}

/** The value the filter keeps for the item: the id, with its prefix for an entity, or the text. */
function getExpectedValue(filter: ColumnFilter, item: FilterItem): string
{
	if (filter.format === 'entity')
	{
		return `${filter.prefix ?? ''}${item.id}`;
	}

	return filter.format === 'string' ? item.label : item.id;
}

/**
 * The filter narrows the list to this value alone. A field that holds it among others, as
 * a preset of several statuses does, is no filter by the value: the cell offers to narrow it.
 */
export function isFilterItemActive(values: FilterValues, filter: ColumnFilter, item: FilterItem): boolean
{
	const current = values[filter.field];
	const expected = getExpectedValue(filter, item);
	if (Type.isArray(current) || Type.isPlainObject(current))
	{
		const list = Object.values(current as object).map(String);

		return list.length === 1 && list[0] === expected;
	}

	return String(current ?? '') === expected;
}

/**
 * The fields without the item: a field of several values keeps the others, with their labels,
 * a field left empty goes away.
 */
function withoutItem(values: FilterValues, filter: ColumnFilter, item: FilterItem): FilterValues
{
	const rest = { ...values };
	const labelField = `${filter.field}_label`;
	const current = values[filter.field];
	const list = Type.isArray(current) || Type.isPlainObject(current) ? Object.values(current as object).map(String) : [];
	const index = list.indexOf(getExpectedValue(filter, item));
	if (list.length < 2 || index === -1)
	{
		delete rest[filter.field];
		delete rest[labelField];

		return rest;
	}

	const others = list.filter((_: string, position: number): boolean => position !== index);
	rest[filter.field] = Type.isArray(current) ? others : { ...others };
	const labels = values[labelField];
	if (Type.isArray(labels))
	{
		rest[labelField] = labels.filter((_: unknown, position: number): boolean => position !== index);
	}

	return rest;
}

/**
 * The filter keeps the values of the fields its preset shows and drops the rest, so a field
 * the preset lacks is brought in first, the way the filter brings in a field chosen in its own list:
 * a field the filter refuses leaves the filter as it is.
 */
export async function ensureField(instance: FilterInstance, name: string): Promise<boolean>
{
	const preset = instance.getPreset();
	const current = preset.getFields().map((element: HTMLElement): string => element.dataset.name ?? '');
	if (current.includes(name))
	{
		return true;
	}

	if (instance.isFieldsChangePrevented([...current, name], current))
	{
		return false;
	}

	const fields = await instance.fetchFields([name], current);
	if (!Type.isArray(fields))
	{
		if (Type.isStringFilled(fields?.ERROR))
		{
			Center.notify({ content: Text.encode(fields.ERROR as string) });
		}

		return false;
	}

	instance.params.FIELDS.push(...fields);
	const field = fields.find((item: FilterFieldData): boolean => item.NAME === name);
	if (!field)
	{
		return true;
	}

	preset.addField(field, true);
	if (Type.isStringFilled(field.HTML))
	{
		const wrap = Tag.render`<div></div>`;
		Dom.append(wrap, instance.getHiddenElement());
		await Runtime.html(wrap, field.HTML);
	}
	instance.saveFieldsSort();

	return true;
}

export function readFilterValues(filterId: string): FilterValues
{
	return getFilter(filterId)?.getFilterFieldsValues() ?? {};
}

/** The user has narrowed the list by the filter: none on the page narrows nothing. */
export function isFilterApplied(filterId: string): boolean
{
	return getFilter(filterId)?.isAppliedUserFilter() ?? false;
}

/**
 * Shows only the rows with the value, or takes the value out of the filter when it is
 * already there; the other fields of the filter stay as they are.
 */
export async function toggleFilterItem(filterId: string, filter: ColumnFilter, item: FilterItem): Promise<void>
{
	const instance = getFilter(filterId);
	if (!instance)
	{
		return;
	}

	const values = instance.getFilterFieldsValues();
	if (!isFilterItemActive(values, filter, item))
	{
		if (await ensureField(instance, filter.field))
		{
			instance.getApi().extendFilter(buildFilterFields(filter, item));
		}

		return;
	}

	instance.getApi().setFields(withoutItem(values, filter, item));
	instance.getApi().apply();
}
