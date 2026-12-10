import { Type } from 'main.core';

export type WriteVerdict = {
	ok: true,
	code?: 'nothing-to-write' | 'mount-failed' | 'no-page',
} | {
	ok: false,
	reason: 'refused' | 'paused' | 'choice' | 'stale-version' | 'page-left' | 'editing-stopped' | string,
	message?: string,
};

type SaveStatusEvent = {
	type?: string,
	path?: string,
	status?: string,
	reason?: string,
	code?: string,
	outcome?: string,
};

type Answer = {
	ok?: boolean,
	code?: string,
	message?: string,
	unsubscribe?: () => void,
};

type Refusal = {
	code?: string,
	message?: string,
};

type StatusListener = (event: SaveStatusEvent) => void;

type EmbeddedEditor = {
	ready?: Promise<unknown>,
	write?: () => unknown,
	subscribeSaveStatus?: (path: string, listener: StatusListener) => unknown,
};

export type EmbeddedHostOptions = {
	editor: EmbeddedEditor,
	entry: string,
};

// the editor is gone or has no page: nothing of it can be lost, the step goes
const ALLOWING_CODES = new Set(['nothing-to-write', 'mount-failed', 'no-page']);
// the refusals of the state of the editor: the reason is the code itself
const STATE_REFUSALS = new Set(['stale-version', 'page-left', 'editing-stopped', 'preview-active', 'mode-busy']);
// the stops that hold the write until the person acts: they answer a waiting step at once
const HOLDING_STOPS = new Set(['paused', 'choice', 'refused']);

const isAnswer = (value: unknown): value is Answer => Type.isObject(value);

const messageOf = (value: Refusal | null): { message?: string } => {
	return Type.isStringFilled(value?.message) ? { message: value.message } : {};
};

/**
 * The host of the retouch editor in the embedded mode: the editor has no chrome and no history, so landing
 * writes before its own steps. The state of the write is shown by the toasts of the SDK; the host follows it
 * to answer a waiting step.
 *
 * write() is called on an action of the person only (contract 2.4 of the SDK): a step of the history,
 * a publication, ⌘S, a leave of the page.
 */
export class EmbeddedHost
{
	#editor: EmbeddedEditor;
	#entry: string;
	#unsubscribe: (() => void) | null = null;
	#detached: boolean = false;
	#status: SaveStatusEvent | null = null;
	#queueCount: number = 0;
	#writing: number = 0;
	#refusal: Refusal | null = null;
	#stopWaiters: Set<(verdict: WriteVerdict) => void> = new Set();

	constructor(options: EmbeddedHostOptions)
	{
		this.#editor = options.editor;
		this.#entry = options.entry;
	}

