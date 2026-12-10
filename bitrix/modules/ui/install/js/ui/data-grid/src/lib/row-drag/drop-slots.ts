import { getGroupNodeKey, getRowNodeKey } from '../body-entries/body-entries';
import {
	type BodyEntry,
	type GridGroup,
	type GridGrouping,
	type GridRowMove,
	type RowDragRules,
	type RowDropZone,
	type RowEntry,
	type RowId,
} from '../../model/grid/types';

export type { RowDragRules };

/**
 * Where the line of a place is drawn: above or under an entry, or the frame of the entry the rows go into. `level`
 * is the depth of the list a line stands for, or that of the entry framed.
 */
export type DropLine = {
	entryIndex: number,
	zone: RowDropZone,
	level: number,
};

/**
 * A place dragged rows may go to: the entry of the body it is bound to and the move it makes. `nodeKey` is the list
 * the rows go to: null for the list itself or the top of the tree, `g:<key>` or `r:<id>`; `index` is their place
 * among the rows of that list but themselves; `position` of `count` is the same place as the user is told it.
 */
export type DropSlot = {
	entryIndex: number,
	zone: RowDropZone,
	/** Where the line of the place is drawn: after a row open on its subtree, under the last entry of it. */
	line: DropLine,
	move: GridRowMove,
	/** The place the row stands at now: a drop there moves nothing. A block of rows has none. */
	isOrigin: boolean,
	nodeKey: string | null,
	index: number,
	position: number,
	count: number,
	groupKey: string | null,
	parentId: RowId | null,
};

/** A list of the body a row may go to: the list itself, a group or the children of a row. */
type SlotList = {
	nodeKey: string | null,
	/** The group the list is in. */
	groupKey: string | null,
	/** The group whose rows the list is: they take its value. */
	group: GridGroup | null,
	parentId: RowId | null,
	/** The rows of the list, the dragged one with them if it is of the list. */
	total: number,
};

/** The place after a row open on what is under it, which goes in once the entries under the row are passed. */
type PendingSlot = { end: number, entryIndex: number, list: SlotList | undefined, rowId: RowId, level: number };

/** The parts of the entries the pointer may stand at, each with the slot it means, and the gaps the lines are at. */
type SlotLookup = {
	/**
	 * A slot has a part of its own, and others mean it too: before a row the slot after the row above it, any
	 * part of a header, a notice, a placeholder or a row that loads more.
	 */
	parts: Map<string, DropSlot>,
	/** The slots drawn at each gap between two entries, by the entry above it: after nested subtrees, several. */
	gaps: Map<number, DropSlot[]>,
};

const ZONES: RowDropZone[] = ['before', 'inside', 'after'];

const lookups: WeakMap<DropSlot[], SlotLookup> = new WeakMap();

function getLineKey(entryIndex: number, zone: RowDropZone): string
{
	return `${entryIndex}:${zone}`;
}

/** The gap between two entries a line above or under an entry stands at, by the entry above it. */
function getGap(entryIndex: number, zone: RowDropZone): number
{
	return zone === 'before' ? entryIndex - 1 : entryIndex;
}

/** The lists of the body by their nodes: the groups by their headers, the children of a row by the row. */
function getLists(entries: BodyEntry[]): Map<string | null, SlotList>
{
	const top: SlotList = { nodeKey: null, groupKey: null, group: null, parentId: null, total: 0 };
	const lists = new Map<string | null, SlotList>([[null, top]]);
	let groupKey: string | null = null;
	entries.forEach((entry: BodyEntry): void => {
		if (entry.kind === 'group')
		{
			groupKey = entry.group.key;
			const nodeKey = getGroupNodeKey(groupKey);
			lists.set(nodeKey, { nodeKey, groupKey, group: entry.group, parentId: null, total: entry.group.count });
		}
		else if (entry.kind === 'row')
		{
			const nodeKey = getRowNodeKey(entry.row.id);
			const total = entry.row.childCount ?? 0;
			lists.set(nodeKey, { nodeKey, groupKey, group: null, parentId: entry.row.id, total });
			top.total += entry.node === null ? 1 : 0;
		}
	});

	return lists;
}

