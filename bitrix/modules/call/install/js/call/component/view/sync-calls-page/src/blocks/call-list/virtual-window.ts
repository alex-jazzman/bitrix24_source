// The window of the list: only the rows in sight and a few around them are put into the document, and
// the offsets stand in for the rest, so the area keeps the height of the whole list and the scroll stays
// where it was. The approach is the one of the audience popup of the messenger
// (createAudienceVirtualWindow() in im.v2.component.elements.message-audience-popup); the extension
// itself is not pulled into the view layer.
//
// The height of a row is --call-sync-calls-row-height in css/call-row.css; the two are changed together.
export const ROW_HEIGHT = 75;

// Rows drawn above and below the ones in sight: a quick scroll shows them before the window catches up.
export const OVERSCAN_ROWS = 5;

export type VirtualWindow = {
	// position of the first row of the window in the whole list, counted from zero
	start: number;
	// position after the last row of the window
	end: number;
	offsetTop: number;
	offsetBottom: number;
};

// The function takes the numbers and not the node: the caller measures, this decides.
//
// An area scrolled to an arbitrary point shows a sliver of a row at either end, hence one row more than
// its height holds. The window never opens past the last row: a scroll measured before the list got
// shorter still lands on rows there are.
export function createVirtualWindow(total: number, scrollTop: number, viewportHeight: number): VirtualWindow
{
	const size = Math.ceil(viewportHeight / ROW_HEIGHT) + 1 + (2 * OVERSCAN_ROWS);
	const lastStart = Math.max(0, total - size);
	const firstInSight = Math.floor(Math.max(0, scrollTop) / ROW_HEIGHT);
	const start = Math.min(lastStart, Math.max(0, firstInSight - OVERSCAN_ROWS));
	const end = Math.min(total, start + size);

	return {
		start,
		end,
		offsetTop: start * ROW_HEIGHT,
		offsetBottom: (total - end) * ROW_HEIGHT,
	};
}
