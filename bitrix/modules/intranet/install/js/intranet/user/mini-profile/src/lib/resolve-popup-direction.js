export type PopupVerticalPosition = 'top' | 'bottom';

type AnchorBounds = {
	top: number,
	bottom: number,
};

export type ReservedHeight = {
	top: number,
	bottom: number,
};

/**
 * Picks the vertical side the mini-profile popup should open to: the one that has room for it.
 *
 * @param anchorBounds top and bottom edges of the anchor, viewport-relative, px
 * @param viewportHeight viewport height, px (window.innerHeight)
 * @param scrollTop how far the page is scrolled down, px (window.pageYOffset)
 * @param reservedHeight room the popup takes on each side, px - the sides differ, see the caller
 *
 * The side under the anchor is always granted: the extension binds the popup with `forceTop`, and
 * both corrections inside main.popup that move a popup from one side to the other are gated on that
 * flag being off. The side above it is not - main.popup measures that one against the top of the
 * DOCUMENT, and a card that does not fit there is put under the anchor whatever this rule asks for.
 * Hence the scroll position: the anchor is measured in the viewport, the core decides in the
 * document, and asking for a side the core will not give means the card lands where nothing was
 * counted for it.
 *
 * @returns 'top' — main.popup can hold the card above the anchor and the viewport cuts less off it
 *          there, 'bottom' — the card fits under the anchor, or the side above it is out of reach,
 *          or the viewport cuts less off the card below
 */
export function resolveViewportDirection(
	anchorBounds: AnchorBounds,
	viewportHeight: number,
	scrollTop: number,
	reservedHeight: ReservedHeight,
): PopupVerticalPosition
{
	const clippedBelow = reservedHeight.bottom - (viewportHeight - anchorBounds.bottom);
	if (clippedBelow <= 0)
	{
		return 'bottom';
	}

	if (!canOpenAbove(anchorBounds.top + scrollTop, reservedHeight))
	{
		return 'bottom';
	}

	// The card is clipped below, and the reserve is an upper bound - the card opens as a shorter
	// loader and grows to it - so what is left is choosing the smaller loss. A side that loses
	// nothing wins by the same comparison.
	return getClippedAbove(anchorBounds.top, scrollTop, reservedHeight) < clippedBelow ? 'top' : 'bottom';
}

/**
 * main.popup gives the side above the anchor up when the card does not fit between the anchor and
 * the top of the document: calculatePopupTopFromAbove() checks that before anything else and puts
 * the card under the anchor instead, and `forceTop` leaves that check on. The height it measures
 * there is the card with its angle - the same room the side below the anchor asks for. Taken with
 * the angle, the threshold holds for both angle states, so it does not move with the angle the
 * previous show has left on the card.
 */
function canOpenAbove(anchorDocumentTop: number, reservedHeight: ReservedHeight): boolean
{
	return anchorDocumentTop >= reservedHeight.bottom;
}

/**
 * How much of the card the top of the viewport cuts off when it opens above the anchor. The core
 * lifts the card by the whole reserve and then clamps a card lifted above the top of the document
 * down to it: on an unscrolled page that clamp costs the card nothing - it starts right at the top
 * of the viewport - and on a scrolled one the card loses at most the scroll itself.
 */
function getClippedAbove(roomAbove: number, scrollTop: number, reservedHeight: ReservedHeight): number
{
	return Math.max(0, Math.min(reservedHeight.top - roomAbove, scrollTop));
}
