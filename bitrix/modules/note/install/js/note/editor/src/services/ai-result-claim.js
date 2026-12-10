import {
	absolutePositionToRelativePosition,
	relativePositionToAbsolutePosition,
	ySyncPluginKey,
	yUndoPluginKey,
} from '@tiptap/y-tiptap';
import { Type } from 'main.core';

import { normalizeCollectionId, normalizeDocumentId } from '../utils/normalize';
import { safeParseMarkdown } from '../utils/safe-parse-markdown';
import { uploadAiImage } from './ai-image-insert';

/**
 * What the host turns into a toast. The claim holds no text of its own: the phrases live in the
 * editor's lang file next to every other phrase, and the claim has no business knowing the locale.
 */
export const AiResultNotice = Object.freeze({
	// The claimed range holds something a text replacement must not swallow, so the result went below.
	PLACED_BELOW: 'placedBelow',
	// Part of the answer's formatting did not survive the parse.
	DEGRADED: 'degraded',
	// The generated image could not be fetched or stored with the document.
	UPLOAD_FAILED: 'uploadFailed',
	// The claimed fragment is not in the document any more, so the result was not written anywhere.
	PLACE_GONE: 'placeGone',
});

export const AiApplyTextMode = Object.freeze({
	REPLACE: 'replace',
	BELOW: 'below',
});

export const AiSaveImageMode = Object.freeze({
	SAVE: 'save',
	ABOVE: 'above',
	BELOW: 'below',
});

/**
 * A node the replacement must not swallow.
 *
 * Atoms carry what plain text cannot express — an attachment, a mention, an embed — and table nodes
 * carry structure; both are named by the schema rather than listed here, so a node type added later
 * is protected the day it appears. Text is an atom by the schema's reckoning too, and so is
 * `hardBreak`, which is simply what a line break inside a paragraph is made of: both are the text
 * being replaced, not content standing in its way.
 */
function isProtectedNode(node: Object): boolean
{
	if (node.isText || node.type.name === 'hardBreak')
	{
		return false;
	}

	return node.isAtom || Boolean(node.type.spec.tableRole);
}

// An empty textblock carries nothing to insert; a block that is not a textblock (a horizontal rule,
// an attachment) means something on its own even with no content of its own.
function isEmptyBlock(block: Object, schema: Object): boolean
{
	if (Array.isArray(block?.content) && block.content.length > 0)
	{
		return false;
	}

	const nodeType = schema.nodes[block?.type];

	return !nodeType || nodeType.isTextblock;
}

/**
 * Inline nodes of one parsed document, one entry per textblock.
 *
 * Collecting per textblock rather than per top-level block is what keeps a list readable: its items
 * are separate textblocks, and flattening the list as a whole would run them into one word.
 */
function collectInlineParts(node: Object, schema: Object, parts: Array<Array<Object>>): void
{
	const nodeType = schema.nodes[node?.type];
	if (nodeType?.isInline)
	{
		parts.push([node]);

		return;
	}

	if (nodeType?.isTextblock)
	{
		const inline = (node.content ?? []).filter((child) => schema.nodes[child?.type]?.isInline);
		if (inline.length > 0)
		{
			parts.push(inline);
		}

		return;
	}

	for (const child of node?.content ?? [])
	{
		collectInlineParts(child, schema, parts);
	}
}

// Inline content for a replacement that happens inside a single paragraph: blocks dropped there
// would split the paragraph, and what was promised is a replacement of its text.
function toInlineContent(blocks: Array<Object>, schema: Object): Array<Object>
{
	const parts = [];
	for (const block of blocks)
	{
		collectInlineParts(block, schema, parts);
	}

	const inline = [];
	parts.forEach((part, index) => {
		if (index > 0 && schema.nodes.hardBreak)
		{
			inline.push({ type: 'hardBreak' });
		}
		inline.push(...part);
	});

	return inline;
}

