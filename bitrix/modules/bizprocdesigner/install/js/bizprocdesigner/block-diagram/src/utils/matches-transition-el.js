// Match the transition root data-id to the current queue item.
// Missing items belong to a finished queue; missing data-id preserves the type-filter fallback.
// Compare identifiers as strings because DOM attributes are strings.
export function matchesTransitionEl(el: ?HTMLElement, item: ?{ id: string | number }): boolean
{
	if (!item)
	{
		return false;
	}

	const elId = el?.getAttribute?.('data-id');
	if (elId === null || elId === undefined)
	{
		return true;
	}

	return String(elId) === String(item.id);
}
