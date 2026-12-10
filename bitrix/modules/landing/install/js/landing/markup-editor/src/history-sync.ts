import { Type } from 'main.core';

export type EditorLike = {
	reload: () => Promise<unknown>,
};

export type ReloadAnswer = {
	ok?: boolean,
	reloaded?: boolean,
	code?: string,
};

// an own reload of the history fires one update; it is taken by the first update that comes while it goes
type OwnReload = {
	updateTaken: boolean,
};

type Handler = (...params: unknown[]) => void;

type HistoryCommandOptions = {
	id: string,
	command: () => Promise<void>,
	onBeforeCommand: () => Promise<void>,
};

export type BeforeStepGuard = () => Promise<boolean>;

type HistoryLike = {
	registerCommand: (command: unknown) => void,
	reload: () => Promise<unknown>,
	constructor?: { Command?: new (options: HistoryCommandOptions) => unknown },
};

// the second parameter of History:update
type UpdateDetails = {
	// the step ended and did not move the stack: refused, dropped by the write before it, failed on the backend
	stepCancelled?: boolean,
};

type Core = {
	addCustomEvent?: (target: unknown, eventName: string, handler: Handler) => void,
	removeCustomEvent?: (target: unknown, eventName: string, handler: Handler) => void,
	Landing?: {
		History?: {
			instance?: HistoryLike | null,
			getInstance?: () => HistoryLike,
		},
	},
};

type CoreWindow = Window & { BX?: Core };

export type HistorySyncOptions = {
	rootWindow: Window,
	ownerDocument: Document,
};

const EVENT_INIT = 'BX.Landing.History:init';
const EVENT_UPDATE = 'BX.Landing.History:update';
const COMMAND_ID = 'updateMarkupPackage';
export const CODE_QUEUE_NOT_EMPTY = 'queue-not-empty';

const getOwnCore = (): Core | null => (globalThis as { BX?: Core }).BX ?? null;

/**
 * Keeps the retouch editor and the history of landing in step.
 *
 * The history instance lives in the root window, but the bundle that created it belongs to whichever
 * window called getInstance() first, and each bundle notifies through the event store of its own core.
 * So the events are listened to through both cores: the one of the root window and the own one. The
 * step UPDATE_MARKUP_PACKAGE answers the command `updateMarkupPackage`, which landing.history has no
 * handler for: it is registered on every init with the Command class of the instance that fired it.
 * Its onBeforeCommand asks the guards before an undo or a redo of the step: a refusal cancels the step.
 */
export class HistorySync
{
	#rootWindow: CoreWindow;
	#ownerDocument: Document;
	#editor: EditorLike | null = null;
	#cores: Core[] = [];
	#ownReloads: Set<OwnReload> = new Set();
	#idleWaiters: Array<() => void> = [];
	#guards: Array<{ guard: BeforeStepGuard }> = [];

	constructor(options: HistorySyncOptions)
	{
		this.#rootWindow = options.rootWindow as CoreWindow;
		this.#ownerDocument = options.ownerDocument;
	}