	/**
	 * Subscribes to the state of the write of the entry page once the editor is ready.
	 */
	async attach(): Promise<void>
	{
		const editor = this.#editor;
		if (!Type.isFunction(editor?.subscribeSaveStatus))
		{
			return;
		}

		try
		{
			const ready: unknown = await editor.ready;
			if (this.#detached || (isAnswer(ready) && ready.ok === false))
			{
				return;
			}

			const answer: unknown = await editor.subscribeSaveStatus(this.#entry, (event) => this.#handleStatus(event));
			if (!isAnswer(answer) || answer.ok !== true || !Type.isFunction(answer.unsubscribe))
			{
				return;
			}

			if (this.#detached)
			{
				answer.unsubscribe();

				return;
			}

			this.#unsubscribe = answer.unsubscribe;
		}
		catch (error)
		{
			console.error('landing.markup-editor: the state of the write is not watched', error);
		}
	}

	detach(): void
	{
		this.#detached = true;
		// a step waiting for the write is refused, not left pending: the history of landing outlives the preview
		this.#settleWaiters('page-left');
		const unsubscribe = this.#unsubscribe;
		this.#unsubscribe = null;
		try
		{
			unsubscribe?.();
		}
		catch (error)
		{
			console.error('landing.markup-editor: the state of the write was not unwatched', error);
		}
	}

	handleQueue(data: { count?: number } | null | undefined): void
	{
		const count = Number(data?.count);
		this.#queueCount = Number.isFinite(count) && count > 0 ? count : 0;
	}

	// the refusal of the adapter comes through onError with its message, the stopped state only with its code
	handleError(error: Refusal | null | undefined): void
	{
		if (!this.#detached && Type.isObject(error) && Type.isStringFilled(error.code))
		{
			this.#noteRefusal(error);
		}
	}

	hasUnwritten(): boolean
	{
		if (this.#queueCount > 0 || this.#writing > 0)
		{
			return true;
		}

		const status = this.#status;

		return status?.status === 'saving'
			|| (status?.status === 'stopped' && HOLDING_STOPS.has(String(status.reason)));
	}

	/**
	 * Writes the queue before a step of landing. write() waits in a pause or a choice until the person acts,
	 * so the first stop after the call answers too; the write that lost the race lives on and the toasts of
	 * the SDK show how it ended.
	 */
	async writeBeforeStep(): Promise<WriteVerdict>
	{
		if (!Type.isFunction(this.#editor?.write))
		{
			return { ok: true, code: 'mount-failed' };
		}

		let settleStop: (verdict: WriteVerdict) => void = () => {};
		const stopped = new Promise<WriteVerdict>((resolve) => {
			settleStop = resolve;
		});
		this.#stopWaiters.add(settleStop);
		const written = this.#callWrite().then((answer) => this.#verdictOf(answer));

		try
		{
			return await Promise.race([written, stopped]);
		}
		finally
		{
			this.#stopWaiters.delete(settleStop);
		}
	}

	write(): void
	{
		if (Type.isFunction(this.#editor?.write))
		{
			void this.#callWrite();
		}
	}

	async #callWrite(): Promise<Answer>
	{
		this.#writing++;
		try
		{
			const answer: unknown = await this.#editor.write!();
			const result: Answer = isAnswer(answer) ? answer : {};
			if (result.ok === false && Type.isStringFilled(result.code))
			{
				this.#noteRefusal(result);
			}

			return result;
		}
		catch (error)
		{
			console.error('landing.markup-editor: the retouch editor did not write', error);

			return { ok: false, code: 'adapter-error' };
		}
		finally
		{
			this.#writing--;
		}
	}

	#verdictOf(answer: Answer): WriteVerdict
	{
		if (answer.ok === true)
		{
			return { ok: true };
		}

		const code = String(answer.code ?? '');
		if (ALLOWING_CODES.has(code))
		{
			return { ok: true, code: code as 'nothing-to-write' | 'mount-failed' | 'no-page' };
		}

		return {
			ok: false,
			reason: STATE_REFUSALS.has(code) ? code : 'refused',
			...messageOf(answer),
		};
	}

	#handleStatus(event: SaveStatusEvent): void
	{
		if (this.#detached || !Type.isObject(event) || event.type === 'closed')
		{
			return;
		}

		switch (event.status)
		{
			case 'saving':
			case 'saved':
				this.#status = event;
				break;

			case 'stopped':
				// page-hidden (the tab is hidden) and page-left answer no step: the write goes on or answers
				// by itself
				if (HOLDING_STOPS.has(String(event.reason)))
				{
					this.#status = event;
					this.#settleWaiters(String(event.reason));
				}
				break;

			default:
				break;
		}
	}

	#settleWaiters(reason: string): void
	{
		const verdict: WriteVerdict = reason === 'refused'
			? { ok: false, reason, ...messageOf(this.#refusalFor(this.#status?.code)) }
			: { ok: false, reason };
		[...this.#stopWaiters].forEach((settle) => settle(verdict));
		this.#stopWaiters.clear();
	}

	#noteRefusal(refusal: Refusal): void
	{
		this.#refusal = { code: refusal.code, message: refusal.message };
	}

	#refusalFor(code: string | undefined): Refusal | null
	{
		const refusal = this.#refusal;
		if (refusal === null || !Type.isStringFilled(refusal.message))
		{
			return null;
		}

		return !Type.isStringFilled(code) || refusal.code === code ? refusal : null;
	}
}
