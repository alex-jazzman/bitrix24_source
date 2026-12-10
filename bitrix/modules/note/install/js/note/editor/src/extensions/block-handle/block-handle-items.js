import { type Node as ProseMirrorNode } from '@tiptap/pm/model';
import { type Selection } from '@tiptap/pm/state';

import { isInsideTable } from '../../utils/heading-slug';
import { isListItemNode, isListNode, resolveMoveTarget, type BlockRef } from './block-handle-state';

// Where a moved item goes: `pos` in the current doc, the list it ends up in, and whether that list is
// created for it (a drop outside any list, or under an item that has no nested list yet).
export type ItemTarget = { pos: number, list: string, wrap: boolean };

// One step of the way from the root list down to an item: the item, the list that holds it, its index there.
type ItemLevel = { item: BlockRef, list: BlockRef, index: number };

export const ITEM_OF_LIST = { bulletList: 'listItem', orderedList: 'listItem', taskList: 'taskItem' };

// The deepest item around `pos`. An item in a table cell is the table's: it has no handle of its own.
export function resolveListItem(doc: ProseMirrorNode, pos: number): BlockRef | null
{
	if (!Number.isInteger(pos) || pos < 0 || pos > doc.content.size)
	{
		return null;
	}

	const $pos = doc.resolve(pos);
	if (isInsideTable($pos))
	{
		return null;
	}

	for (let depth = $pos.depth; depth > 0; depth--)
	{
		if (isListItemNode($pos.node(depth)))
		{
			return { pos: $pos.before(depth), node: $pos.node(depth) };
		}
	}

	return null;
}

// The item a keyboard command acts on: a selected item itself, else the one with the caret.
export function resolveSelectedItem(doc: ProseMirrorNode, selection: Selection): BlockRef | null
{
	const node = selection.node;
	if (isListItemNode(node))
	{
		return isInsideTable(doc.resolve(selection.from)) ? null : { pos: selection.from, node };
	}

	return resolveListItem(doc, selection.from);
}

export function itemLevels(doc: ProseMirrorNode, itemPos: number): ItemLevel[] | null
{
	const levels = [];
	let pos = itemPos;
	for (;;)
	{
		const $pos = doc.resolve(pos);
		const item = $pos.nodeAfter;
		if (!isListItemNode(item) || !isListNode($pos.parent))
		{
			return null;
		}

		levels.unshift({
			item: { pos, node: item },
			list: { pos: $pos.before(), node: $pos.parent },
			index: $pos.index(),
		});
		const container = $pos.depth > 1 ? $pos.node($pos.depth - 1) : null;
		if (!isListItemNode(container))
		{
			return levels;
		}

		pos = $pos.before($pos.depth - 1);
	}
}

function nestedList(item: ProseMirrorNode): ?{ node: ProseMirrorNode, offset: number }
{
	let found = null;
	item.forEach((child, offset) => {
		if (!found && isListNode(child))
		{
			found = { node: child, offset };
		}
	});

	return found;
}

// The levels a drop right under the row of the item `abovePos` may land on, 1 being the root list. Deepest is
// the first child of that item. Shallower ones are next to it or next to an ancestor, as long as nothing
// stands between: an item with children of its own takes the drop under it as its first child only.
export function itemDropLevels(doc: ProseMirrorNode, abovePos: number): { min: number, max: number } | null
{
	const levels = itemLevels(doc, abovePos);
	if (!levels)
	{
		return null;
	}

	const depth = levels.length;
	if (nestedList(levels[depth - 1].item.node))
	{
		return { min: depth + 1, max: depth + 1 };
	}

	let min = depth;
	while (min > 1 && levels[min - 1].index === levels[min - 1].list.node.childCount - 1)
	{
		min--;
	}

	return { min, max: depth + 1 };
}

function isInsideSource(source: BlockRef, pos: number): boolean
{
	return pos > source.pos && pos < source.pos + source.node.nodeSize;
}

// Under the item `above` at `level`: after the item of that level, or as the first child of `above`.
function targetUnder(doc: ProseMirrorNode, above: number, level: number): ItemTarget | null
{
	const levels = itemLevels(doc, above);
	const range = levels ? itemDropLevels(doc, above) : null;
	if (!range)
	{
		return null;
	}

	const depth = Math.min(Math.max(level, range.min), range.max);
	if (depth <= levels.length)
	{
		const { item, list } = levels[depth - 1];

		return { pos: item.pos + item.node.nodeSize, list: list.node.type.name, wrap: false };
	}

	const { item, list } = levels[levels.length - 1];
	const nested = nestedList(item.node);

	return nested
		? { pos: item.pos + 1 + nested.offset + 1, list: nested.node.type.name, wrap: false }
		: { pos: item.pos + item.node.nodeSize - 1, list: list.node.type.name, wrap: true }
	;
}

