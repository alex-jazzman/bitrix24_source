import { Dom } from 'main.core';

import './row-drag.css';

/**
 * Where the line of a place stands: above or under an entry of the body, or the frame of the entry a row goes
 * into. The indent moves the start of the line in from the start of the row, to the level of the place.
 */
export type LinePlace = {
	entryIndex: number,
	zone: 'before' | 'after' | 'inside',
	indent?: number,
};

const GROUP_ROW_CLASS = 'ui-data-grid-group-row';

/**
 * The top and the height of a row where it is seen: the box of a cell for the header of a group, which may stand
 * stuck at the top of the frame, or pushed up by the next header, far from its row gone above.
 */
export function getSeenBox(row: HTMLElement): { top: number, height: number }
{
	const cell = Dom.hasClass(row, GROUP_ROW_CLASS) ? row.firstElementChild : null;
	const { top, height } = (cell ?? row).getBoundingClientRect();

	return { top, height };
}

/**
 * Draws the line of a place at its row, for the pointer and the keyboard alike. The row is found among the
 * rendered ones; a place out of the window of rows, or none, hides the line. The geometry is read before
 * anything is written.
 */
export function drawDropLine(line: HTMLElement, root: HTMLElement, body: HTMLElement, place: LinePlace | null): void
{
	const row = place === null
		? null
		: body.querySelector<HTMLElement>(`:scope > tr[aria-rowindex="${place.entryIndex + 2}"]`);
	if (place === null || row === null)
	{
		line.toggleAttribute('hidden', true);

		return;
	}

	const rect = row.getBoundingClientRect();
	const seen = getSeenBox(row);
	const rootRect = root.getBoundingClientRect();
	const indent = Math.max(place.indent ?? 0, 0);
	const isRtl = indent > 0 && getComputedStyle(row).direction === 'rtl';
	const left = Math.max(rect.left + (isRtl ? 0 : indent), rootRect.left);
	const right = Math.min(rect.right - (isRtl ? indent : 0), rootRect.right);
	const isInside = place.zone === 'inside';
	const top = place.zone === 'after' ? seen.top + seen.height : seen.top;

	Dom.toggleClass(line, '--inside', isInside);
	line.toggleAttribute('hidden', false);
	Dom.style(line, {
		width: `${Math.max(right - left, 0)}px`,
		height: isInside ? `${seen.height}px` : '',
		transform: `translate(${left - rootRect.left}px, ${top - rootRect.top}px)`,
	});
}
