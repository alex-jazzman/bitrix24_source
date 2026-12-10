import { Dom } from 'main.core';

import { findScroller } from '../window-pin/window-pin';

export type Bounds = {
	left: number,
	top: number,
	right: number,
	bottom: number,
};

/** A part of the grid standing over the rows at an edge of the area they are seen in. */
export type Cover = {
	side: 'left' | 'top' | 'right' | 'bottom',
	bounds: Bounds,
};

export type RevealOptions = {
	/** The frame the table scrolls in. */
	viewport: HTMLElement,
	/** The width of the pinned columns, the service ones included: the other columns go under them. */
	pinnedWidth: number,
	/** What else stands over the rows: the bulk panel following the window, the tabs of the ears. */
	covers: Cover[],
};

const PINNED_CELL = '.ui-data-grid-table__cell:is(.--pinned, .--service)';
/** The focus ring of the design system: 2 wide, 2 off its control (--ui-data-grid-focus-room). */
const FOCUS_ROOM = 4;

/**
 * The box of a part where its transition takes it: the bulk panel slides in and the tab of an ear slides out
 * by a transform, which the box on screen has only in part while they move.
 */
export function getSettledBounds(element: HTMLElement): Bounds
{
	const rect = element.getBoundingClientRect();
	const transform = getComputedStyle(element).transform;
	const matrix = transform && transform !== 'none' ? new DOMMatrixReadOnly(transform) : null;
	const x = matrix?.m41 ?? 0;
	const y = matrix?.m42 ?? 0;

	return { left: rect.left - x, top: rect.top - y, right: rect.right - x, bottom: rect.bottom - y };
}

/**
 * How far to scroll for the span of a control to lie within the span of the area, its start first when the
 * area is too small for it.
 */
export function getRevealShift(start: number, end: number, min: number, max: number): number
{
	if (start < min || end - start > max - min)
	{
		return start - min;
	}

	return end > max ? end - max : 0;
}

/** Cuts the area by the covers at its edges that stand across the box of the control. */
export function getFreeArea(area: Bounds, box: Bounds, covers: Cover[]): Bounds
{
	const free = { ...area };
	for (const { side, bounds } of covers)
	{
		const across = side === 'left' || side === 'right'
			? bounds.top < box.bottom && bounds.bottom > box.top
			: bounds.left < box.right && bounds.right > box.left;
		if (!across)
		{
			continue;
		}

		switch (side)
		{
			case 'left':
				free.left = Math.max(free.left, bounds.right);
				break;
			case 'right':
				free.right = Math.min(free.right, bounds.left);
				break;
			case 'top':
				free.top = Math.max(free.top, bounds.bottom);
				break;
			default:
				free.bottom = Math.min(free.bottom, bounds.top);
		}
	}

	return free;
}

/**
 * The part of the frame of the grid seen on the screen and what scrolls it up and down: the frame itself in
 * the viewport layout, the page or the block it is in for the inline one (null for the document).
 */
function getSeenArea(viewport: HTMLElement): { area: Bounds, scroller: HTMLElement | null }
{
	const frame = viewport.getBoundingClientRect();
	const scroller = viewport.scrollHeight > viewport.clientHeight ? viewport : findScroller(viewport);
	const top = scroller ? scroller.getBoundingClientRect().top + scroller.clientTop : 0;
	const bottom = scroller ? top + scroller.clientHeight : document.documentElement.clientHeight;

	return {
		area: {
			left: frame.left + viewport.clientLeft,
			top: Math.max(frame.top + viewport.clientTop, top),
			right: frame.left + viewport.clientLeft + viewport.clientWidth,
			bottom: Math.min(frame.top + viewport.clientTop + viewport.clientHeight, bottom),
		},
		scroller,
	};
}

/**
 * The part of the screen the rows of the grid are seen in: under the header of the table, which sticks to the top
 * of the frame, or to the top of the window or the block an inline grid scrolls with once the grid goes up past it.
 */