/** The index of the entry after a row and all under it: its notice and, in a tree, its subtree. */
function getSubtreeEnd(entries: BodyEntry[], start: number): number
{
	const row = entries[start] as RowEntry;
	let end = start + 1;
	while (end < entries.length)
	{
		const entry = entries[end];
		const isOwnNotice = entry.kind === 'notice' && String(entry.rowId) === String(row.row.id);
		if (!isOwnNotice && (!('level' in entry) || entry.level <= row.level))
		{
			break;
		}

		end++;
	}

	return end;
}

/** The slots of rows dragged over the entries of the body, in their order. */
class SlotBuilder
{
	readonly slots: DropSlot[] = [];
	readonly lookup: SlotLookup = { parts: new Map(), gaps: new Map() };

	#block: RowEntry[];
	#blockLists: SlotList[];
	/** The place of a single row dragged in its list; none for a block. */
	#originList: SlotList | null;
	#originIndex: number;
	#lists: Map<string | null, SlotList>;
	#rules: RowDragRules;
	#grouping: GridGrouping | null;
	#isTree: boolean;
	/** The rows of each list met so far, the dragged one aside. */
	#counts: Map<string | null, number> = new Map();
	/** The slots of each list by their places in it. */
	#places: Map<string, DropSlot> = new Map();
	#entries: BodyEntry[];
	/**
	 * The places after the rows open on what is under them, innermost last: each goes in after the entries under its
	 * row, which is where the body has it.
	 */
	#pending: PendingSlot[] = [];
	#notices: number[] = [];

