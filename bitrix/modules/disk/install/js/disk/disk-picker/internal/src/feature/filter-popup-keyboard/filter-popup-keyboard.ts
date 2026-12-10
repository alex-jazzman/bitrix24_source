import { findFilterPopup } from '../../lib/filter-popup-detector/filter-popup-detector';
import { isFilterSearchShowed, readFilterId } from '../../lib/filter-search-dom/filter-search-dom';
import {
	closeFilterPopupById,
	hasLayerAboveFilterPopup,
} from '../../infrastructure/service/filter-popup/filter-popup';

// Keyboard scenarios of the modern settings popup of the picker's filter. Legacy and an
// unrecognized popup keep the master behavior: nothing here acts on them.

// Tab out of the search leaves the modern popup open behind the focus, so it is closed through
// main. A popup that is already closing (no showed class) is left to finish on its own.
export function closeFilterPopupOnSearchExit(host: HTMLElement | null, active: Element | null): boolean
{
	if (!host || !active || !host.contains(active))
	{
		return false;
	}

	if (findFilterPopup(host).version !== 'modern' || !isFilterSearchShowed(host))
	{
		return false;
	}

	return closeFilterPopupById(readFilterId(host));
}

// The modern popup leaves Escape to a layer shown above it (a preset menu, a date picker),
// so the picker must not take that press for itself either.
export function isEscapeOwnedByLayerAboveFilterPopup(host: HTMLElement | null): boolean
{
	if (findFilterPopup(host).version !== 'modern')
	{
		return false;
	}

	return hasLayerAboveFilterPopup(readFilterId(host));
}