/**
 * The collaborative session behind the editor, when there is one.
 *
 * Without it — a document nobody else holds open, or the unit environment — positions travel through
 * the transaction that moved them, which is exactly what they are for locally.
 */
function readCollaborativeState(editor: Object): Object | null
{
	const ystate = editor?.state ? ySyncPluginKey.getState(editor.state) : null;

	return ystate?.binding?.mapping ? ystate : null;
}

// The text of one range, read the same way both when the claim is made and when it is checked, so
// the two are comparable at all.
function readRangeText(doc: Object, from: number, to: number): string | null
{
	if (from < 0 || to < from || to > doc.content.size)
	{
		return null;
	}

	return doc.textBetween(from, to, '\n', '\n');
}

/**
 * The document and the place an AI request was made from, and the only way a result gets into the
 * document.
 *
 * Created when the dialog opens, released when the document is left or the right to edit is gone.
 * Everything it does is guarded, because between the request and the answer the user may have
 * switched documents, lost the right to edit, or a neighbour may have rewritten the very fragment
 * the request was about — `ui.text-editor`, the precedent, needs none of these checks, since there
 * one page holds one document and a claim has nowhere to go stale.
 *
 * The position is kept alive by a Yjs relative position — an anchor into the shared document rather
 * than a number, so a neighbour typing above the claim moves it instead of misplacing the result.
 * Numbers alone cannot do it: a neighbour's update reaches prosemirror as one replace of the whole
 * document, and every number in it is reported deleted.
 *
 * An anchor survives the removal of what it points at, which is what makes it good at following a
 * document and useless at noticing that the claimed fragment is gone. The claimed text answers that
 * separately: the request was made about those words, and once someone else's edit takes them out
 * from between the anchors, the result has nowhere to go. The author's own typing inside the claim
 * is not that — the request is still about the fragment they are working on — so the claim takes it
 * in and the answer still lands where it was asked for.
 */
export class AiResultClaim
{
	#getEditor: () => Object | null;
	#getDocumentId: () => mixed;
	#getCollectionId: () => mixed;
	#onNotify: (reason: string) => void;
	#documentId: number | null;
	#from: number;
	#to: number;
	#fromAnchor: Object | null;
	#toAnchor: Object | null;
	#claimedText: string;
	// The claim was let go — the document was left or the right to edit is gone. Nothing to report:
	// the user did not ask for anything.
	#released: boolean;
	// The claimed place is not in the document any more. The user asking to apply a result has to be
	// told, or the answer disappears without a word.
	#placeGone: boolean;
	#applied: Set<string>;
	// The text path never sets it: between its guards and its transaction there is no gap. The image
	// path holds an upload in that gap, and a second press during it must add no second file.
	#inFlight: boolean;
	#applying: boolean;
	#boundTransaction: (payload: Object) => void;

