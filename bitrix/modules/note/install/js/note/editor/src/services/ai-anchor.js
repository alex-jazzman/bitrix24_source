import { Type } from 'main.core';

// What a floating thing keeps between itself and the fragment it belongs to - the card above a
// selection and the AI surface below it, so that neither touches the text.
export const ANCHOR_GAP = 6;

/**
 * The band of the page an AI surface has to stay out of: the fragment the request is about, and the
 * card that made it, which stands right next to that fragment.
 *
 * Built from window-coordinate rectangles - one for a fragment on a single line, the first and the
 * last for one that runs over several - and answered in PAGE coordinates, because that is what the
 * popups of `ai.copilot` read: they are not fixed, so an element anchor is taken by its page
 * position too (popup.ts, getBindElementPos).
 *
 * The band carries no gap of its own. The gap belongs to the edge the surface opens from, and which
 * edge that is - and whether there is one at all - is settled only when the surface is shown, by
 * fitAiBindRect.
 */
export function buildAiAnchorArea(
	first: Object | null,
	last: Object | null = first,
	card: Object | null = null,
): Object | null
{
	if (!first || !last)
	{
		return null;
	}

	const top = card ? Math.min(first.top, card.top) : first.top;
	const bottom = card ? Math.max(last.bottom, card.bottom) : last.bottom;

	return {
		left: first.left + window.scrollX,
		top: top + window.scrollY,
		bottom: bottom + window.scrollY,
	};
}

/**
 * The band around a position in the document, for a request that points at no fragment on screen -
 * the place its result will land.
 *
 * `coordsAtPos` throws for a position the document cannot resolve - a view already torn down, a
 * claim that outlived the document it was made in - and none of that is worth refusing to open: the
 * caller falls back to the element that was pressed.
 */
export function resolveAiAnchorArea(editor: Object | null, pos: number | null): Object | null
{
	if (!Type.isNumber(pos) || !editor?.view)
	{
		return null;
	}

	try
	{
		return buildAiAnchorArea(editor.view.coordsAtPos(pos));
	}
	catch
	{
		return null;
	}
}

/**
 * The place a surface is bound to: the part of the band that is on screen, with the gap the surface
 * keeps off it on both edges.
 *
 * Asked at the moment the surface is shown and never at the press. The AI extension is loaded
 * between the two and the page is scrolled while it loads, and `main.popup` fits a popup into the
 * window horizontally only: vertically it opens below `bottom`, or flips above `top` when it does
 * not fit below and the page has room above (popup.ts, calculatePopupTopFromBelow). A band that has
 * left the screen would take the dialog off it, and the focus that goes into the dialog with it.
 *
 * Nothing is answered while the lower edge of the band is off screen - the end of a fragment longer
 * than the window, or one scrolled away entirely. That edge is the one the surface opens from, and
 * an edge below the fold is not a place anything can open from. Then the button that was pressed is
 * what the caller is left with, and that one is on screen by construction: the card follows the
 * fragment through the window and the toolbar is sticky.
 */
export function fitAiBindRect(area: Object | null): Object | null
{
	if (!area)
	{
		return null;
	}

	const viewTop = window.scrollY;
	const viewBottom = viewTop + window.innerHeight;

	if (area.bottom > viewBottom || area.bottom <= viewTop)
	{
		return null;
	}

	return {
		left: area.left,
		// The visible part of the band, so that the flip is measured from the edge of the window and
		// not from a top the fragment has above it.
		top: Math.max(area.top, viewTop) - ANCHOR_GAP,
		bottom: area.bottom + ANCHOR_GAP,
	};
}