export function getRowArea(viewport: HTMLElement): Bounds
{
	const { area, scroller } = getSeenArea(viewport);
	const header = viewport.querySelector('thead');
	if (!header)
	{
		return area;
	}

	const top = scroller ? scroller.getBoundingClientRect().top + scroller.clientTop : 0;
	// The height as the cells of the header stand over the rows, to the fraction of a pixel (getTableCovers).
	const height = header.getBoundingClientRect().height;

	return { ...area, top: (scroller === viewport ? top : Math.max(0, top)) + height };
}

/**
 * The header of the group of a row, which stays at the top of the frame while the rows of its group scroll under
 * it: its cells stick, not the row, so the box of a cell is where the header stands now.
 */
function getGroupCovers(target: HTMLElement, area: Bounds): Cover[]
{
	const row = target.closest('tr');
	if (!row || row.parentElement?.tagName !== 'TBODY' || Dom.hasClass(row, 'ui-data-grid-group-row')
		|| !row.closest('.ui-data-grid-table.--sticky-header'))
	{
		return [];
	}

	let header = row.previousElementSibling;
	while (header && !Dom.hasClass(header as HTMLElement, 'ui-data-grid-group-row'))
	{
		header = header.previousElementSibling;
	}

	const cell = header?.firstElementChild;
	if (!cell)
	{
		return [];
	}

	const { top, bottom } = cell.getBoundingClientRect();

	return [{ side: 'top', bounds: { left: area.left, top, right: area.right, bottom } }];
}

/** The header over the rows and the pinned columns over the others. */
function getTableCovers(target: HTMLElement, viewport: HTMLElement, area: Bounds, pinnedWidth: number): Cover[]
{
	const covers: Cover[] = [];
	// The cells of the header, not the header itself: they stick to the top of the frame, it scrolls away.
	const header = viewport.querySelector('thead');
	const headerCell = header?.querySelector('th');
	if (header && headerCell && !header.contains(target))
	{
		const { top, bottom } = headerCell.getBoundingClientRect();
		covers.push({ side: 'top', bounds: { left: area.left, top, right: area.right, bottom } });
	}

	if (pinnedWidth > 0 && !target.closest(PINNED_CELL))
	{
		const { top, bottom } = viewport.getBoundingClientRect();
		covers.push({ side: 'left', bounds: { left: area.left, top, right: area.left + pinnedWidth, bottom } });
	}

	return covers;
}

/**
 * The browser scrolls to a control the keyboard comes to only when it is out of sight: one seen in part at
 * an edge of the frame, or one under the pinned header and columns, stays where it is, its focus ring cut.
 * Scrolls the frame of the grid, and the page when the grid goes with it, so that the control is seen whole
 * with its ring.
 */
export function revealFocus(target: HTMLElement, options: RevealOptions): void
{
	const { viewport, pinnedWidth } = options;
	const rect = target.getBoundingClientRect();
	if (rect.width === 0 && rect.height === 0)
	{
		return;
	}

	// A row rings itself inside its cells and spans the table: it goes up or down only, with no room for the ring.
	const isRow = target instanceof HTMLTableRowElement;
	const room = isRow ? 0 : FOCUS_ROOM;
	const box = {
		left: rect.left - room,
		top: rect.top - room,
		right: rect.right + room,
		bottom: rect.bottom + room,
	};
	const { area, scroller } = getSeenArea(viewport);
	const free = getFreeArea(area, box, [
		...options.covers,
		...getTableCovers(target, viewport, area, pinnedWidth),
		...getGroupCovers(target, area),
	]);
	// Whole pixels away from the control: Safari scrolls by whole pixels and drops the fraction.
	const away = (shift: number): number => (shift > 0 ? Math.ceil(shift) : Math.floor(shift));
	const shiftX = isRow ? 0 : away(getRevealShift(box.left, box.right, free.left, free.right));
	const shiftY = away(getRevealShift(box.top, box.bottom, free.top, free.bottom));
	if (shiftX !== 0)
	{
		viewport.scrollLeft += shiftX;
	}

	if (shiftY !== 0 && scroller)
	{
		scroller.scrollTop += shiftY;
	}
	else if (shiftY !== 0)
	{
		window.scrollBy(0, shiftY);
	}
}
