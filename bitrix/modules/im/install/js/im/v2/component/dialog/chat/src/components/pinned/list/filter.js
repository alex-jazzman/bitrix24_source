import type { PinEntry } from '../../../helpers/pin-sequence';

/**
 * @description
 * Apart from both the list and the header: the chips ride in the header, the filtering happens in
 * the list, and neither owns the other.
 */
export const PinFilter = Object.freeze({
	all: 'all',
	personal: 'personal',
	shared: 'shared',
});

/**
 * @description
 * The one place the filter is expressed - the list draws through it and the header counts through
 * it, so a chip can never disagree with what the list shows.
 */
export function matchesFilter(entry: PinEntry, filter: string): boolean
{
	if (filter === PinFilter.personal)
	{
		return entry.isPersonal;
	}

	if (filter === PinFilter.shared)
	{
		return !entry.isPersonal;
	}

	return true;
}
