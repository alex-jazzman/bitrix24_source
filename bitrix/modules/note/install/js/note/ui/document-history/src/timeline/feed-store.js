import { Type } from 'main.core';

/**
 * One store of the document's history events, shared by every narrowing of the feed.
 *
 * Pages come from the server already narrowed by type, so the store remembers, per event type, how
 * deep that type is loaded without gaps: a type is "covered" down to a cursor when every event of it
 * newer than the cursor is in the store. A narrowing is shown down to the shallowest coverage among
 * its types — below that one of them may still have a gap. The next page of a narrowing starts
 * from that same point. Hence what one narrowing loaded is reused by every other one: lifting a
 * filter after scrolling under it draws what is already here and only asks for what is missing.
 *
 * Order is the server's: newest first, by creation time, then by id.
 *
 * A coverage is null (nothing of the type loaded yet), a cursor { createdAt, id } (loaded down to and
 * including that event) or FEED_END (all of the type is here).
 */
export const FEED_END = 'end';

type Cursor = { createdAt: string, id: number };
type Coverage = null | Cursor | 'end';

function position(item: ?Object): ?[number, number]
{
	const id = Number(item?.id);
	const time = Type.isStringFilled(item?.createdAt) ? Date.parse(item.createdAt) : Number.NaN;
	if (!Number.isInteger(id) || id <= 0 || Number.isNaN(time))
	{
		return null;
	}

	return [time, id];
}

// Negative when `a` comes first in the feed, that is, when it is newer.
function compare(a: [number, number], b: [number, number]): number
{
	if (a[0] !== b[0])
	{
		return b[0] - a[0];
	}

	return b[1] - a[1];
}

// Deeper is further down the feed. Nothing loaded is the shallowest of all, everything loaded the
// deepest.
function isShallower(a: Coverage, b: Coverage): boolean
{
	if (a === b || b === null || a === FEED_END)
	{
		return false;
	}

	if (a === null || b === FEED_END)
	{
		return true;
	}

	return compare(position(a), position(b)) < 0;
}

function deeper(a: Coverage, b: Coverage): Coverage
{
	return isShallower(a, b) ? b : a;
}

function shallowest(coverages: Array<Coverage>): Coverage
{
	return coverages.reduce((found, coverage) => (isShallower(coverage, found) ? coverage : found), FEED_END);
}

/**
 * Events merged into the store: deduplicated by id, in feed order. An event without an id or a time
 * cannot be placed and is dropped.
 */
export function mergeEvents(stored: Array<Object>, incoming: Array<Object>): Array<Object>
{
	if (isFreshHead(stored, incoming))
	{
		return [incoming[0], ...stored];
	}

	const byId = new Map();
	[...stored, ...incoming].forEach((event) => {
		const at = position(event);
		if (at !== null && !byId.has(at[1]))
		{
			byId.set(at[1], { event, at });
		}
	});

	return [...byId.values()]
		.sort((a, b) => compare(a.at, b.at))
		.map(({ event }) => event)
	;
}

// A live event is as a rule the freshest one of the document: it goes on top, and the order of the
// store stands as it is.
function isFreshHead(stored: Array<Object>, incoming: Array<Object>): boolean
{
	const head = position(stored[0]);
	const at = incoming.length === 1 ? position(incoming[0]) : null;
	if (head === null || at === null || compare(at, head) >= 0)
	{
		return false;
	}

	return !stored.some((event) => Number(event?.id) === at[1]);
}

/**
 * What to ask the server for to extend the narrowing by one page, or null when it is loaded in full.
 *
 * Every type of the narrowing that is not loaded in full goes into the request, from the shallowest
 * coverage on. Types already loaded deeper come back again and are deduplicated, but the page is then
 * entirely below the point the narrowing is shown down to, so one page always shows one page more.
 */
export function planNextPage(coverage: Object, types: Array<string>): ?{ types: Array<string>, afterCursor: ?Cursor }
{
	const open = types.filter((type) => coverage[type] !== FEED_END);
	if (open.length === 0)
	{
		return null;
	}

	const from = shallowest(open.map((type) => coverage[type] ?? null));

	return { types: open, afterCursor: from === null ? null : { ...from } };
}

/**
 * Coverage after a page of `types` arrived: down to the page's cursor, or in full when there is no
 * next page. A type already loaded deeper keeps its depth. A cursor that names no event cannot be
 * continued from, and paging stops there.
 */
export function applyPage(coverage: Object, types: Array<string>, nextCursor: ?Cursor): Object
{
	const next = { ...coverage };
	const reached = position(nextCursor) === null ? FEED_END : { ...nextCursor };
	types.forEach((type) => {
		next[type] = deeper(next[type] ?? null, reached);
	});

	return next;
}

/**
 * The events of the narrowing that can be shown without a gap: of the given types, down to the
 * shallowest coverage among them.
 */
export function coveredEvents(stored: Array<Object>, coverage: Object, types: Array<string>): Array<Object>
{
	const wanted = new Set(types);
	const until = shallowest(types.map((type) => coverage[type] ?? null));
	if (until === null)
	{
		return [];
	}

	const limit = until === FEED_END ? null : position(until);

	return stored.filter((event) => {
		if (!wanted.has(String(event?.type || '')))
		{
			return false;
		}

		return limit === null || compare(position(event), limit) <= 0;
	});
}

export function hasMorePages(coverage: Object, types: Array<string>): boolean
{
	return types.some((type) => coverage[type] !== FEED_END);
}
