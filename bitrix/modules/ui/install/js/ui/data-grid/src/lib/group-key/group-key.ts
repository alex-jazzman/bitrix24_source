import { Type } from 'main.core';

import { CellType } from '../../const/const';
import { formatDate } from '../date-format/date-format';
import { type CellValue, type PercentValue } from '../../model/grid/types';

/**
 * What tells the groups of a column apart: the id of a value that has one, such as a person or an item of a list,
 * else the text it shows; '' for no value.
 */
export function getGroupKey(value: CellValue | undefined): string
{
	if (Type.isNil(value) || value === '')
	{
		return '';
	}

	if (Type.isArray(value))
	{
		return value.length > 0 ? getGroupKey(value[0] as CellValue) : '';
	}

	if (Type.isPlainObject(value))
	{
		const object = value as { [key: string]: unknown };
		for (const key of ['id', 'value', 'text', 'name', 'title'])
		{
			if (Type.isNumber(object[key]) || Type.isStringFilled(object[key]))
			{
				return String(object[key]);
			}
		}

		return '';
	}

	return String(value);
}

/** A date and a percent written as the cell of the column writes them; null for a value of another type. */
function formatByType(value: CellValue, type: string | undefined): string | null
{
	if (Type.isNumber(value) && (type === CellType.Date || type === CellType.DateTime))
	{
		return formatDate(value as number, type === CellType.DateTime);
	}

	if (type === CellType.Percent)
	{
		return `${Type.isPlainObject(value) ? (value as PercentValue).value : value as number}%`;
	}

	return null;
}

/**
 * The name of a group as its header shows it in a text: the text of its value, or the name of no value. A date
 * and a percent are written by the type of the column.
 */
export function getGroupTitle(value: CellValue | null, emptyTitle: string, type?: string): string
{
	if (Type.isNil(value) || value === '')
	{
		return emptyTitle;
	}

	if (Type.isArray(value))
	{
		return value.length > 0 ? getGroupTitle(value[0] as CellValue, emptyTitle, type) : emptyTitle;
	}

	const typed = formatByType(value, type);
	if (typed !== null)
	{
		return typed;
	}

	if (Type.isPlainObject(value))
	{
		const object = value as { [key: string]: unknown };
		for (const key of ['text', 'name', 'title', 'value'])
		{
			if (Type.isStringFilled(object[key]))
			{
				return object[key] as string;
			}
		}

		return emptyTitle;
	}

	return String(value);
}
