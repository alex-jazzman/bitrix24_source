type ExclusionGridFilter = { entityId?: number, name?: string };

export function readExclusionGridFilter(grid: HTMLElement | null): ExclusionGridFilter | null
{
	const value = grid?.querySelector<HTMLElement>('[data-crm-exclusion-filter]')?.dataset.crmExclusionFilter;
	if (value === undefined)
	{
		return null;
	}

	try
	{
		const filter = JSON.parse(value);
		if (
			filter === null
			|| typeof filter !== 'object'
			|| Array.isArray(filter)
			|| Object.keys(filter).some((key) => key !== 'entityId' && key !== 'name')
			|| ('entityId' in filter && (!Number.isSafeInteger(filter.entityId) || filter.entityId <= 0))
			|| ('name' in filter && typeof filter.name !== 'string')
		)
		{
			return null;
		}

		return filter;
	}
	catch
	{
		return null;
	}
}
