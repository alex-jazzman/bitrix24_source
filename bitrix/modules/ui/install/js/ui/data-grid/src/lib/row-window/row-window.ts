export type RowWindow = {
	start: number,
	end: number,
	before: number,
	after: number,
};

/** Where the rows are being scrolled: up (-1), down (1), or nowhere, at rest (0). */
export type ScrollDirection = -1 | 0 | 1;

const OVERSCAN_ROWS = 10;

/**
 * The rows kept on the side the scroll leaves behind while it runs: the margin is needed ahead,
 * where the rows come from, and every row rendered costs each frame its style, layout and paint.
 */
const TRAILING_ROWS = 2;

/**
 * The rows the window keeps ahead of the visible ones before it moves while they are scrolled. A moved window
 * takes the whole margin again: the rows come in a batch every few rows, not one in every frame, as each change
 * of the DOM restyles the page by much more than the rows it brings.
 */
const RESERVE_ROWS = 4;

/**
 * The tops of the rows from the top of the first one, and the bottom of the last one after them: a list
 * of rows has one number more than rows. A row of a wrapped column is as tall as its text, so each row
 * counts by its own height, measured when it was on screen, or by the mean height until it has been.
 */
export function getRowTops(rowCount: number, getHeight: (index: number) => number): number[]
{
	const tops = Array.from<number>({ length: rowCount + 1 });
	tops[0] = 0;
	for (let index = 0; index < rowCount; index++)
	{
		tops[index + 1] = tops[index] + getHeight(index);
	}

	return tops;
}

