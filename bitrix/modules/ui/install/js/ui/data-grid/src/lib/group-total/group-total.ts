import { Type } from 'main.core';

import { getGroupKey } from '../group-key/group-key';
import {
	type CellValue,
	type DistributionItem,
	type DistributionTotal,
	type EnumOption,
	type EnumValue,
	type PeopleTotal,
	type UserValue,
} from '../../model/grid/types';

/** As many people as the header of a group shows photos of: the stack of photos shows three. */
export const PEOPLE_LIMIT = 3;

/** The values of a cell one by one, each once: a list gives its items, a value itself; the empty ones are left out. */
function getDistinctValues(value: CellValue | undefined): Map<string, CellValue>
{
	const values = new Map<string, CellValue>();
	for (const item of (Type.isArray(value) ? value : [value]) as Array<CellValue | undefined>)
	{
		const key = getGroupKey(item);
		if (key !== '' && !values.has(key))
		{
			values.set(key, item as CellValue);
		}
	}

	return values;
}

/**
 * The people of the rows of a group in a column of users: the ones with more rows first, of as many the one met
 * first, as many as the header shows, and how many different people there are. A person counts once in a row.
 * None without a person.
 */
export function countPeople(values: Array<CellValue | undefined>): PeopleTotal | undefined
{
	const people = new Map<string, { user: UserValue, rows: number }>();
	values.forEach((value: CellValue | undefined): void => {
		getDistinctValues(value).forEach((user: CellValue, key: string): void => {
			const person = people.get(key);
			if (person)
			{
				person.rows++;
			}
			else if (Type.isPlainObject(user))
			{
				people.set(key, { user: user as UserValue, rows: 1 });
			}
		});
	});

	if (people.size === 0)
	{
		return undefined;
	}

	// The sort is stable: of the people with as many rows, the one met first stays first.
	const busiest = [...people.values()].sort((one, other): number => other.rows - one.rows);

	return { users: busiest.slice(0, PEOPLE_LIMIT).map((person): UserValue => person.user), count: people.size };
}

/**
 * The rows of a group by the values of a list column, in the order of its options, the values out of them after,
 * as met. A value counts once in a row and keeps the text and the style of its option when it has none of its own.
 * None without a value.
 */
export function countDistribution(
	values: Array<CellValue | undefined>,
	options: EnumOption[],
): DistributionTotal | undefined
{
	const items = new Map<string, DistributionItem>();
	values.forEach((value: CellValue | undefined): void => {
		getDistinctValues(value).forEach((item: CellValue, key: string): void => {
			const counted = items.get(key);
			if (counted)
			{
				counted.count++;

				return;
			}

			const option = options.find((choice: EnumOption): boolean => choice.id === key);
			const shown = (Type.isPlainObject(item) ? item : {}) as Partial<EnumValue>;
			items.set(key, {
				id: key,
				text: shown.text ?? option?.text ?? key,
				style: shown.style ?? option?.style ?? '',
				count: 1,
			});
		});
	});

	if (items.size === 0)
	{
		return undefined;
	}

	const places = new Map(options.map((option: EnumOption, index: number): [string, number] => [option.id, index]));
	const place = (item: DistributionItem): number => places.get(item.id) ?? options.length;

	return { items: [...items.values()].sort((one, other): number => place(one) - place(other)) };
}
