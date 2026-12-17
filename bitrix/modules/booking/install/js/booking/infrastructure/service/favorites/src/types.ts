export type FavoritesRequest = {
	resourcesIds: number[],
};

/**
 * The answer of the favorites actions: the whole list of the manager, already laid out in the
 * personal order the next page load will read. Only the identifiers are read here.
 */
export type FavoritesDto = {
	managerId: number,
	resources: Array<{ id: number }>,
};