	constructor({ getEditor, getDocumentId, getCollectionId, onNotify }: {
		getEditor: () => Object | null,
		getDocumentId: () => mixed,
		getCollectionId?: (() => mixed) | null,
		onNotify?: ((reason: string) => void) | null,
	})
	{
		this.#getEditor = getEditor;
		this.#getDocumentId = getDocumentId;
		this.#getCollectionId = Type.isFunction(getCollectionId) ? getCollectionId : () => null;
		this.#onNotify = Type.isFunction(onNotify) ? onNotify : () => {};
		this.#documentId = normalizeDocumentId(getDocumentId());
		this.#applied = new Set();
		this.#inFlight = false;
		this.#applying = false;
		this.#boundTransaction = (payload: Object) => this.#handleTransaction(payload);

		const editor = getEditor();
		const selection = editor?.state?.selection;
		this.#released = false;
		this.#placeGone = !selection;
		this.#from = selection ? selection.from : 0;
		this.#to = selection ? selection.to : 0;
		this.#anchorHere(editor);

		editor?.on?.('transaction', this.#boundTransaction);
	}

	release(): void
	{
		this.#getEditor()?.off?.('transaction', this.#boundTransaction);
		this.#released = true;
	}

	/**
	 * Where in the document a result would go, for a surface that wants to stand next to it. Asked at
	 * the moment that surface is shown rather than when it was called for: the claim follows the
	 * document through everyone's edits, so the answer is where the place has moved to by then.
	 *
	 * Null once there is no such place — and, unlike an answer arriving to nowhere, that is not news:
	 * nothing has been promised yet, so it is not announced and the surface simply stands elsewhere.
	 */
	getAnchorPos(): number | null
	{
		if (this.#released || this.#placeGone || !this.#documentHolds())
		{
			return null;
		}

		return this.#to;
	}

	/**
	 * Puts one text result into the document, at the claimed place, once.
	 *
	 * @param {string} text — the answer, as markdown.
	 * @param {string} mode — `replace` for the claimed range, `below` for the block after it.
	 */
	applyText(text: string, mode: string): void
	{
		const source = Type.isString(text) ? text : '';
		// Keyed by the answer itself: a repeated delivery of the same text changes nothing, while the
		// next, different answer of the same dialog session applies as usual.
		const key = `text:${source}`;
		if (!this.#guardsPass(key))
		{
			return;
		}

		const editor = this.#getEditor();
		const { doc, degraded } = safeParseMarkdown(editor, source);
		const schema = editor.state.schema;
		const blocks = doc?.content ?? [];
		// safeParseMarkdown answers an unparseable input with a single empty paragraph — inserting it
		// would change the document for nothing.
		if (blocks.every((block) => isEmptyBlock(block, schema)))
		{
			return;
		}

		let effectiveMode = mode === AiApplyTextMode.BELOW ? AiApplyTextMode.BELOW : AiApplyTextMode.REPLACE;
		if (effectiveMode === AiApplyTextMode.REPLACE && this.#rangeHoldsProtectedNodes(editor))
		{
			// Losing an attachment or a table as a side effect of a text operation is not a trade the
			// user agreed to, and a partial replacement around the surviving node gives a structure
			// nobody can predict. The whole result goes below instead, and the user is told why.
			effectiveMode = AiApplyTextMode.BELOW;
			this.#onNotify(AiResultNotice.PLACED_BELOW);
		}

		if (degraded)
		{
			this.#onNotify(AiResultNotice.DEGRADED);
		}

		this.#applied.add(key);
		this.#insert(editor, effectiveMode, blocks);
	}

	/**
	 * Stores one generated image with the document and puts it into the document, once.
	 *
	 * @param {string} url — where the shell says the generated image lives.
	 * @param {string} mode — `save` at the claimed place, `above` or `below` the block holding it.
	 */
	async saveImage(url: string, mode: string): Promise<void>
	{
		const source = Type.isString(url) ? url : '';
		const key = `image:${source}`;
		if (!this.#guardsPass(key))
		{
			return;
		}

		// The upload sits between the press and the insertion. Without this the second press of an
		// impatient user would store a second copy of the same image and show it twice.
		this.#inFlight = true;
		let attrs = null;
		try
		{
			attrs = await uploadAiImage({
				url: source,
				documentId: this.#documentId,
				collectionId: normalizeCollectionId(this.#getCollectionId()),
			});
		}
		catch (error)
		{
			// The result is not burnt: the key stays unapplied and the dialog stays open, so the same
			// image can be stored again once the network recovers.
			console.error('note.editor: failed to store the generated image', error);
			this.#onNotify(AiResultNotice.UPLOAD_FAILED);

			return;
		}
		finally
		{
			this.#inFlight = false;
		}

		// Checked a second time: the upload took time, and in it the document could be switched or the
		// right to write revoked. The file then stays an unused attachment of the document — the same
		// state an ordinary upload leaves behind when the user walks away from it.
		if (!this.#guardsPass(key))
		{
			return;
		}

		this.#applied.add(key);
		this.#insertImage(mode, attrs);
	}

	#guardsPass(key: string): boolean
	{
		if (this.#applied.has(key) || this.#inFlight || this.#released)
		{
			return false;
		}

		if (this.#placeGone)
		{
			this.#onNotify(AiResultNotice.PLACE_GONE);

			return false;
		}

		if (!this.#documentHolds())
		{
			return false;
		}

		const editor = this.#getEditor();
		if (!editor?.isEditable || !editor.state)
		{
			return false;
		}

		return this.#to <= editor.state.doc.content.size;
	}

	// Still the document the claim was made in. One open of the dialog makes one claim, but the editor
	// under it can be sent to another document while that dialog is up.
	#documentHolds(): boolean
	{
		return this.#documentId !== null && this.#documentId === normalizeDocumentId(this.#getDocumentId());
	}

	// Follows the document through everyone's edits. A transaction of our own is skipped: it is
	// answered by re-anchoring the claim onto what it just inserted.
	#handleTransaction({ transaction }: { transaction: Object }): void
	{
		if (this.#applying || this.#released || this.#placeGone || !transaction?.docChanged)
		{
			return;
		}

		const editor = this.#getEditor();
		if (!editor?.state)
		{
			return;
		}

		// A change that came from the shared document arrives as one replace of the whole document, so
		// every number in its mapping is reported deleted; only the anchors survive it. A change made
		// here is a set of steps, and the transaction's own mapping is the precise instrument for those.
		const fromSharedDocument = Boolean(transaction.getMeta(ySyncPluginKey));
		const moved = fromSharedDocument
			? this.#followAnchors(editor)
			: this.#followTransaction(transaction)
		;
		// Nothing left to follow: the claimed range was replaced whole, or the block holding it left
		// the document.
		if (moved === null)
		{
			this.#placeGone = true;

			return;
		}

		const claimedTextHolds = readRangeText(editor.state.doc, moved.from, moved.to) === this.#claimedText;
		// Someone else rewrote the claimed fragment. Applying now would put the answer over text the
		// request never saw.
		if (!claimedTextHolds && fromSharedDocument)
		{
			this.#placeGone = true;

			return;
		}

		this.#from = moved.from;
		this.#to = moved.to;
		if (!claimedTextHolds)
		{
			// The author typing inside their own claim is the same request going on, not a fragment
			// lost: the claim takes in what they typed instead of refusing the answer they asked for.
			this.#anchorHere(editor);
		}
	}

	// Where the anchors point now. Null when there is no collaborative session to anchor into, or
	// when the anchor no longer resolves at all — the block holding it left the document.
	#followAnchors(editor: Object): Object | null
	{
		const ystate = readCollaborativeState(editor);
		if (!ystate || !this.#fromAnchor || !this.#toAnchor)
		{
			return null;
		}

		let from = null;
		let to = null;
		try
		{
			const { doc, type, binding } = ystate;
			from = relativePositionToAbsolutePosition(doc, type, this.#fromAnchor, binding.mapping);
			to = relativePositionToAbsolutePosition(doc, type, this.#toAnchor, binding.mapping);
		}
		catch
		{
			return null;
		}

		if (from === null || to === null)
		{
			return null;
		}

		return { from: Math.min(from, to), to: Math.max(from, to) };
	}

	#followTransaction(transaction: Object): Object | null
	{
		const fromResult = transaction.mapping.mapResult(this.#from, 1);
		const toResult = transaction.mapping.mapResult(this.#to, -1);
		if (fromResult.deleted || toResult.deleted)
		{
			return null;
		}

		return { from: fromResult.pos, to: Math.max(fromResult.pos, toResult.pos) };
	}

	// Ties the claim to where it stands right now: the anchors it travels by and the text it is a
	// claim on. Called when the claim is made and again after a result of its own is inserted.
	#anchorHere(editor: Object): void
	{
		const state = editor?.state ?? null;
		this.#claimedText = state ? (readRangeText(state.doc, this.#from, this.#to) ?? '') : '';
		this.#fromAnchor = null;
		this.#toAnchor = null;

		const ystate = readCollaborativeState(editor);
		if (!ystate)
		{
			return;
		}

		try
		{
			const { type, binding } = ystate;
			this.#fromAnchor = absolutePositionToRelativePosition(this.#from, type, binding.mapping);
			this.#toAnchor = absolutePositionToRelativePosition(this.#to, type, binding.mapping);
		}
		catch
		{
			this.#fromAnchor = null;
			this.#toAnchor = null;
		}
	}

	#rangeHoldsProtectedNodes(editor: Object): boolean
	{
		let found = false;
		editor.state.doc.nodesBetween(this.#from, this.#to, (node) => {
			if (found)
			{
				return false;
			}

			found = isProtectedNode(node);

			return !found;
		});

		return found;
	}

	#insert(editor: Object, mode: string, blocks: Array<Object>): void
	{
		const state = editor.state;
		const isInsideOneTextblock = this.#isInsideOneTextblock(state);
		const content = (mode === AiApplyTextMode.REPLACE && isInsideOneTextblock)
			? toInlineContent(blocks, state.schema)
			: blocks
		;
		if (content.length === 0)
		{
			return;
		}

		const at = mode === AiApplyTextMode.REPLACE
			? { from: this.#from, to: this.#to }
			: this.#positionAfterClaimedBlock(state)
		;

		this.#insertContentAt(editor, at, content);
	}

	/**
	 * The image goes next to the claim, never over it: unlike the text answer, which the user asked to
	 * put in place of what was selected, an image is an addition to the document.
	 */
	#insertImage(mode: string, attrs: Object): void
	{
		const editor = this.#getEditor();
		const state = editor.state;
		let at = this.#from;
		if (mode === AiSaveImageMode.ABOVE)
		{
			at = this.#positionBeforeClaimedBlock(state);
		}
		else if (mode === AiSaveImageMode.BELOW)
		{
			at = this.#positionAfterClaimedBlock(state);
		}

		this.#insertContentAt(editor, at, { type: 'imageAttachment', attrs });
	}

	#insertContentAt(editor: Object, at: number | Object, content: Object | Array<Object>): void
	{
		// Under a Yjs provider the undo manager merges neighbouring changes within its capture timeout,
		// so without closing the boundary on both sides the answer would share an undo step with what
		// was typed just before it and with the next keystroke (same reasoning as apply-imported-content.js).
		const undoManager = yUndoPluginKey.getState(editor.state)?.undoManager ?? null;
		undoManager?.stopCapturing();

		this.#applying = true;
		try
		{
			// One transaction: two would give two undo steps and two patches to the collaborative session.
			editor.chain().insertContentAt(at, content).run();
		}
		finally
		{
			this.#applying = false;
		}

		undoManager?.stopCapturing();

		// insertContentAt leaves the selection at the end of what it inserted — the claim follows it, so
		// a further answer of the same session lands after the previous one instead of nowhere.
		const insertedSelection = editor.state.selection;
		this.#from = insertedSelection.from;
		this.#to = insertedSelection.to;
		this.#anchorHere(editor);
	}

	#isInsideOneTextblock(state: Object): boolean
	{
		const $from = state.doc.resolve(this.#from);
		const $to = state.doc.resolve(this.#to);

		return $from.parent.isTextblock && $from.sameParent($to);
	}

	// End of the top-level block holding the claim: that is where a block of the answer may legally go,
	// even when the claim itself sits inside a list item or a table cell.
	#positionAfterClaimedBlock(state: Object): number
	{
		const $to = state.doc.resolve(this.#to);

		return $to.depth > 0 ? $to.after(1) : Math.min(this.#to, state.doc.content.size);
	}

	// Start of the same top-level block, for the answer that goes above it.
	#positionBeforeClaimedBlock(state: Object): number
	{
		const $from = state.doc.resolve(this.#from);

		return $from.depth > 0 ? $from.before(1) : Math.min(this.#from, state.doc.content.size);
	}
}
