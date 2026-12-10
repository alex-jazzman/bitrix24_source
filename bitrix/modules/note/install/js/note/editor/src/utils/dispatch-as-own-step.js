import { closeHistory } from '@tiptap/pm/history';
import { yUndoPluginKey } from '@tiptap/y-tiptap';

// A change that is a step of its own: under a Yjs provider the undo manager merges neighbouring changes
// within its capture timeout, so the boundary is closed on both sides (as in ai-result-claim.js). Without
// the provider the history of ProseMirror groups them the same way, and is closed the same way.
export function dispatchAsOwnStep(editor: Object, transaction: Object): void
{
	const undoManager = yUndoPluginKey.getState(editor.state)?.undoManager ?? null;
	if (undoManager)
	{
		undoManager.stopCapturing();
		editor.view.dispatch(transaction);
		undoManager.stopCapturing();

		return;
	}

	editor.view.dispatch(closeHistory(transaction));
	editor.view.dispatch(closeHistory(editor.state.tr));
}