	constructor(
		entries: BodyEntry[],
		starts: number[],
		rules: RowDragRules,
		grouping: GridGrouping | null,
		isTree: boolean,
	)
	{
		this.#entries = entries;
		this.#block = starts.map((start: number): RowEntry => entries[start] as RowEntry);
		this.#lists = getLists(entries);
		this.#blockLists = this.#block.map((entry: RowEntry): SlotList => this.#lists.get(entry.node) as SlotList);
		this.#originList = starts.length === 1 ? this.#blockLists[0] : null;
		this.#originIndex = entries.slice(0, starts[0]).filter((entry: BodyEntry): boolean => {
			return entry.kind === 'row' && entry.node === this.#block[0].node;
		}).length;
		this.#rules = rules;
		this.#grouping = grouping;
		this.#isTree = isTree;
	}

	visit(entry: BodyEntry, entryIndex: number): void
	{
		this.#flush(entryIndex);
		switch (entry.kind)
		{
			case 'group':
			{
				const nodeKey = getGroupNodeKey(entry.group.key);
				const zone = entry.collapsed ? 'inside' : 'after';
				this.#add(entryIndex, zone, this.#lists.get(nodeKey), null, { entryIndex, zone, level: 0 });
				this.#alias(entryIndex, ZONES, this.#places.get(`${nodeKey}#0`));
				break;
			}

			case 'notice':
				this.#notices.push(entryIndex);
				break;

			// The rows of a node not loaded yet stand for its top.
			case 'pending':
				this.#alias(entryIndex, ZONES, this.#places.get(`${entry.node}#0`));
				break;

			// The rows still to load of a node: the place after its last loaded row.
			case 'more':
				this.#alias(entryIndex, ZONES, this.#places.get(`${entry.node}#${this.#counts.get(entry.node) ?? 0}`));
				break;

			case 'row':
				this.#visitRow(entry, entryIndex);
				break;

			default:
				break;
		}
	}

	#visitRow(entry: RowEntry, entryIndex: number): void
	{
		const list = this.#lists.get(entry.node);
		const count = this.#counts.get(entry.node) ?? 0;
		const { level } = entry;
		if (count === 0 && entry.node === null)
		{
			this.#add(entryIndex, 'before', list, entry.row.id, { entryIndex, zone: 'before', level });
		}

		this.#alias(entryIndex, ['before'], this.#places.get(`${entry.node}#${count}`));
		if (this.#isTree)
		{
			// The top of an open row is the line under it at the depth of its children, of a closed one its frame.
			const next = this.#entries[entryIndex + 1];
			const isOpen = next !== undefined && 'level' in next && next.level > level;
			const line: DropLine = isOpen
				? { entryIndex, zone: 'after', level: level + 1 }
				: { entryIndex, zone: 'inside', level };
			this.#add(entryIndex, 'inside', this.#lists.get(getRowNodeKey(entry.row.id)), null, line);
		}

		this.#counts.set(entry.node, count + 1);
		const end = getSubtreeEnd(this.#entries, entryIndex);
		if (end > entryIndex + 1)
		{
			this.#pending.push({ end, entryIndex, list, rowId: entry.row.id, level });
		}
		else
		{
			this.#add(entryIndex, 'after', list, entry.row.id, { entryIndex, zone: 'after', level });
		}
	}

	/** The places after the rows whose entries end before this one. */
	#flush(entryIndex: number): void
	{
		while (this.#pending.length > 0 && this.#pending[this.#pending.length - 1].end <= entryIndex)
		{
			const { end, entryIndex: rowIndex, list, rowId, level } = this.#pending.pop() as PendingSlot;
			this.#add(rowIndex, 'after', list, rowId, { entryIndex: end - 1, zone: 'after', level });
		}
	}

	/** The places left after the last entry, and the notices of the rows as the gaps after their rows. */
	finish(): void
	{
		this.#flush(Number.POSITIVE_INFINITY);
		this.#notices.forEach((entryIndex: number): void => {
			this.#alias(entryIndex, ZONES, this.lookup.parts.get(getLineKey(entryIndex - 1, 'after')));
		});
	}

	/**
	 * Every row of the block keeps its group or its parent there unless the rules let it change them, each rule on its
	 * own: the top of another group has the same parent, none.
	 */
	#isAllowed(list: SlotList): boolean
	{
		return this.#blockLists.every((own: SlotList): boolean => {
			const isOwnGroup = list.groupKey === own.groupKey;
			const isOwnParent = list.parentId === own.parentId;

			return (this.#rules.changeGroup || isOwnGroup) && (this.#rules.changeParent || isOwnParent);
		});
	}

	#add(entryIndex: number, zone: RowDropZone, list: SlotList | undefined, target: RowId | null, line: DropLine): void
	{
		if (!list || !this.#isAllowed(list))
		{
			return;
		}

		const move: GridRowMove = {
			id: this.#block[0].row.id,
			targetId: target,
			position: target !== null && zone === 'after' ? 'after' : 'before',
		};
		if (this.#block.length > 1)
		{
			move.ids = this.#block.map((entry: RowEntry): RowId => entry.row.id);
		}

		if (list.group && this.#grouping)
		{
			move.group = { columnId: this.#grouping.columnId, key: list.group.key, value: list.group.value };
		}

		if (this.#isTree)
		{
			move.parentId = list.parentId;
		}

		const index = target === null ? 0 : this.#counts.get(list.nodeKey) ?? 0;
		// The rows coming to a list add to its rows.
		const coming = this.#blockLists.filter((own: SlotList): boolean => own !== list).length;
		const slot: DropSlot = {
			entryIndex,
			zone,
			line,
			move,
			isOrigin: list === this.#originList && index === this.#originIndex,
			nodeKey: list.nodeKey,
			index,
			position: index + 1,
			count: list.total + coming,
			groupKey: list.groupKey,
			parentId: list.parentId,
		};
		this.slots.push(slot);
		this.lookup.parts.set(getLineKey(entryIndex, zone), slot);
		this.#places.set(`${list.nodeKey}#${index}`, slot);
		if (line.zone !== 'inside')
		{
			const gap = getGap(line.entryIndex, line.zone);
			this.lookup.gaps.set(gap, [...(this.lookup.gaps.get(gap) ?? []), slot]);
		}
	}

	#alias(entryIndex: number, zones: RowDropZone[], slot: DropSlot | undefined): void
	{
		zones.forEach((zone: RowDropZone): void => {
			const key = getLineKey(entryIndex, zone);
			if (slot && !this.lookup.parts.has(key))
			{
				this.lookup.parts.set(key, slot);
			}
		});
	}
}

/**
 * The places a row, or a block of rows, may be dragged to, in the order of the body, one for each gap between the
 * rows of a list: the gap before a row is the one after the row above it in the same list. The top of a list is the
 * line before its first row, under the header of a group (into a collapsed one) or, in a tree, inside the row it is
 * a child of: the rows go first among the children. The placeholders of a list mean its top, the row that loads
 * more of it the place after its last loaded row. The rows dragged, the rows under them and the composer give no
 * place. `changeGroup: false` keeps the places of their own group, `changeParent: false` those among their siblings.
 * A block is the rows given found in the body, in its order; the first of them is the row of the move.
 */
export function getDropSlots(
	entries: BodyEntry[],
	rowIds: RowId | RowId[],
	rules: RowDragRules,
	grouping: GridGrouping | null,
	isTree: boolean = false,
): DropSlot[]
{
	const ids = new Set((Array.isArray(rowIds) ? rowIds : [rowIds]).map(String));
	const starts: number[] = [];
	entries.forEach((entry: BodyEntry, entryIndex: number): void => {
		if (entry.kind === 'row' && ids.has(String(entry.row.id)))
		{
			starts.push(entryIndex);
		}
	});
	if (starts.length === 0)
	{
		return [];
	}

	const ranges = starts.map((start: number): [number, number] => [start, getSubtreeEnd(entries, start)]);
	const builder = new SlotBuilder(entries, starts, rules, grouping, isTree);
	entries.forEach((entry: BodyEntry, entryIndex: number): void => {
		if (!ranges.some(([start, end]: [number, number]): boolean => entryIndex >= start && entryIndex < end))
		{
			builder.visit(entry, entryIndex);
		}
	});
	builder.finish();
	lookups.set(builder.slots, builder.lookup);

	return builder.slots;
}

/**
 * The slot of the part of an entry the pointer stands at: one of its own, or the one whose gap it is, as the line
 * before a row is the slot after the row above it. Null where the row cannot go. Where several subtrees end, one
 * line has a place for each depth: the pointer right on it takes the deepest one not deeper than `level`, or the
 * deepest of all without it. The slots are those getDropSlots gave.
 */
export function findDropSlot(slots: DropSlot[], entryIndex: number, zone: RowDropZone, level?: number): DropSlot | null
{
	const lookup = lookups.get(slots);
	const slot = lookup?.parts.get(getLineKey(entryIndex, zone))
		?? slots.find((item: DropSlot): boolean => item.entryIndex === entryIndex && item.zone === zone);
	if (!slot || !lookup || zone === 'inside' || slot.line.zone === 'inside')
	{
		return slot ?? null;
	}

	const gap = getGap(slot.line.entryIndex, slot.line.zone);
	if (gap !== getGap(entryIndex, zone))
	{
		return slot;
	}

	const byLevel = [...(lookup.gaps.get(gap) ?? [slot])].sort((first: DropSlot, second: DropSlot): number => {
		return first.line.level - second.line.level;
	});
	const fitting = byLevel.filter((item: DropSlot): boolean => item.line.level <= (level ?? Number.POSITIVE_INFINITY));

	return fitting.at(-1) ?? byLevel[0];
}

/** The same place for the same rows: by the neighbour, the side of it, the group and the parent. */
export function isSameMove(a: GridRowMove, b: GridRowMove): boolean
{
	const id = (value: RowId | null | undefined): string | null => {
		return value === null || value === undefined ? null : String(value);
	};

	return id(a.targetId) === id(b.targetId)
		&& a.position === b.position
		&& id(a.parentId) === id(b.parentId)
		&& (a.group?.key ?? null) === (b.group?.key ?? null);
}
