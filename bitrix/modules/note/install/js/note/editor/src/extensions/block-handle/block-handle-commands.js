import { closeHistory } from '@tiptap/pm/history';
import { Fragment, Slice, type Node as ProseMirrorNode } from '@tiptap/pm/model';
import { NodeSelection, Selection, TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state';
import { type EditorView } from '@tiptap/pm/view';
import { yUndoPluginKey } from '@tiptap/y-tiptap';

import { canSwitchFileView, createFileViewCommands } from '../attachments/file-view-commands';
import { normalizeTransferredFileNodes } from '../../utils/normalize-transferred-file-nodes';
import { ITEM_OF_LIST, type BlockListTarget, type ItemTarget } from './block-handle-items';
import { isListItemNode, isListNode, resolveMoveTarget, type BlockRef } from './block-handle-state';

// Positions are never cached: a block found before a remote edit is not the one to act on.
function isCurrent(state: EditorState, source: BlockRef): boolean
{
	return state.doc.nodeAt(source.pos) === source.node;
}

// The selection shifted by `delta` when it lies inside [from, to], otherwise null.
function shiftSelection(
	selection: Selection,
	from: number,
	to: number,
	delta: number,
	doc: ProseMirrorNode,
): ?Selection
{
	if (selection.from < from || selection.to > to)
	{
		return null;
	}

	const json = selection.toJSON();
	['anchor', 'head'].forEach((key) => {
		if (Number.isInteger(json[key]))
		{
			json[key] += delta;
		}
	});

	try
	{
		return Selection.fromJSON(doc, json);
	}
	catch
	{
		return null;
	}
}

export function createMoveTransaction(
	state: EditorState,
	source: BlockRef,
	insertPos: number,
	{ keepSelection = false }: { keepSelection?: boolean } = {},
): Transaction | null
{
	if (!isCurrent(state, source))
	{
		return null;
	}

	const target = resolveMoveTarget(state.doc, source, insertPos);
	if (target === null)
	{
		return null;
	}

	const from = source.pos;
	const to = from + source.node.nodeSize;
	const tr = state.tr.delete(from, to);
	const newPos = tr.mapping.mapResult(target).pos;
	tr.insert(newPos, source.node);
	if (tr.doc.nodeAt(newPos) !== source.node || tr.doc.eq(state.doc))
	{
		return null;
	}

	const selection = keepSelection
		? shiftSelection(state.selection, from, to, newPos - from, tr.doc)
		: NodeSelection.create(tr.doc, newPos)
	;
	if (selection)
	{
		tr.setSelection(selection);
	}

	return tr.setMeta('uiEvent', 'drop').scrollIntoView();
}

// The item as one of the list it goes to: a task gives up its mark, an item becoming a task starts unchecked.
// The nested lists keep their own kind.
function convertItem(state: EditorState, node: ProseMirrorNode, typeName: string): ?ProseMirrorNode
{
	if (node.type.name === typeName)
	{
		return node;
	}

	try
	{
		const converted = state.schema.nodeFromJSON({
			...node.toJSON(),
			type: typeName,
			attrs: typeName === 'taskItem' ? { checked: false } : {},
		});
		converted.check();

		return converted;
	}
	catch
	{
		return null;
	}
}

// The last item takes its list along: an empty list is not a valid node.
function itemRange(doc: ProseMirrorNode, source: BlockRef): { from: number, to: number }
{
	const $pos = doc.resolve(source.pos);
	if ($pos.parent.childCount === 1)
	{
		return { from: $pos.before(), to: $pos.after() };
	}

	return { from: source.pos, to: source.pos + source.node.nodeSize };
}

// Takes [from, to) out and puts `item` at the target, in a list of its own when the target asks for one.
function moveItemTo(
	state: EditorState,
	{ from, to }: { from: number, to: number },
	item: ProseMirrorNode,
	target: ItemTarget,
): ?{ tr: Transaction, itemPos: number }
{
	const listType = state.schema.nodes[target.list];
	if (!listType || (target.pos > from && target.pos < to))
	{
		return null;
	}

	const node = target.wrap ? listType.create(null, item) : item;
	const tr = state.tr.delete(from, to);
	const insertPos = tr.mapping.mapResult(target.pos).pos;
	const $insert = tr.doc.resolve(insertPos);
	if (!$insert.parent.canReplace($insert.index(), $insert.index(), Fragment.from(node)))
	{
		return null;
	}

	tr.insert(insertPos, node);
	if (tr.doc.eq(state.doc))
	{
		return null;
	}

	return { tr, itemPos: insertPos + (target.wrap ? 1 : 0) };
}

export function createItemMoveTransaction(
	state: EditorState,
	source: BlockRef,
	target: ItemTarget,
	{ keepSelection = false }: { keepSelection?: boolean } = {},
): Transaction | null
{
	const item = isCurrent(state, source) ? convertItem(state, source.node, ITEM_OF_LIST[target.list]) : null;
	const moved = item ? moveItemTo(state, itemRange(state.doc, source), item, target) : null;
	if (!moved)
	{
		return null;
	}

	const { tr, itemPos } = moved;
	const selection = keepSelection
		? shiftSelection(state.selection, source.pos, source.pos + source.node.nodeSize, itemPos - source.pos, tr.doc)
		: NodeSelection.create(tr.doc, itemPos)
	;
	if (selection)
	{
		tr.setSelection(selection);
	}

	return tr.setMeta('uiEvent', 'drop').scrollIntoView();
}

// A block dropped across the rows of a list: a paragraph becomes an item there, another block cuts the list
// and stands between its halves, a numbered list going on with its numbers after the cut.
export function createBlockListMoveTransaction(
	state: EditorState,
	source: BlockRef,
	target: BlockListTarget,
): Transaction | null
{
	if (!target.item && !target.cut)
	{
		return createMoveTransaction(state, source, target.pos);
	}

	if (!isCurrent(state, source))
	{
		return null;
	}

	const range = { from: source.pos, to: source.pos + source.node.nodeSize };
	if (target.item)
	{
		const typeName = ITEM_OF_LIST[target.item.list];
		const itemType = state.schema.nodes[typeName];
		const item = itemType?.createChecked(typeName === 'taskItem' ? { checked: false } : null, source.node);
		const moved = item ? moveItemTo(state, range, item, target.item) : null;

		return moved
			? moved.tr.setSelection(NodeSelection.create(moved.tr.doc, moved.itemPos)).setMeta('uiEvent', 'drop')
				.scrollIntoView()
			: null
		;
	}

	const tr = state.tr.delete(range.from, range.to);
	const cut = tr.mapping.mapResult(target.pos).pos;
	const $cut = tr.doc.resolve(cut);
	const list = $cut.parent;
	if ($cut.depth !== 1 || !isListNode(list) || $cut.index() === 0 || $cut.index() === list.childCount)
	{
		return null;
	}

	const attrs = list.type.name === 'orderedList'
		? { ...list.attrs, start: (Number(list.attrs.start) || 1) + $cut.index() }
		: list.attrs
	;
	tr.split(cut, 1, [{ type: list.type, attrs }]);
	tr.insert(cut + 1, source.node);

	return tr.setSelection(NodeSelection.create(tr.doc, cut + 1)).setMeta('uiEvent', 'drop').scrollIntoView();
}

// An upload field is not copied: the copy would share its token, so its upload and its BitrixGPT chat.
function normalizeCopy(node: ProseMirrorNode, documentId: mixed): ?ProseMirrorNode
{
	if (node.type.name === 'uploadAsset')
	{
		return null;
	}

	const slice = normalizeTransferredFileNodes(new Slice(Fragment.from(node), 0, 0), {
		currentDocumentId: Number(documentId) || null,
		preserveUnpersisted: false,
	});

	return slice.content.firstChild;
}

export function canDuplicate(node: ProseMirrorNode, { documentId }: { documentId: mixed }): boolean
{
	return Boolean(normalizeCopy(node, documentId));
}

export function createDuplicateTransaction(
	state: EditorState,
	source: BlockRef,
	{ documentId }: { documentId: mixed },
): Transaction | null
{
	if (!isCurrent(state, source))
	{
		return null;
	}

	const normalized = normalizeCopy(source.node, documentId);
	if (!normalized)
	{
		return null;
	}

	const json = normalized.toJSON();
	if (normalized.type.name === 'heading' && normalized.attrs.collapsed)
	{
		json.attrs = { ...json.attrs, collapsed: false };
	}

	// Built anew, down to the text: y-prosemirror binds its types to node instances, and an instance
	// that stands twice in the doc sends the sync into endless recursion.
	const copy = state.schema.nodeFromJSON(json);
	const insertPos = source.pos + source.node.nodeSize;
	const tr = state.tr.insert(insertPos, copy);
	const selection = Selection.findFrom(tr.doc.resolve(insertPos), 1);
	if (selection)
	{
		tr.setSelection(selection);
	}

	return tr.scrollIntoView();
}

export function createDeleteTransaction(state: EditorState, source: BlockRef): Transaction | null
{
	if (!isCurrent(state, source))
	{
		return null;
	}

	if (isListItemNode(source.node))
	{
		return createItemDeleteTransaction(state, source);
	}

	const from = source.pos;
	const to = from + source.node.nodeSize;
	const tr = state.tr;
	if (state.doc.childCount === 1)
	{
		tr.replaceWith(from, to, state.schema.nodes.paragraph.create());
		tr.setSelection(TextSelection.create(tr.doc, 1));

		return tr.scrollIntoView();
	}

	tr.delete(from, to);
	const $pos = tr.doc.resolve(Math.min(from, tr.doc.content.size));
	const selection = to === state.doc.content.size
		? Selection.findFrom($pos, -1)
		: Selection.findFrom($pos, 1)
	;
	tr.setSelection(selection ?? Selection.near($pos));

	return tr.scrollIntoView();
}

function createItemDeleteTransaction(state: EditorState, source: BlockRef): Transaction | null
{
	const $pos = state.doc.resolve(source.pos);
	const list = { pos: $pos.before(), node: $pos.parent };
	if (list.node.childCount === 1 && $pos.depth === 1)
	{
		return createDeleteTransaction(state, list);
	}

	const { from, to } = itemRange(state.doc, source);
	const tr = state.tr.delete(from, to);
	const $from = tr.doc.resolve(Math.min(from, tr.doc.content.size));
	const selection = $pos.index() === list.node.childCount - 1
		? Selection.findFrom($from, -1)
		: Selection.findFrom($from, 1)
	;
	tr.setSelection(selection ?? Selection.near($from));

	return tr.scrollIntoView();
}

// One undo step per action. y-undo and the native history merge changes made within their group
// timeout, so the step is closed on both sides of the dispatch; the typing that follows starts a new one.
// The view the block menu offers an HTML file: the other one. null - the block has no such item.
export function fileViewMenuTarget(node: ProseMirrorNode, { limit }: { limit: number }): ?{ view: 'full' | null }
{
	if (node?.type.name !== 'fileAttachment' || !canSwitchFileView(node.attrs, limit))
	{
		return null;
	}

	return { view: node.attrs.view === 'full' ? null : 'full' };
}

// The block is selected in the same step, as the switch over it does: the panel is right there afterwards.
export function createFileViewTransaction(
	state: EditorState,
	source: BlockRef,
	view: 'full' | null,
): Transaction | null
{
	if (!isCurrent(state, source))
	{
		return null;
	}

	const tr = state.tr.setSelection(NodeSelection.create(state.doc, source.pos));
	const setFileView = createFileViewCommands().setFileView(view);

	return setFileView({ state: { selection: tr.selection }, tr, dispatch: true }) ? tr : null;
}

export function dispatchHistoryStep(view: EditorView, tr: Transaction): void
{
	const undoManager = yUndoPluginKey.getState(view.state)?.undoManager ?? null;
	if (undoManager)
	{
		undoManager.stopCapturing();
		view.dispatch(tr);
		undoManager.stopCapturing();

		return;
	}

	view.dispatch(closeHistory(tr));
	view.dispatch(closeHistory(view.state.tr));
}
