import { type Node as ProseMirrorNode } from '@tiptap/pm/model';

import { collapsedEntryEnd, collapsedSectionEnd } from '../heading-anchor-plugin';
import { computeHeadingEntries, isInsideTable } from '../../utils/heading-slug';
import { isWebUploadRunning } from '../../services/web-upload-registry';

// A direct child of the doc, or a list item at any depth.
export type BlockRef = { pos: number, node: ProseMirrorNode };

const LIST_TYPES = new Set(['bulletList', 'orderedList', 'taskList']);
const ITEM_TYPES = new Set(['listItem', 'taskItem']);

export function isListNode(node: ?ProseMirrorNode): boolean
{
	return Boolean(node) && LIST_TYPES.has(node.type.name);
}

export function isListItemNode(node: ?ProseMirrorNode): boolean
{
	return Boolean(node) && ITEM_TYPES.has(node.type.name);
}

export function resolveTopLevelBlock(doc: ProseMirrorNode, pos: number): BlockRef | null
{
	if (!Number.isInteger(pos) || pos < 0 || pos > doc.content.size)
	{
		return null;
	}

	const $pos = doc.resolve(pos);
	if ($pos.depth === 0)
	{
		// Between two top-level blocks: the position of an atom (image, file, divider).
		const node = $pos.nodeAfter;

		return node ? { pos, node } : null;
	}

	return { pos: $pos.before(1), node: $pos.node(1) };
}

// A collapsed heading would leave its hidden section behind. An upload field is a block like the others,
// except while the browser sends its file: a move draws the field anew and would drop the upload. A list is
// moved item by item: its items have handles of their own.
export function isHandleEligible(node: ?ProseMirrorNode): boolean
{
	if (!node || isListNode(node))
	{
		return false;
	}

	if (node.type.name === 'heading' && node.attrs.collapsed === true)
	{
		return false;
	}

	return node.type.name !== 'uploadAsset' || !isWebUploadRunning(node.attrs.uploadToken);
}

// A field is not copied by a drag with the copy modifier: the copy would share its upload and its chat.
export function canDragCopy(node: ?ProseMirrorNode): boolean
{
	return node?.type.name !== 'uploadAsset';
}

export function resolveMoveTarget(doc: ProseMirrorNode, source: BlockRef, insertPos: number): number | null
{
	if (!Number.isInteger(insertPos) || insertPos < 0 || insertPos > doc.content.size)
	{
		return null;
	}

	let target = insertPos;
	const $target = doc.resolve(target);
	const before = $target.depth === 0 ? $target.nodeBefore : null;
	if (before?.type.name === 'heading' && before.attrs.collapsed === true)
	{
		// Right under a collapsed heading the block would land in its hidden section; only then the doc is walked.
		target = collapsedSectionEnd(doc, target - before.nodeSize) ?? target;
	}

	if (target >= source.pos && target <= source.pos + source.node.nodeSize)
	{
		return null;
	}

	// No block goes into a table, a table in a table least of all.
	if (isInsideTable(doc.resolve(target)))
	{
		return null;
	}

	return target;
}

type TopLevelEntry = { pos: number, node: ProseMirrorNode, hidden: boolean };

// The ends of the hidden sections of the collapsed headings by their positions, from one walk of the doc.
function collapsedEnds(doc: ProseMirrorNode): Map<number, number>
{
	const headings = computeHeadingEntries(doc);
	const ends = new Map();
	headings.forEach((entry, index) => {
		const end = collapsedEntryEnd(headings, index);
		if (end !== null)
		{
			ends.set(entry.pos, end);
		}
	});

	return ends;
}

function collectTopLevelEntries(doc: ProseMirrorNode, ends: Map<number, number>): TopLevelEntry[]
{
	const entries = [];
	let hiddenUntil = -1;
	doc.forEach((node, pos) => {
		const hidden = pos < hiddenUntil;
		entries.push({ pos, node, hidden });
		if (!hidden && ends.has(pos))
		{
			hiddenUntil = ends.get(pos);
		}
	});

	return entries;
}

export function resolveKeyboardMoveTarget(
	doc: ProseMirrorNode,
	source: BlockRef,
	direction: 'up' | 'down',
): number | null
{
	const ends = collapsedEnds(doc);
	const entries = collectTopLevelEntries(doc, ends);
	const index = entries.findIndex((entry) => entry.pos === source.pos);
	if (index === -1)
	{
		return null;
	}

	if (direction === 'up')
	{
		for (let i = index - 1; i >= 0; i--)
		{
			if (!entries[i].hidden)
			{
				return entries[i].pos;
			}
		}

		return null;
	}

	const next = entries[index + 1];
	if (!next)
	{
		return null;
	}

	return ends.get(next.pos) ?? next.pos + next.node.nodeSize;
}
