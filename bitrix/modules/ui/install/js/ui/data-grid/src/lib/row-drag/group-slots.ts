import { type BodyEntry, type GridGroupMove } from '../../model/grid/types';
import { type LinePlace } from './drop-line';
import { type RowTarget } from './pointer-drag';

/** A place a group dragged by its header may go to among the groups loaded, with the line drawn for it. */
export type GroupDropSlot = {
	move: GridGroupMove,
	/** The place the group stands at now: a drop there moves nothing. */
	isOrigin: boolean,
	line: LinePlace,
	position: number,
	count: number,
};

/** A group of the body: its key, the index of its header and the index of its last entry. */
type GroupSpan = { key: string, start: number, end: number };

/** The groups found for each body: the pointer asks for them on every move. */
const spansOf: WeakMap<BodyEntry[], GroupSpan[]> = new WeakMap();

function getGroupSpans(entries: BodyEntry[]): GroupSpan[]
{
	const known = spansOf.get(entries);
	if (known)
	{
		return known;
	}

	const spans: GroupSpan[] = [];
	entries.forEach((entry: BodyEntry, entryIndex: number): void => {
		if (entry.kind === 'group')
		{
			spans.push({ key: entry.group.key, start: entryIndex, end: entryIndex });
		}
		else if (entry.kind !== 'more-groups' && spans.length > 0)
		{
			spans[spans.length - 1].end = entryIndex;
		}
	});
	spansOf.set(entries, spans);

	return spans;
}

/**
 * The places of a group among the other groups loaded, in their order: before each of them and after the last. The
 * line of a place before a group stands over its header, the one after the last group under its last entry.
 */
export function getGroupDropSlots(entries: BodyEntry[], key: string, columnId: string): GroupDropSlot[]
{
	const spans = getGroupSpans(entries);
	const originIndex = spans.findIndex((span: GroupSpan): boolean => span.key === key);
	if (originIndex === -1)
	{
		return [];
	}

	const others = spans.filter((span: GroupSpan): boolean => span.key !== key);
	const count = others.length + 1;
	const slots = others.map((span: GroupSpan, index: number): GroupDropSlot => ({
		move: { columnId, key, targetKey: index === 0 ? null : span.key, position: 'before' },
		isOrigin: index === originIndex,
		line: { entryIndex: span.start, zone: 'before' },
		position: index + 1,
		count,
	}));
	const last = others.at(-1);
	if (last)
	{
		slots.push({
			move: { columnId, key, targetKey: last.key, position: 'after' },
			isOrigin: originIndex === others.length,
			line: { entryIndex: last.end, zone: 'after' },
			position: count,
			count,
		});
	}

	return slots;
}

/**
 * The place of the part of the body the pointer stands at: the upper half of the header of a group is before it, the
 * rest of the group after it; the group dragged is its own place, the rows to load more groups after the last one.
 */
export function findGroupSlot(slots: GroupDropSlot[], entries: BodyEntry[], target: RowTarget): GroupDropSlot | null
{
	if (slots.length === 0)
	{
		return null;
	}

	const key = slots[0].move.key;
	const spans = getGroupSpans(entries);
	const { entryIndex } = target;
	const span = spans.find((item: GroupSpan): boolean => entryIndex >= item.start && entryIndex <= item.end);
	if (!span)
	{
		return entryIndex < (spans[0]?.start ?? 0) ? slots[0] : (slots.at(-1) ?? null);
	}

	if (span.key === key)
	{
		return slots.find((slot: GroupDropSlot): boolean => slot.isOrigin) ?? null;
	}

	const others = spans.filter((item: GroupSpan): boolean => item.key !== key);
	const index = others.findIndex((item: GroupSpan): boolean => item.key === span.key);
	const isBefore = entryIndex === span.start && target.zone === 'before';

	return slots[isBefore ? index : index + 1] ?? null;
}