/** The row under a point of the list, the last one past its end. */
export function getRowAt(tops: number[], offset: number): number
{
	let low = 0;
	let high = tops.length - 1;
	while (low < high)
	{
		const middle = Math.ceil((low + high) / 2);
		if (tops[middle] <= offset)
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

/** The rows seen, [first, end): past the end of the list they go on in the mean height. */
function getVisibleRows(offset: number, visibleHeight: number, tops: number[]): { first: number, end: number }
{
	const rowCount = tops.length - 1;
	const total = tops[rowCount] ?? 0;
	const top = Math.max(0, offset);
	const bottom = top + visibleHeight;
	const first = top < total ? getRowAt(tops, top) : rowCount + Math.floor((top - total) * rowCount / total);
	const rowAtBottom = getRowAt(tops, bottom);

	return { first, end: tops[rowAtBottom] < bottom ? rowAtBottom + 1 : rowAtBottom };
}

/**
 * The rows worth keeping in the DOM: the visible ones plus a margin on both sides, and the height
 * of the rows left out above and below, which spacers take instead of them so the scroll keeps its
 * length and its position. While the rows are scrolled, the margin behind them is narrower.
 *
 * `offset` is how far the top of the visible area has gone past the first row, `tops` those of the rows
 * ({@see getRowTops}).
 */
export function getRowWindow(
	offset: number,
	visibleHeight: number,
	tops: number[],
	direction: ScrollDirection = 0,
	overscan: number = OVERSCAN_ROWS,
): RowWindow
{
	const rowCount = tops.length - 1;
	const total = tops[rowCount] ?? 0;
	if (rowCount <= 0 || total <= 0)
	{
		return { start: 0, end: Math.max(0, rowCount), before: 0, after: 0 };
	}

	const { first: firstVisible, end: lastVisible } = getVisibleRows(offset, visibleHeight, tops);
	const above = direction === 1 ? Math.min(overscan, TRAILING_ROWS) : overscan;
	const below = direction === -1 ? Math.min(overscan, TRAILING_ROWS) : overscan;
	const start = Math.min(rowCount, Math.max(0, firstVisible - above));
	const end = Math.min(rowCount, Math.max(start, lastVisible + below));

	return {
		start,
		end,
		before: tops[start],
		after: total - tops[end],
	};
}

/**
 * The height the window counts a row by: the mean of the rows on screen. Rows differ by a pixel
 * with the items they carry, and the height of any single one, counted over thousands of rows of a
 * feed, would put the spacers far from where the rows are and make them jump as it changes.
 */
export function getMeanRowHeight(heights: number[]): number
{
	if (heights.length === 0)
	{
		return 0;
	}

	return heights.reduce((sum: number, height: number): number => sum + height, 0) / heights.length;
}

/**
 * The window while the rows are scrolled: the one rendered stays as long as it has the rows seen and a reserve
 * of them ahead ({@see RESERVE_ROWS}), with its spacers counted anew by the heights; else, and at rest, the
 * window goes where the rows are ({@see getRowWindow}).
 */
export function holdRowWindow(
	previous: RowWindow | null,
	offset: number,
	visibleHeight: number,
	tops: number[],
	direction: ScrollDirection,
	overscan: number = OVERSCAN_ROWS,
): RowWindow
{
	const rowCount = tops.length - 1;
	const total = tops[rowCount] ?? 0;
	if (previous === null || direction === 0 || previous.end > rowCount || rowCount <= 0 || total <= 0)
	{
		return getRowWindow(offset, visibleHeight, tops, direction, overscan);
	}

	const { first, end } = getVisibleRows(offset, visibleHeight, tops);
	const reserve = Math.min(RESERVE_ROWS, overscan);
	const isAheadKept = direction === 1
		? previous.end >= Math.min(rowCount, end + reserve)
		: previous.start <= Math.max(0, first - reserve);
	if (first < previous.start || Math.min(end, rowCount) > previous.end || !isAheadKept)
	{
		return getRowWindow(offset, visibleHeight, tops, direction, overscan);
	}

	return {
		start: previous.start,
		end: previous.end,
		before: tops[previous.start],
		after: total - tops[previous.end],
	};
}

export function isSameWindow(one: RowWindow | null, other: RowWindow | null): boolean
{
	if (one === null || other === null)
	{
		return one === other;
	}

	return one.start === other.start
		&& one.end === other.end
		&& one.before === other.before
		&& one.after === other.after;
}

/** A run of rows to render, [start, end), with the height of the rows left out right before it. */
export type WindowPart = {
	start: number,
	end: number,
	before: number,
};

/**
 * The window with the rows that stay rendered out of it, such as the one holding the focus: a row taken out
 * of the DOM under the user would lose the focus and the editor in it. Each row out of the window is a run of
 * its own, the spacers before the runs and after the last one take the height of the rows left out between.
 */
export function getWindowParts(
	rowWindow: RowWindow,
	tops: number[],
	kept: number[],
): { parts: WindowPart[], after: number }
{
	const rowCount = tops.length - 1;
	const outside = [...new Set(kept)]
		.filter((index: number): boolean => {
			return index >= 0 && index < rowCount && (index < rowWindow.start || index >= rowWindow.end);
		})
		.sort((one: number, other: number): number => one - other);
	if (outside.length === 0)
	{
		return {
			parts: [{ start: rowWindow.start, end: rowWindow.end, before: rowWindow.before }],
			after: rowWindow.after,
		};
	}

	const runs = [
		...outside.map((index: number): { start: number, end: number } => ({ start: index, end: index + 1 })),
		{ start: rowWindow.start, end: rowWindow.end },
	].sort((one: { start: number }, other: { start: number }): number => one.start - other.start);

	let previousEnd = 0;
	const parts = runs.map((run: { start: number, end: number }): WindowPart => {
		const part = { ...run, before: tops[run.start] - tops[previousEnd] };
		previousEnd = run.end;

		return part;
	});

	return { parts, after: tops[rowCount] - tops[previousEnd] };
}

/** The rows of a body as they are laid out: the heights of the rows, where they are and how far they moved. */
export type RowLayout<Id> = {
	heights: Map<Id, number>,
	positions: Map<Id, number>,
	mean: number,
	/** How far the first row seen has moved since the last read, null for a row not read then. */
	shift: number | null,
};

/**
 * Reads the rows of a body: their heights and their places from its top, by their ids. The first row whose
 * bottom is past `offset` and that the last read had tells how far the rows seen have moved since it.
 *
 * @param getId the id of a row by its element, null for an element that is no row of the list
 */
export function readRowLayout<Id>(
	body: HTMLElement | null | undefined,
	getId: (element: HTMLElement) => Id | null,
	offset: number,
	previous: Map<Id, number>,
): RowLayout<Id>
{
	const heights = new Map<Id, number>();
	const positions = new Map<Id, number>();
	const all: number[] = [];
	let shift: number | null = null;
	const bodyTop = body?.getBoundingClientRect().top ?? 0;
	// Every entry of the body counts by its height, the headers of the groups too; the rows alone make the mean.
	for (const element of body?.querySelectorAll<HTMLElement>('tr[aria-rowindex]') ?? [])
	{
		const rect = element.getBoundingClientRect();
		if (element.matches('.ui-data-grid-body-row'))
		{
			all.push(rect.height);
		}

		const id = getId(element);
		if (id === null)
		{
			continue;
		}

		const top = rect.top - bodyTop;
		heights.set(id, rect.height);
		positions.set(id, top);
		if (shift === null && top + rect.height > offset && previous.has(id))
		{
			shift = top - (previous.get(id) as number);
		}
	}

	return { heights, positions, mean: getMeanRowHeight(all), shift };
}
