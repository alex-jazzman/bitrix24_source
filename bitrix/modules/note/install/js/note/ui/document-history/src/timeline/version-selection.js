import { toTimestampSeconds } from './feed-view-model';

/**
 * Rules of picking two versions to compare. The panel holds the picks and draws them, the document
 * page decides what to do with a complete pair — so everything here is about the set itself and
 * knows nothing about the editor.
 */

// A comparison is always between exactly two versions: there is no "compare three".
export const PAIR_SIZE = 2;

const CONTENT_CHANGED = 'content_changed';

/**
 * A comparison is between versions the document was edited into, so only a change of the content can
 * enter it, and the current version: it is a version too, whatever event happens to head the feed, and
 * the switcher above the list is only a shortcut to comparing against it. A rename, a move or an
 * archiving further down still opens the state the document stood on at that moment, but it writes no
 * version of its own and carries no checkbox.
 *
 * A run stands for no single version, and to reach the versions inside it has to be opened. A change
 * whose snapshot the TTL agent has cleaned has nothing to compare.
 */
export function isPickable(row: Object): boolean
{
	return row?.kind === 'milestone'
		&& (row?.type === CONTENT_CHANGED || row?.isNewest === true)
		&& row?.restorable === true
		&& Number(row?.versionId) > 0
	;
}

/**
 * Whether the pair already holds the version this row would bring. Taking it twice would compare a
 * version against itself and show no difference at all, which looks like a broken comparison rather
 * than an empty one.
 */
function holdsVersionOf(selection: Array<Object>, row: Object): boolean
{
	const versionId = Number(row?.versionId);

	return versionId > 0 && selection.some((pick) => pick.versionId === versionId);
}

export function isPicked(selection: Array<Object>, row: Object): boolean
{
	return selection.some((pick) => pick.key === row?.key);
}

/**
 * A pickable row the pair cannot take. Either it is full — the reader frees a slot by unpicking one
 * of the two, which keeps "exactly two" true without silently dropping somebody's choice — or the
 * row would bring a version already in the pair (see holdsVersionOf).
 */
export function isPickBlocked(selection: Array<Object>, row: Object): boolean
{
	if (isPicked(selection, row))
	{
		return false;
	}

	return selection.length >= PAIR_SIZE || holdsVersionOf(selection, row);
}

/**
 * The picks after the row was clicked. Picking what is already picked releases it; picking a third
 * one changes nothing — the interface does not offer it in the first place.
 */
export function togglePick(selection: Array<Object>, row: Object): Array<Object>
{
	if (!isPickable(row))
	{
		return selection;
	}

	if (isPicked(selection, row))
	{
		return selection.filter((pick) => pick.key !== row.key);
	}

	// Both refusals are drawn as a disabled checkbox, but the rule lives here: the panel asks this
	// function what the picks become, and it must not be able to build a pair of one version twice.
	if (selection.length >= PAIR_SIZE || holdsVersionOf(selection, row))
	{
		return selection;
	}

	return [...selection, {
		key: row.key,
		versionId: Number(row.versionId),
		createdAt: row.createdAt,
	}];
}

/**
 * The complete pair ordered from the older version to the newer one, whatever order they were
 * clicked in: the base of a comparison is the older side.
 *
 * @return {?{left: number, right: number}} null while the pair is not complete
 */
export function buildComparePair(selection: Array<Object>): ?Object
{
	const ordered = orderPicks(selection);
	if (ordered === null)
	{
		return null;
	}

	return { left: ordered[0].versionId, right: ordered[1].versionId };
}

/**
 * The complete pair as picks, oldest first — for naming the two versions to the reader. Null while
 * the pair is not complete.
 *
 * @return {?Array<Object>}
 */
export function orderPicks(selection: Array<Object>): ?Array<Object>
{
	if (selection.length !== PAIR_SIZE)
	{
		return null;
	}

	return [...selection].sort(comparePicks);
}

// Older first. Timestamps decide; identical ones (or an unparsable date) fall back to the version
// id, which grows with time as well.
function comparePicks(one: Object, other: Object): number
{
	const oneTs = toTimestampSeconds(one.createdAt);
	const otherTs = toTimestampSeconds(other.createdAt);

	if (oneTs !== null && otherTs !== null && oneTs !== otherTs)
	{
		return oneTs - otherTs;
	}

	return one.versionId - other.versionId;
}
