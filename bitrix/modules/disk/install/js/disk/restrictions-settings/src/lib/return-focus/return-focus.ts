import { Type } from 'main.core';

/**
 * Gives the keyboard back the place it stood on. A button that goes disabled while a request travels
 * drops the focus on the body, and a dialog left standing behind an overlay with the focus there is
 * a dialog the keyboard cannot come back to.
 *
 * Only a focus that was actually lost is given back, and only to a place still on the screen: the
 * administrator may have moved on while the request travelled, and a node that left the screen is
 * no place to stand on.
 */
export function returnFocusIfLost(target: Element | null): void
{
	if (document.activeElement !== document.body)
	{
		return;
	}

	if (Type.isElementNode(target) && document.contains(target))
	{
		target.focus();
	}
}