// A drop between the rows of the list `list`: under the item `above` (null for the top of the list) at
// `level`, which is brought into the range the place allows.
export function resolveItemDropTarget(
	doc: ProseMirrorNode,
	source: BlockRef,
	{ list, above, level }: { list: number, above: number | null, level: number },
): ItemTarget | null
{
	let target = null;
	if (above === null)
	{
		const root = doc.nodeAt(list);
		target = isListNode(root) ? { pos: list + 1, list: root.type.name, wrap: false } : null;
	}
	else
	{
		target = targetUnder(doc, above, level);
	}

	return target && !isInsideSource(source, target.pos) ? target : null;
}

// A drop between blocks, outside any list: the item gets a list of its own kind there, or joins the list of
// that kind right next to the place.
export function resolveItemBlockTarget(doc: ProseMirrorNode, source: BlockRef, insertPos: number): ItemTarget | null
{
	let pos = resolveMoveTarget(doc, source, insertPos);
	if (pos === null || isInsideTable(doc.resolve(pos)))
	{
		return null;
	}

	// A point inside some list is taken out to the nearer edge of the outermost one.
	let $pos = doc.resolve(pos);
	for (let depth = 1; depth <= $pos.depth; depth++)
	{
		if (isListNode($pos.node(depth)))
		{
			pos = pos - $pos.before(depth) <= $pos.after(depth) - pos ? $pos.before(depth) : $pos.after(depth);
			$pos = doc.resolve(pos);
			break;
		}
	}

	const list = doc.resolve(source.pos).parent.type.name;
	if (isInsideSource(source, pos) || !ITEM_OF_LIST[list])
	{
		return null;
	}

	if ($pos.nodeBefore?.type.name === list)
	{
		return { pos: pos - 1, list, wrap: false };
	}

	if ($pos.nodeAfter?.type.name === list)
	{
		return { pos: pos + 1, list, wrap: false };
	}

	return { pos, list, wrap: true };
}

// Where a block dropped across the rows of a list among the blocks of the doc goes: `pos` for the line, and
// either the item the block becomes there or the cut of the list it stands in.
export type BlockListTarget = { pos: number, item?: ItemTarget, cut?: boolean };

// Before the first row and after the last one the block goes before or after the list, as among blocks. In
// between a paragraph becomes an item of the place, at the level it allows. Any other block cuts the list
// after the root item the place is in: it stands among the blocks, never inside an item.
export function resolveBlockListTarget(
	doc: ProseMirrorNode,
	source: BlockRef,
	{ list, above, level, after }: { list: number, above: number | null, level: number, after: boolean },
): BlockListTarget | null
{
	const listNode = doc.nodeAt(list);
	if (!isListNode(listNode) || doc.resolve(list).depth !== 0 || isListItemNode(source.node))
	{
		return null;
	}

	const end = list + listNode.nodeSize;
	const between = (pos) => {
		const target = resolveMoveTarget(doc, source, pos);

		return target === null ? null : { pos: target };
	};

	if (above === null)
	{
		return between(list);
	}

	if (after)
	{
		return between(end);
	}

	if (source.node.type.name === 'paragraph')
	{
		const item = resolveItemDropTarget(doc, source, { list, above, level });

		return item ? { pos: item.pos, item } : null;
	}

	const levels = itemLevels(doc, above);
	if (!levels)
	{
		return null;
	}

	const { item: root } = levels[0];
	const cut = root.pos + root.node.nodeSize;

	return cut === end - 1 ? between(end) : { pos: cut, cut: true };
}

// One step among the items of the same list; null at its edge.
export function resolveItemKeyboardTarget(
	doc: ProseMirrorNode,
	source: BlockRef,
	direction: 'up' | 'down',
): ItemTarget | null
{
	const $pos = doc.resolve(source.pos);
	const list = $pos.parent;
	const index = $pos.index();
	if (!isListNode(list))
	{
		return null;
	}

	if (direction === 'up')
	{
		return index > 0
			? { pos: source.pos - list.child(index - 1).nodeSize, list: list.type.name, wrap: false }
			: null
		;
	}

	if (index === list.childCount - 1)
	{
		return null;
	}

	const end = source.pos + source.node.nodeSize + list.child(index + 1).nodeSize;

	return { pos: end, list: list.type.name, wrap: false };
}
