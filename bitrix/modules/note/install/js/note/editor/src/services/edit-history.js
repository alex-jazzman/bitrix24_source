import { Event, Loc, Type } from 'main.core';
import { yUndoPluginKey } from '@tiptap/y-tiptap';

import { resolveCanRedo, resolveCanUndo } from '../utils/editor-state';

export const EDIT_HISTORY_STEPS: $ReadOnlyArray<string> = Object.freeze([
	'typing',
	'bold',
	'italic',
	'underline',
	'strike',
	'code',
	'link',
	'color',
	'highlight',
	'heading',
	'list',
	'task-list',
	'task-check',
	'quote',
	'callout',
	'code-block',
	'table',
	'divider',
	'indent',
	'outdent',
	'align',
	'script',
	'insert-file',
	'video-link',
	'date',
	'mention',
	'import-md',
	'template',
]);

// The steps that are named as the toolbar names its button take the toolbar phrase.
const TOOLBAR_PHRASES = Object.freeze({
	bold: 'NOTE_EDITOR_TOOLBAR_BOLD',
	italic: 'NOTE_EDITOR_TOOLBAR_ITALIC',
	underline: 'NOTE_EDITOR_TOOLBAR_UNDERLINE',
	strike: 'NOTE_EDITOR_TOOLBAR_STRIKE',
	code: 'NOTE_EDITOR_TOOLBAR_CODE',
	link: 'NOTE_EDITOR_TOOLBAR_LINK',
	color: 'NOTE_EDITOR_TOOLBAR_TEXT_COLOR',
	highlight: 'NOTE_EDITOR_TOOLBAR_HIGHLIGHT',
	'task-list': 'NOTE_EDITOR_TOOLBAR_LIST_TASK',
	quote: 'NOTE_EDITOR_TOOLBAR_BLOCKQUOTE',
	callout: 'NOTE_EDITOR_TOOLBAR_CALLOUT',
	'code-block': 'NOTE_EDITOR_TOOLBAR_CODE_BLOCK',
	table: 'NOTE_EDITOR_TOOLBAR_INSERT_TABLE',
	divider: 'NOTE_EDITOR_TOOLBAR_HORIZONTAL_RULE',
	date: 'NOTE_EDITOR_TOOLBAR_DATE',
});

export type EditHistorySource = 'header' | 'toast' | 'system';
export type EditHistoryState = { canUndo: boolean, canRedo: boolean };

const STEP_META_KEY = 'noteStep';
const TYPING_STEP = 'typing';

const histories: WeakMap<Object, EditHistory> = new WeakMap();

export function getEditHistory(editor: ?Object): ?EditHistory
{
	return editor ? (histories.get(editor) ?? null) : null;
}

export function resolveEditHistoryStepName(stepId: string): string
{
	const code = TOOLBAR_PHRASES[stepId] ?? `NOTE_EDITOR_HISTORY_STEP_${stepId.toUpperCase().replaceAll('-', '_')}`;

	return String(Loc.getMessage(code) ?? '');
}

/**
 * The history of the edit as the author sees it: the undo stack of the editor whose steps carry the name
 * of what made them. Under collaboration it is the Yjs UndoManager of yUndoPlugin; without a provider
 * the steps are undone by the editor commands and have no names.
 */
export class EditHistory
{
	#editor: Object;
	#onUndone: ?(stepId: string, source: EditHistorySource) => void;
	#undoManager: ?Object = null;
	#pending: ?string = null;
	#pendingToken: number = 0;
	#popped: ?string = null;
	#listeners: Set<(state: EditHistoryState) => void> = new Set();
	#state: EditHistoryState;
	#dom: ?HTMLElement = null;
	#destroyed: boolean = false;

