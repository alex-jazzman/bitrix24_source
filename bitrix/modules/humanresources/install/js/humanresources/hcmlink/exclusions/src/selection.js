export const EXCLUSION_ROW_ID_PREFIX = 'excl_';

export type GridSelection = {
	personIds: Array<number>,
	excludedUserIds: Array<number>,
};

/**
 * The grid draws two mutually exclusive sources through one set of rows, so the group action has to
 * tell them apart before it picks an operation: a plain identifier addresses a person mapping, a
 * prefixed one addresses the excluded user.
 */
export function splitGridSelection(rowIds: Array<string | number> | null): GridSelection
{
	const personIds = [];
	const excludedUserIds = [];

	for (const rowId of rowIds ?? [])
	{
		const value = String(rowId);
		const isExclusion = value.startsWith(EXCLUSION_ROW_ID_PREFIX);
		const id = toPositiveInt(isExclusion ? value.slice(EXCLUSION_ROW_ID_PREFIX.length) : value);

		if (id === null)
		{
			continue;
		}

		(isExclusion ? excludedUserIds : personIds).push(id);
	}

	return { personIds, excludedUserIds };
}

// A row identifier of an unknown shape belongs to neither operation and is dropped: guessing it into
// one of them would remove a record the user never selected.
function toPositiveInt(value: string): number | null
{
	if (!/^\d+$/.test(value))
	{
		return null;
	}

	const id = Number(value);

	return id > 0 ? id : null;
}
