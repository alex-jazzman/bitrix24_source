// Splits a sequence into consecutive runs, starting a new run wherever `startsGroup` answers true
// for an item — the item itself opens the new run rather than closing the previous one.
export function groupByFlag<T>(items: readonly T[], startsGroup: (item: T) => boolean): T[][]
{
	const groups: T[][] = [];
	let current: T[] = [];

	items.forEach((item: T): void => {
		if (startsGroup(item))
		{
			if (current.length > 0)
			{
				groups.push(current);
			}

			current = [item];

			return;
		}

		current.push(item);
	});

	if (current.length > 0)
	{
		groups.push(current);
	}

	return groups;
}
