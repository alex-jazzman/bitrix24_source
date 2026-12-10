export type PageSlot = number | null;

function range(from: number, to: number): number[]
{
	return Array.from({ length: to - from + 1 }, (_, index: number): number => from + index);
}

/** The most slots a side of the current page holds: the far end, a gap and the neighbour. */
export const PAGE_SIDE_SLOTS = 3;

export type PageSides = {
	before: PageSlot[],
	after: PageSlot[],
	/** The slots each side keeps room for, the most it may hold with this count of pages. */
	room: number,
};

/**
 * The pages on each side of the current run (one page, or a run of them shown by «Show more»), for a current page
 * that stands still: a side shows the far end, a gap and the neighbour, or the pages themselves when a gap would
 * hide no more than one. Each side keeps the room of the most it may hold, so nothing moves while paging.
 */
export function getPageSides(first: number, last: number, pageCount: number): PageSides
{
	return {
		before: first <= PAGE_SIDE_SLOTS + 1 ? range(1, first - 1) : [1, null, first - 1],
		after: pageCount - last <= PAGE_SIDE_SLOTS ? range(last + 1, pageCount) : [last + 1, null, pageCount],
		room: Math.min(PAGE_SIDE_SLOTS, pageCount - 1),
	};
}
