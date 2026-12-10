import { buildAttachmentAttrs } from '../../extensions/attachments/upload-node-view';
import { withInitialFileView } from '../../extensions/attachments/file-view-commands';
import { dispatchAsOwnStep } from '../../utils/dispatch-as-own-step';

const FILE_NODE = 'fileAttachment';
const FIELD_NODE = 'uploadAsset';

type FoundNode = {
	node: Object,
	pos: number,
};

function findNode(editor: Object, matches: (node: Object) => boolean): FoundNode | null
{
	let found = null;
	editor.state.doc.descendants((node, pos) => {
		if (found)
		{
			return false;
		}

		if (matches(node))
		{
			found = { node, pos };

			return false;
		}

		return true;
	});

	return found;
}

function isSessionBlock(doc: Object, pos: number, fileIds: Set<number>): boolean
{
	const node = pos >= 0 && pos < doc.content.size ? doc.nodeAt(pos) : null;

	return node?.type.name === FILE_NODE && fileIds.has(Number(node.attrs.fileId));
}

type FileBlocks = {
	blocks: Array<{ pos: number, fileId: number }>,
	byNode: Map<Object, number>,
};

// Every file block of a snapshot of the article, read in one pass and shared by all the chats.
function indexFileBlocks(doc: Object): FileBlocks
{
	const blocks = [];
	const byNode = new Map();
	doc.descendants((node, pos) => {
		if (node.type.name === FILE_NODE)
		{
			blocks.push({ pos, fileId: Number(node.attrs.fileId) });
			byNode.set(node, pos);

			return false;
		}

		return true;
	});

	return { blocks, byNode };
}

function listSessionBlocks(index: FileBlocks, fileIds: Set<number>): Array<number>
{
	return index.blocks.filter((block) => fileIds.has(block.fileId)).map((block) => block.pos);
}

/**
 * Where the blocks the chats lead stand after a change of the article. A change of Yjs (a co-author, an undo)
 * puts the whole document anew, so a block keeps its place among the blocks of its chat there; a block taken
 * out gives the place to the next of them, a copy left in the article. A block moved is found as itself.
 * Each snapshot is read at most once for all the chats of the change.
 */
export function createBlockTracker(transaction: Object): (pos: number | null, fileIds: Set<number>) => number | null
{
	let before = null;
	let after = null;

	return (pos, fileIds) => {
		if (pos === null || !transaction.docChanged)
		{
			return pos;
		}

		const mapped = transaction.mapping.mapResult(pos);
		if (!mapped.deleted && isSessionBlock(transaction.doc, mapped.pos, fileIds))
		{
			return mapped.pos;
		}

		after ??= indexFileBlocks(transaction.doc);
		// The block itself put elsewhere: a move takes the node out and puts the same one back.
		const moved = after.byNode.get(transaction.before.nodeAt(pos));
		if (moved !== undefined)
		{
			return moved;
		}

		before ??= indexFileBlocks(transaction.before);
		const index = listSessionBlocks(before, fileIds).indexOf(pos);

		return listSessionBlocks(after, fileIds)[Math.max(index, 0)] ?? null;
	};
}

// The tokens of every field in the article, read in one pass.
export function listFieldTokens(doc: Object): Set<string>
{
	const tokens = new Set();
	doc?.descendants((node) => {
		if (node.type.name === FIELD_NODE)
		{
			tokens.add(String(node.attrs.uploadToken || ''));

			return false;
		}

		return true;
	});

	return tokens;
}

/**
 * Whether the chat still has a place in the article: its field, or its block with any version it put.
 */
export function hasSessionNode(editor: Object, uploadToken: string, fileIds: Set<number>): boolean
{
	if (!editor?.state)
	{
		return false;
	}

	return findNode(editor, (node) => (
		(node.type.name === FIELD_NODE && node.attrs.uploadToken === uploadToken)
		|| (node.type.name === FILE_NODE && fileIds.has(Number(node.attrs.fileId)))
	)) !== null;
}

/**
 * Puts the first version of the block in place of its field: a file block shown as a frame.
 * Gives the place of the block, null - there is no field to put it in.
 */
export function applyFirstVersion(editor: Object, uploadToken: string, payload: Object): number | null
{
	const fileType = editor?.state?.schema?.nodes?.[FILE_NODE];
	if (!fileType || !uploadToken)
	{
		return null;
	}

	const field = findNode(editor, (node) => node.type.name === FIELD_NODE && node.attrs.uploadToken === uploadToken);
	if (!field)
	{
		return null;
	}

	const attrs = buildAttachmentAttrs(
		{ ...payload, documentId: payload?.documentId ?? field.node.attrs.documentId },
		FILE_NODE,
	);
	if (!attrs)
	{
		return null;
	}

	const block = fileType.create(withInitialFileView(editor, FILE_NODE, payload, attrs));
	const fieldDom = editor.view.nodeDOM(field.pos);
	const hadFocus = Boolean(fieldDom?.contains?.(document.activeElement));
	dispatchAsOwnStep(editor, editor.state.tr.replaceWith(field.pos, field.pos + field.node.nodeSize, block));
	// The focus stood in the card that is gone ("Собираем…"): it goes to the block in its place, not to the page.
	if (hadFocus)
	{
		editor.commands.setNodeSelection(field.pos);
		editor.view.focus();
	}

	return field.pos;
}

/**
 * Swaps the file of the block for the next version. The block is the one the chat put its last version in,
 * else found by any file the session has put in it: after an undo it holds an earlier one, and a copy of
 * the block is taken once the block itself is gone. Its view, width and alignment stay as the author left them.
 * Gives the place of the block, null - there is none.
 */
export function applyNextVersion(
	editor: Object,
	fileIds: Set<number>,
	payload: Object,
	knownPos: number | null = null,
): number | null
{
	if (!editor?.state || !(fileIds instanceof Set) || fileIds.size === 0)
	{
		return null;
	}

	const block = knownPos !== null && isSessionBlock(editor.state.doc, knownPos, fileIds)
		? { node: editor.state.doc.nodeAt(knownPos), pos: knownPos }
		: findNode(editor, (node) => node.type.name === FILE_NODE && fileIds.has(Number(node.attrs.fileId)))
	;
	if (!block)
	{
		return null;
	}

	const attrs = buildAttachmentAttrs(
		{ ...payload, documentId: payload?.documentId ?? block.node.attrs.documentId },
		FILE_NODE,
	);
	if (!attrs)
	{
		return null;
	}

	dispatchAsOwnStep(
		editor,
		editor.state.tr.setNodeMarkup(block.pos, undefined, { ...block.node.attrs, ...attrs, diskObjectId: null }),
	);

	return block.pos;
}
