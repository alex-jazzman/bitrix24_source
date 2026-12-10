import { Dom } from 'main.core';
import { Tooltip, TooltipPosition } from 'ui.system.tooltip';

const SHOW_DELAY = 500;

// A phone takes a tap for hover, and a screen without hover has nothing to rest the pointer on.
function isTouchLayout(): boolean
{
	return Dom.hasClass(document.documentElement, 'note-mobile') || window.matchMedia('(hover: none)').matches;
}

// The tooltip of a whole row of the panel: to the right of it, so it covers no rows next to this one, and no
// wider than the area of the tree. Null where there is no hover to raise it.
export function attachShareTooltip(row: HTMLElement, text: string): { destroy(): void } | null
{
	if (isTouchLayout())
	{
		return null;
	}

	const area = row.closest('.tree-scroll');
	const maxWidth = area instanceof HTMLElement && area.clientWidth > 0 ? area.clientWidth : undefined;

	return new Tooltip({
		target: row,
		content: text,
		showDelay: SHOW_DELAY,
		position: TooltipPosition.Right,
		maxWidth,
	});
}