	constructor(
		editor: Object,
		{ onUndone }: { onUndone?: (stepId: string, source: EditHistorySource) => void } = {},
	)
	{
		this.#editor = editor;
		this.#onUndone = Type.isFunction(onUndone) ? onUndone : null;
		this.#state = this.#readState();
		this.#bindUndoManager();
		editor.on('transaction', this.#sync);

		const dom = editor.view?.dom;
		if (dom instanceof HTMLElement)
		{
			this.#dom = dom;
			Event.bind(dom, 'beforeinput', this.#handleBeforeInput);
			// Captured: the box of a task is changed by the view of its item, below the root of the editor.
			Event.bind(dom, 'change', this.#handleTaskCheck, true);
		}

		histories.set(editor, this);
	}

	/**
	 * Names the step the next change makes; called right before the command. A command that changes
	 * nothing (a mark for the text yet to be typed) leaves no step, and the name is gone with the task.
	 */
	label(stepId: string): void
	{
		const undoManager = this.#bindUndoManager();
		if (!undoManager)
		{
			return;
		}

		undoManager.stopCapturing();
		this.#pending = stepId;
		this.#pendingToken += 1;
		const token = this.#pendingToken;
		queueMicrotask(() => {
			if (this.#pendingToken === token)
			{
				this.#pending = null;
			}
		});
	}

	undo(source: EditHistorySource): ?string
	{
		if (this.#destroyed || !this.canUndo)
		{
			return null;
		}

		const undoManager = this.#bindUndoManager();
		this.#popped = null;
		if (!this.#editor.commands.undo())
		{
			return null;
		}

		const stepId = undoManager ? (this.#popped ?? TYPING_STEP) : null;
		this.#popped = null;
		this.#sync();
		if (stepId !== null)
		{
			this.#onUndone?.(stepId, source);
		}

		return stepId;
	}

	redo(source: EditHistorySource): ?string
	{
		if (this.#destroyed || !this.canRedo)
		{
			return null;
		}

		const undoManager = this.#bindUndoManager();
		this.#popped = null;
		if (!this.#editor.commands.redo())
		{
			return null;
		}

		const stepId = undoManager ? (this.#popped ?? TYPING_STEP) : null;
		this.#popped = null;
		this.#sync();

		return stepId;
	}

	get canUndo(): boolean
	{
		return resolveCanUndo(this.#editor);
	}

	get canRedo(): boolean
	{
		return resolveCanRedo(this.#editor);
	}

	subscribe(callback: (state: EditHistoryState) => void): () => void
	{
		this.#listeners.add(callback);

		return () => {
			this.#listeners.delete(callback);
		};
	}

	destroy(): void
	{
		if (this.#destroyed)
		{
			return;
		}

		this.#destroyed = true;
		this.#unbindUndoManager();
		this.#editor.off?.('transaction', this.#sync);
		if (this.#dom)
		{
			Event.unbind(this.#dom, 'beforeinput', this.#handleBeforeInput);
			Event.unbind(this.#dom, 'change', this.#handleTaskCheck, true);
			this.#dom = null;
		}

		this.#listeners.clear();
		this.#pending = null;
		histories.delete(this.#editor);
	}

	// The plugin state may be rebuilt with the editor state, so the manager is looked up at every use.
	#bindUndoManager(): ?Object
	{
		const state = this.#editor.state;
		const undoManager = state ? (yUndoPluginKey.getState(state)?.undoManager ?? null) : null;
		if (undoManager === this.#undoManager)
		{
			return undoManager;
		}

		this.#unbindUndoManager();
		this.#undoManager = undoManager;
		undoManager?.on('stack-item-added', this.#handleItemAdded);
		undoManager?.on('stack-item-popped', this.#handleItemPopped);
		undoManager?.on('stack-cleared', this.#sync);

		return undoManager;
	}

	#unbindUndoManager(): void
	{
		this.#undoManager?.off('stack-item-added', this.#handleItemAdded);
		this.#undoManager?.off('stack-item-popped', this.#handleItemPopped);
		this.#undoManager?.off('stack-cleared', this.#sync);
		this.#undoManager = null;
	}

	#handleItemAdded = ({ stackItem }: { stackItem: Object }): void => {
		const undoManager = this.#undoManager;
		if (!undoManager || !stackItem?.meta)
		{
			return;
		}

		// An undo moves the step to the redo stack and a redo moves it back: the name travels with it.
		if (undoManager.undoing || undoManager.redoing)
		{
			const moved = undoManager.currStackItem?.meta?.get(STEP_META_KEY);
			stackItem.meta.set(STEP_META_KEY, moved ?? TYPING_STEP);

			return;
		}

		if (this.#pending === null)
		{
			stackItem.meta.set(STEP_META_KEY, TYPING_STEP);

			return;
		}

		stackItem.meta.set(STEP_META_KEY, this.#pending);
		this.#pending = null;
		// Typing right after a named step is a step of its own.
		undoManager.stopCapturing();
	};

	#handleItemPopped = ({ stackItem }: { stackItem: Object }): void => {
		this.#popped = stackItem?.meta?.get(STEP_META_KEY) ?? TYPING_STEP;
	};

	// The system undo of iOS (shake, three-finger swipe) comes as an input event, not as a key.
	#handleBeforeInput = (event: InputEvent): void => {
		if (event.inputType === 'historyUndo')
		{
			event.preventDefault();
			this.undo('system');
		}
		else if (event.inputType === 'historyRedo')
		{
			event.preventDefault();
			this.redo('system');
		}
	};

	#handleTaskCheck = (event: Event): void => {
		const target = event.target;
		if (target instanceof HTMLInputElement && target.type === 'checkbox' && target.closest('li[data-checked]'))
		{
			this.label('task-check');
		}
	};

	#sync = (): void => {
		if (this.#destroyed)
		{
			return;
		}

		// Mid-undo the step has left one stack and not reached the other yet.
		const undoManager = this.#bindUndoManager();
		if (undoManager?.undoing || undoManager?.redoing)
		{
			queueMicrotask(this.#sync);

			return;
		}

		const next = this.#readState();
		if (next.canUndo === this.#state.canUndo && next.canRedo === this.#state.canRedo)
		{
			return;
		}

		this.#state = next;
		[...this.#listeners].forEach((listener) => listener({ ...next }));
	};

	#readState(): EditHistoryState
	{
		return { canUndo: this.canUndo, canRedo: this.canRedo };
	}
}
