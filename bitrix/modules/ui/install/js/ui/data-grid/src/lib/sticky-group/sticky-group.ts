/** A header moved by less than this is in its place: the cells and the row may part by a fraction of a pixel. */
const IN_PLACE_THRESHOLD = 1;

/** The header of a group as the table lays it out: the place of its row, which the sticking cells leave behind. */
export type GroupHeaderBox = {
	/** The index of the entry of the body. */
	index: number,
	/** The top of its row on the screen, px. */
	top: number,
	height: number,
	expanded: boolean,
};

/**
 * The header of a group seen stuck under the header of the table, its rows going up under it: the last header whose
 * place has gone above the line of the header of the table. The headers before it stuck too, one under the other,
 * and it is drawn over them; a header that has come under the line is in its place, as are the ones after it. Null
 * for none, or for a stuck group that is collapsed: it has no rows to go under it.
 */
export function findStuckGroup(headers: GroupHeaderBox[], line: number): GroupHeaderBox | null
{
	let stuck: GroupHeaderBox | null = null;
	for (const header of headers)
	{
		if (header.top >= line)
		{
			break;
		}

		if (line - header.top > IN_PLACE_THRESHOLD)
		{
			stuck = header;
		}
	}

	return stuck?.expanded ? stuck : null;
}

/**
 * How far the next header pushes the stuck one up, px: as much as it would cover of it, so a header leaves with the
 * end of its group and none lies over another. Null while no header is pushed.
 */
export function getStuckPush(headers: GroupHeaderBox[], line: number): { index: number, push: number } | null
{
	let stuck: GroupHeaderBox | null = null;
	for (const header of headers)
	{
		if (header.top >= line)
		{
			const push = stuck ? line + stuck.height - header.top : 0;

			return stuck && push > 0 ? { index: stuck.index, push } : null;
		}

		if (line - header.top > IN_PLACE_THRESHOLD)
		{
			stuck = header;
		}
	}

	return null;
}

/**
 * The header of the group of the first row seen under a line: the last header that has gone above it, or else the
 * first one under it. Null for no header.
 */
export function findSeenGroup(headers: GroupHeaderBox[], line: number): GroupHeaderBox | null
{
	let seen: GroupHeaderBox | null = null;
	for (const header of headers)
	{
		if (header.top >= line)
		{
			return seen ?? header;
		}

		seen = header;
	}

	return seen;
}

/**
 * The headers of the groups of the body rendered, in their order, by the rows: the rows stay in their place while
 * their cells stick. Reads only.
 */
export function readGroupHeaders(body: HTMLTableSectionElement): GroupHeaderBox[]
{
	return [...body.querySelectorAll<HTMLTableRowElement>(':scope > tr.ui-data-grid-group-row')]
		.map((row: HTMLTableRowElement): GroupHeaderBox => ({
			index: Number(row.getAttribute('aria-rowindex')) - 2,
			top: row.getBoundingClientRect().top,
			height: row.offsetHeight,
			expanded: row.getAttribute('aria-expanded') === 'true',
		}));
}
