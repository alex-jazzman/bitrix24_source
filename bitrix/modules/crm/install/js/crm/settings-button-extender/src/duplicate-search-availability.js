const LEGACY_DUPLICATE_SEARCH_ENTITY_TYPE_IDS = new Set([1, 3, 4]);

export function isDuplicateSearchMenuItemAvailable(
	entityTypeId: number,
	duplicateSearchAvailable: boolean,
): boolean
{
	if (LEGACY_DUPLICATE_SEARCH_ENTITY_TYPE_IDS.has(entityTypeId))
	{
		return false;
	}

	return duplicateSearchAvailable;
}
