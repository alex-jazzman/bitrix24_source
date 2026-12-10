import { Type } from 'main.core';

import { SEARCH_COLUMN_PART_CLASS, SEARCH_OWN_POPUP_CLASS } from '../const/const';

const NON_CLOSING_AREA_SELECTOR = `.${SEARCH_OWN_POPUP_CLASS}, .${SEARCH_COLUMN_PART_CLASS}`;

/**
 * Does this pointer press close the search of a list column? Everything outside the column does, except the
 * marked nodes that stand outside the column's DOM and still count as its part: a menu the search opened in
 * `document.body` (`SEARCH_OWN_POPUP_CLASS`) and a surface laid over the column (`SEARCH_COLUMN_PART_CLASS`).
 *
 * A column off the document is parked in the cache of the navigator, so no press closes its search. A null
 * column is gone for good, and the press closes the search as before.
 */
export function isSearchClosingClick(event: MouseEvent, container: ?HTMLElement): boolean
{
	if (container && !container.isConnected)
	{
		return false;
	}

	return !event.composedPath().some((node) => {
		if (container && node === container)
		{
			return true;
		}

		return Type.isElementNode(node) && node.matches(NON_CLOSING_AREA_SELECTOR);
	});
}
