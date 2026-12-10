import { Type } from 'main.core';
import { forceParsing, syntaxTree, syntaxTreeAvailable } from '@codemirror/language';
import { type EditorView } from '@codemirror/view';

export type IdleParseOptions = {
	// the time budget of one parse slice, ms
	sliceMs?: number,
	// how far (in characters) one slice tries to extend the published tree
	stepChars?: number,
};

// with the tree publication the task stays below the 50 ms of a long task
const DEFAULT_SLICE_MS = 30;
const DEFAULT_STEP_CHARS = 50000;

type CancelIdle = () => void;

function scheduleIdle(callback: () => void): CancelIdle
{
	if (Type.isFunction(window.requestIdleCallback))
	{
		const handle = window.requestIdleCallback(callback);

		return (): void => window.cancelIdleCallback(handle);
	}

	// Safari has no requestIdleCallback: the slice budget keeps the main thread free the same way.
	const handle = window.setTimeout(callback, 0);

	return (): void => window.clearTimeout(handle);
}

/**
 * Parses the whole document in the background. CodeMirror parses only about 100 000 characters past
 * the viewport; the block map needs the full tree. Every slice is bounded by `sliceMs` and extends
 * the parse target by `stepChars`, so the published tree grows step by step rather than at the end.
 */
export class IdleParse
{
	#view: EditorView;
	#sliceMs: number;
	#stepChars: number;
	#cancel: CancelIdle | null = null;
	#destroyed: boolean = false;

	constructor(view: EditorView, options: IdleParseOptions = {})
	{
		this.#view = view;
		this.#sliceMs = options.sliceMs ?? DEFAULT_SLICE_MS;
		this.#stepChars = options.stepChars ?? DEFAULT_STEP_CHARS;
	}

	isRunning(): boolean
	{
		return this.#cancel !== null;
	}

	// starts the cycle anew, e.g. after the document has changed
	restart(): void
	{
		if (this.#destroyed)
		{
			return;
		}

		this.#cancel?.();
		this.#cancel = null;
		this.#schedule();
	}

	destroy(): void
	{
		this.#destroyed = true;
		this.#cancel?.();
		this.#cancel = null;
	}

	#schedule(): void
	{
		if (syntaxTreeAvailable(this.#view.state, this.#view.state.doc.length))
		{
			return;
		}

		this.#cancel = scheduleIdle((): void => {
			this.#cancel = null;
			if (this.#destroyed)
			{
				return;
			}

			this.#slice();
			this.#schedule();
		});
	}

	#slice(): void
	{
		const { state } = this.#view;
		const length = state.doc.length;
		const parsedTo = syntaxTree(state).length;
		const target = Math.min(length, Math.max(parsedTo, this.#view.viewport.to) + this.#stepChars);

		forceParsing(this.#view, target, this.#sliceMs);
	}
}