	attach(editor: EditorLike): void
	{
		this.detach();
		this.#editor = editor;

		const cores = [this.#rootWindow.BX, getOwnCore()].filter((core): core is Core => Type.isObject(core));
		this.#cores = [...new Set(cores)];
		this.#cores.forEach((core) => {
			core.addCustomEvent?.(this.#rootWindow, EVENT_INIT, this.#handleInit);
			core.addCustomEvent?.(this.#rootWindow, EVENT_UPDATE, this.#handleUpdate);
		});

		const existing = this.#rootWindow.BX?.Landing?.History?.instance;
		if (existing)
		{
			this.#registerCommand(existing);
		}
	}

	detach(): void
	{
		this.#cores.forEach((core) => {
			core.removeCustomEvent?.(this.#rootWindow, EVENT_INIT, this.#handleInit);
			core.removeCustomEvent?.(this.#rootWindow, EVENT_UPDATE, this.#handleUpdate);
		});
		this.#cores = [];
		this.#editor = null;
	}

	/**
	 * Rereads the stack of landing after a save of the retouch editor. The update the reread fires is
	 * the own one: the editor already shows the saved page and must not be reread.
	 */
	async reloadHistory(): Promise<void>
	{
		const history = getOwnCore()?.Landing?.History?.getInstance?.();
		if (!history)
		{
			return;
		}

		const reload: OwnReload = { updateTaken: false };
		this.#ownReloads.add(reload);
		let reloaded = false;
		try
		{
			await history.reload();
			reloaded = true;
		}
		catch (error)
		{
			console.error('landing.markup-editor: the history of landing was not reloaded', error);
		}
		finally
		{
			this.#ownReloads.delete(reload);
			this.#releaseIdleWaiters();
		}

		// a failed reload fires no update: the one it took came from elsewhere and must reread the editor
		if (!reloaded && reload.updateTaken)
		{
			this.#takeForeignUpdate();
		}
	}

	isOwnReload(): boolean
	{
		return this.#ownReloads.size > 0;
	}

	/**
	 * Adds a check before an undo or a redo of the step of the retouch editor. The guards run in the order
	 * they were added; the first false or failure cancels the step. Returns the removal of the guard.
	 */
	addBeforeStepGuard(guard: BeforeStepGuard): () => void
	{
		const entry = { guard };
		this.#guards = [...this.#guards, entry];

		return () => {
			this.#guards = this.#guards.filter((item) => item !== entry);
		};
	}

	/**
	 * landing.history chains the answer as a promise: the rejection is the refusal of the step. A guard that
	 * fails refuses the step too, and its failure is logged: unlike a refusal, it is not the answer of a guard.
	 */
	async #runGuards(): Promise<void>
	{
		// an addition or a removal replaces the list: the step asks the guards it started with
		for (const { guard } of this.#guards)
		{
			let allowed: boolean = true;
			try
			{
				// eslint-disable-next-line no-await-in-loop
				allowed = await guard();
			}
			catch (error)
			{
				console.error('landing.markup-editor: a check before the step of the history failed', error);

				throw error;
			}

			if (allowed === false)
			{
				throw new Error('landing.markup-editor: the step of the history is refused');
			}
		}

		// the write of a guard reloads the stack on its save: the step goes on the reloaded stack, and its
		// update comes after the own one, so it is not taken for the own one
		await this.#waitForOwnReloads();
	}

	#waitForOwnReloads(): Promise<void>
	{
		if (this.#ownReloads.size === 0)
		{
			return Promise.resolve();
		}

		return new Promise<void>((resolve) => {
			this.#idleWaiters = [...this.#idleWaiters, resolve];
		});
	}

	#releaseIdleWaiters(): void
	{
		if (this.#ownReloads.size > 0)
		{
			return;
		}

		const waiters = this.#idleWaiters;
		this.#idleWaiters = [];
		waiters.forEach((resolve) => resolve());
	}

	#handleInit = (history: unknown): void => {
		if (!this.#ownerDocument.defaultView)
		{
			return;
		}

		this.#registerCommand(history as HistoryLike);
	};

	#handleUpdate = (history: unknown, details?: unknown): void => {
		if (!this.#ownerDocument.defaultView)
		{
			return;
		}

		// the page stays as it is, and the update is not the one an own reload waits for
		if ((details as UpdateDetails | undefined)?.stepCancelled === true)
		{
			return;
		}

		const ownReload = [...this.#ownReloads].find((reload) => !reload.updateTaken);
		if (ownReload)
		{
			ownReload.updateTaken = true;

			return;
		}

		this.#takeForeignUpdate();
	};

	#takeForeignUpdate(): void
	{
		if (this.#editor === null)
		{
			return;
		}

		this.#reloadEditor();
	}

	// reload() answers a refusal and does not reject (contract 2.1 of the SDK); a failure is logged and the
	// history goes on
	#reloadEditor(): void
	{
		const editor = this.#editor;
		if (editor === null)
		{
			return;
		}

		// the executor turns a throw of reload() into a rejection
		new Promise<unknown>((resolve) => {
			resolve(editor.reload());
		})
			.then((result: unknown) => {
				if (!Type.isObject(result))
				{
					return;
				}

				// the reread put off for the new edits answers code queue-not-empty: the person edited after the write,
				// the choice comes up in the editor (contract 2.2 of the SDK), it is no failure
				const answer = result as ReloadAnswer;
				if (answer.ok === false && answer.code !== CODE_QUEUE_NOT_EMPTY)
				{
					console.error('landing.markup-editor: the retouch editor did not reread the page', answer.code);
				}
			})
			.catch((error: unknown) => {
				console.error('landing.markup-editor: the retouch editor did not reread the page', error);
			});
	}

	#registerCommand(history: HistoryLike): void
	{
		const CommandClass = history?.constructor?.Command;
		if (!Type.isFunction(CommandClass) || !Type.isFunction(history.registerCommand))
		{
			return;
		}

		history.registerCommand(new CommandClass({
			id: COMMAND_ID,
			command: () => Promise.resolve(),
			onBeforeCommand: () => this.#runGuards(),
		}));
	}
}
