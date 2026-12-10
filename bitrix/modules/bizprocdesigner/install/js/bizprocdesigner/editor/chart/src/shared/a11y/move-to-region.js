import { focusProgrammatically } from '../utils/focus';
import { announce, cancelAnnounceSequence } from './announce';
import {
	findRegionByElement,
	getAdjacentRegion,
	getOrderedRegions,
	runRegionEnterHandler,
} from './region-registry';

/**
 * Moves the focus to the region next to the one it stands in and says the name of the region it
 * entered, then lets the owner of the region add its own words after the name. Returns false when
 * there is nowhere to go: with a single live region the move would end where it started, and a key
 * without an effect is better left to the page.
 *
 * Whatever the editor has not said yet of the previous sequence is dropped before the focus moves:
 * after the name of a region it would be speaking about the place the user has left.
 */
export function moveToAdjacentRegion(step: 1 | -1): boolean
{
	if (getOrderedRegions().length < 2)
	{
		return false;
	}

	const current = findRegionByElement(document.activeElement);
	const target = getAdjacentRegion(current === null ? null : current.id, step);

	if (target === null)
	{
		return false;
	}

	cancelAnnounceSequence();
	focusProgrammatically(target.element);
	announce(target.label);
	runRegionEnterHandler(target.id);

	return true;
}
