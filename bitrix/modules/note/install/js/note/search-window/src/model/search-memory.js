/**
 * What the search was showing when it was closed, for the life of the page: a reload starts the search anew.
 */
export function createSearchMemory()
{
	let kept = null;

	return {
		save(snapshot: Object): void
		{
			kept = { ...snapshot };
		},

		load(): ?Object
		{
			return kept;
		},
	};
}

let pageMemory = null;

/**
 * One memory per page, for the window and the screen of the phone alike.
 */
export function getSearchMemory(): Object
{
	pageMemory ??= createSearchMemory();

	return pageMemory;
}
