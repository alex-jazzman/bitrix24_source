import { Type } from 'main.core';
import { yUndoPluginKey } from '@tiptap/y-tiptap';

// The undo of a loaded `.md` file. The Yjs UndoManager undoes only from the top of its stack, so the
// handle lives while the load is the last own step: any own change after it, or an undo, ends it.
// Changes of collaborators never reach the stack and leave it alive.
export class ImportUndoHandle
{
	#undoManager: ?Object = null;
	#onExpire: ?() => void;
	#alive: boolean = false;

	constructor(editor: Object, { onExpire }: { onExpire?: () => void } = {})
	{
		this.#onExpire = Type.isFunction(onExpire) ? onExpire : null;

		const undoManager = editor?.state ? (yUndoPluginKey.getState(editor.state)?.undoManager ?? null) : null;
		if (!undoManager || undoManager.undoStack.length === 0)
		{
			return;
		}

		this.#undoManager = undoManager;
		this.#alive = true;
		undoManager.on('stack-item-added', this.#expire);
		undoManager.on('stack-item-popped', this.#expire);
	}

	isAlive(): boolean
	{
		return this.#alive;
	}

	undo(): boolean
	{
		if (!this.#alive)
		{
			return false;
		}

		return this.#undoManager.undo() !== null;
	}

	dispose(): void
	{
		this.#detach();
	}

	#expire = (): void => {
		if (this.#detach())
		{
			this.#onExpire?.();
		}
	};

	#detach(): boolean
	{
		if (!this.#alive)
		{
			return false;
		}

		this.#alive = false;
		this.#undoManager.off('stack-item-added', this.#expire);
		this.#undoManager.off('stack-item-popped', this.#expire);
		this.#undoManager = null;

		return true;
	}
}
