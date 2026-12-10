import { undoDepth } from '@tiptap/pm/history';
import { yUndoPluginKey } from '@tiptap/y-tiptap';

// The step of the history last made: a later change joins it while it is still the last one.
export type HistoryStep = { item: ?Object, depth: number };

export function captureHistoryStep(editor: Object): HistoryStep
{
	const undoManager = yUndoPluginKey.getState(editor.state)?.undoManager ?? null;
	if (undoManager)
	{
		return { item: undoManager.undoStack?.at(-1) ?? null, depth: -1 };
	}

	return { item: null, depth: undoDepth(editor.state) };
}

/**
 * Puts the change into the step taken before, so one "Undo" takes both away: under a Yjs provider the undo manager
 * merges a change made within its capture timeout into its last item, so the timeout is renewed for it; the history
 * of ProseMirror maps a change kept out of it into the step before. Any own step since then, or an undo, ends it:
 * the change is not dispatched and the caller makes a step of its own.
 */
export function dispatchIntoHistoryStep(editor: Object, transaction: Object, step: ?HistoryStep): boolean
{
	if (!step)
	{
		return false;
	}

	const undoManager = yUndoPluginKey.getState(editor.state)?.undoManager ?? null;
	if (undoManager)
	{
		if (step.item === null || undoManager.undoStack?.at(-1) !== step.item)
		{
			return false;
		}

		undoManager.lastChange = Date.now();
		editor.view.dispatch(transaction);
		undoManager.stopCapturing();

		return true;
	}

	if (step.depth < 0 || undoDepth(editor.state) !== step.depth)
	{
		return false;
	}

	editor.view.dispatch(transaction.setMeta('addToHistory', false));

	return true;
}
