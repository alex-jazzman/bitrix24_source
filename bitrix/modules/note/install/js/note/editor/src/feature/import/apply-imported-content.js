import { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { yUndoPluginKey } from '@tiptap/y-tiptap';

import { safeParseMarkdown } from '../../utils/safe-parse-markdown';
import { isBlankParagraph } from '../../utils/is-document-text-empty';
import { getEditHistory } from '../../services/edit-history';

function appendBlocks(editor: Object, doc: Object): void
{
	const imported = ProseMirrorNode.fromJSON(editor.state.schema, doc).content;

	editor.commands.command(({ tr }) => {
		const current = tr.doc;
		const end = current.content.size;
		let from = end;
		for (let index = current.childCount - 1; index >= 0; index--)
		{
			const block = current.child(index);
			if (!isBlankParagraph(block))
			{
				break;
			}

			from -= block.nodeSize;
		}

		tr.replaceWith(from, end, imported);

		return true;
	});
}

// Parses the text of a `.md` file and applies it to the editor: as the whole content, or after the
// last block of the text already there. Callers (create-document-feature.js) read the file, gate
// permissions and mode, and resolve the currently mounted editor instance. The step names the change
// in the edit history: a loaded file, or a template.
export function applyImportedContent(
	editor: Object,
	text: string,
	mode: 'replace' | 'append',
	step: 'import-md' | 'template' = 'import-md',
): { degraded: boolean, droppedCount: number }
{
	const { doc, degraded, droppedCount } = safeParseMarkdown(editor, text);

	// Under an active Yjs provider, yUndoPlugin already owns an UndoManager (see
	// @tiptap/extension-collaboration). Closing its current capture boundary keeps the
	// import as one isolated undo step instead of merging with prior edits.
	// Without a provider this is undefined — the native UndoRedo extension handles undo instead.
	const undoManager = yUndoPluginKey.getState(editor.state)?.undoManager ?? null;
	if (undoManager)
	{
		undoManager.stopCapturing();
	}

	getEditHistory(editor)?.label(step);
	if (mode === 'append')
	{
		appendBlocks(editor, doc);
	}
	else
	{
		editor.commands.setContent(doc);
	}

	// The transaction stamps a fresh change time on the Yjs undo item, so without closing the capture
	// boundary again a keystroke within the default 500 ms captureTimeout would merge into the import
	// step and get rolled back together with it. Close it so the next edit is its own undo step.
	if (undoManager)
	{
		undoManager.stopCapturing();
	}

	return { degraded, droppedCount };
}
