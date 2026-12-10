import { Dom } from 'main.core';

// The copy of a cut title (.tree-row__peek) comes up over the row under the pointer
// and on the open article. It helps only when it shows the whole title or at least this much more of it
// than the row does; otherwise the row keeps its own title with the ellipsis of the browser.
export const COPY_MORE_PX = 40;

const CUT = 'data-kb-name-cut';
const NO_COPY = 'data-kb-name-no-copy';
const COPY = '.tree-row__peek-title';
const COPY_HOLDER = '.tree-row__peek-rest';

export type TitleCut = {
	row: HTMLElement,
	isCut: boolean,
	// Null while the copy is not on screen, so it cannot be judged yet.
	helps: ?boolean,
	canShowCopy: boolean,
	room: string,
};

// Any overflow brings up the ellipsis of the copy, so a whole title fits with no pixel to spare.
export function copyHelps(copy: { clientWidth: number, scrollWidth: number }, nameWidth: number): boolean
{
	const isWhole = copy.scrollWidth <= copy.clientWidth;

	return isWhole ? copy.clientWidth > nameWidth : copy.clientWidth - nameWidth >= COPY_MORE_PX;
}

// Reads only. `room` is the width of the tree area: a row the copy does not help keeps its own title until
// that width changes. A row without a copy (a base, a row of favorites, a row being renamed) is never cut.
export function measureTitleCut(row: HTMLElement, name: HTMLElement, room: number): TitleCut
{
	const hasCopy = row.querySelector(COPY_HOLDER) !== null;
	const isCut = hasCopy && name.scrollWidth - name.clientWidth > 1;
	const copy = isCut ? row.querySelector(COPY) : null;
	const isCopyUp = copy instanceof HTMLElement && copy.clientWidth > 0;

	return {
		row,
		isCut,
		helps: isCopyUp ? copyHelps(copy, name.clientWidth) : null,
		canShowCopy: isCut && (Dom.hasClass(row, 'is-active') || row.matches(':hover')),
		room: String(room),
	};
}

// Writes only where a mark actually moves. True when the copy has just come up and waits to be judged by
// the next measure of the row.
export function writeTitleCut({ row, isCut, helps, canShowCopy, room }: TitleCut): boolean
{
	const wasCut = row.getAttribute(CUT) === '1';
	if (!isCut || row.getAttribute(NO_COPY) !== room)
	{
		row.removeAttribute(NO_COPY);
	}

	let isMarked = isCut && !row.hasAttribute(NO_COPY);
	if (isMarked && helps === false)
	{
		isMarked = false;
		row.setAttribute(NO_COPY, room);
	}

	if (isMarked && !wasCut)
	{
		row.setAttribute(CUT, '1');
	}
	else if (!isMarked && row.hasAttribute(CUT))
	{
		row.removeAttribute(CUT);
	}

	return isMarked && !wasCut && canShowCopy;
}
