// The window of the list: only the rows in sight and a few around them are put into the document, and
// the offsets stand in for the rest, so the area keeps the height of the whole list and the scroll stays
// where it was. The approach is the one of the audience popup of the messenger
// (createAudienceVirtualWindow() in im.v2.component.elements.message-audience-popup), with rows of two
// heights instead of one; the extension itself is not pulled into the view layer.
//
// The heights of a row are --call-sync-calls-row-height and --call-sync-calls-row-height-tall in
// css/call-row.css; each number here is changed together with its property there.
export const ROW_HEIGHT = 75;

// the height of a row that draws the stack of participants (hasParticipantsStack() of call-row.ts)
export const ROW_HEIGHT_TALL = 105;

// Rows drawn above and below the ones in sight: a quick scroll shows them before the window catches up.
export const OVERSCAN_ROWS = 5;

// The top of every row in the whole list and, after the last one, the height of the whole list.
export type RowOffsets = readonly number[];

export type VirtualWindow = {
	// position of the first row of the window in the whole list, counted from zero
	start: number;
	// position after the last row of the window
	end: number;
	offsetTop: number;
	offsetBottom: number;
};

// Summed up once for the rows and not on every scroll: the window looks the rows up in it by halves.
export function createRowOffsets(heights: readonly number[]): RowOffsets
{
	const offsets = [0];

	for (const height of heights)
	{
		offsets.push(offsets[offsets.length - 1] + height);
	}

	return offsets;
}

// The function takes the numbers and not the node: the caller measures, this decides.
//
// An area scrolled to an arbitrary point shows a sliver of a row at either end, hence the row at its top and
// the rows filling its whole height under that row. The window never opens past the last row: a scroll
// measured before the list got shorter still lands on rows there are. A window cut by an end of the list
// takes the rows it lacks from the other side, so the overscan of both sides stands at the end it reached.
//
// The window is counted off the row at the top of the area and not off the pixel: a scroll within a row
// changes nothing.
export function createVirtualWindow(offsets: RowOffsets, scrollTop: number, viewportHeight: number): VirtualWindow
{
	const total = offsets.length - 1;

	if (total <= 0)
	{
		return { start: 0, end: 0, offsetTop: 0, offsetBottom: 0 };
	}

	const topRow = rowAt(offsets, scrollTop);
	const inSightEnd = rowsFilling(offsets, offsets[topRow + 1] + viewportHeight);
	const lastStart = rowAt(offsets, offsets[total - 1] - viewportHeight) - (2 * OVERSCAN_ROWS);
	const firstEnd = rowsFilling(offsets, offsets[1] + viewportHeight) + (2 * OVERSCAN_ROWS);
	const start = Math.max(0, Math.min(lastStart, topRow - OVERSCAN_ROWS));
	const end = Math.min(total, Math.max(firstEnd, inSightEnd + OVERSCAN_ROWS));

	return {
		start,
		end,
		offsetTop: offsets[start],
		offsetBottom: offsets[total] - offsets[end],
	};
}

// The row that holds the point: the last one whose top is not below it. A point above the list falls on
// the first row, one past its end on the last.
function rowAt(offsets: RowOffsets, point: number): number
{
	let low = 0;
	let high = offsets.length - 2;

	while (low < high)
	{
		const middle = Math.ceil((low + high) / 2);

		if (offsets[middle] <= point)
		{
			low = middle;
		}
		else
		{
			high = middle - 1;
		}
	}

	return low;
}

// How many rows from the top of the list it takes to reach the point; the whole list when it falls short.
function rowsFilling(offsets: RowOffsets, point: number): number
{
	let low = 0;
	let high = offsets.length - 1;

	while (low < high)
	{
		const middle = Math.floor((low + high) / 2);

		if (offsets[middle] >= point)
		{
			high = middle;
		}
		else
		{
			low = middle + 1;
		}
	}

	return low;
}
