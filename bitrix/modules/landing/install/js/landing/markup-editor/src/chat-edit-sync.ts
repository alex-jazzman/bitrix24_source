import { Type } from 'main.core';

import { type EditorLike, type HistorySync } from './history-sync';
import { type TurnControllerLike } from './turn-port';

export type PullEvent = {
	command?: unknown,
	params?: {
		landingId?: unknown,
		generationId?: unknown,
	},
} | null | undefined;

export type PullHandler = {
	handle: (event: PullEvent) => boolean,
};

export type ObserverClass = {
	registerPullHandler: (handler: PullHandler) => unknown,
};

export type ChatEditSyncOptions = {
	landingId: number,
	historySync: HistorySync,
	getEditor: () => EditorLike | null,
	getController: () => TurnControllerLike | null,
	observerClass: ObserverClass,
};

const COMMAND_FINISH = 'LandingCopilotGeneration:onChangeMarkupSiteFinish';
const COMMAND_ERROR = 'LandingCopilotGeneration:onGenerationError';

/**
 * Keeps the retouch editor in step with the edits of the chat. During a turn of the agent the editor is
 * locked by the cycle of the SDK: an applied package only rereads the history of landing (the controller
 * of the turn does it and rereads the editor at the end of the turn), an error of the generation ends
 * the turn. Outside a turn (a CRM form, another tab) the history and then the editor are reread.
 * The start of a generation changes nothing. The handler never breaks the chain of the pull handlers.
 */
export class ChatEditSync implements PullHandler
{
	#landingId: number;
	#historySync: HistorySync;
	#getEditor: () => EditorLike | null;
	#getController: () => TurnControllerLike | null;
	#observerClass: ObserverClass;
	#unregister: (() => void) | null = null;

	constructor(options: ChatEditSyncOptions)
	{
		this.#landingId = options.landingId;
		this.#historySync = options.historySync;
		this.#getEditor = options.getEditor;
		this.#getController = options.getController;
		this.#observerClass = options.observerClass;
	}

	attach(): void
	{
		if (this.#unregister !== null)
		{
			return;
		}

		const unregister = this.#observerClass.registerPullHandler(this);
		this.#unregister = Type.isFunction(unregister) ? (unregister as () => void) : () => {};
	}

	detach(): void
	{
		this.#unregister?.();
		this.#unregister = null;
	}

	handle(event: PullEvent): boolean
	{
		const command = String(event?.command ?? '');
		if (command !== COMMAND_FINISH && command !== COMMAND_ERROR)
		{
			return false;
		}

		if (parseInt(String(event?.params?.landingId), 10) !== this.#landingId)
		{
			return false;
		}

		const controller = this.#getActiveController();
		if (controller === null)
		{
			void this.#reload();
		}
		else if (command === COMMAND_FINISH)
		{
			void this.#run(() => controller.onPackageApplied());
		}
		else
		{
			void this.#run(() => controller.onGenerationError());
		}

		return false;
	}

	#getActiveController(): TurnControllerLike | null
	{
		try
		{
			const controller = this.#getController();

			return controller?.isTurnActive() ? controller : null;
		}
		catch (error)
		{
			console.error('landing.markup-editor: the turn of the chat was not read', error);

			return null;
		}
	}

	async #run(action: () => Promise<void>): Promise<void>
	{
		try
		{
			await action();
		}
		catch (error)
		{
			console.error('landing.markup-editor: the turn of the chat did not take the edit', error);
		}
	}

	// the editor is reread after the history, so the own-reload flag of the history sync cannot swallow it
	async #reload(): Promise<void>
	{
		try
		{
			await this.#historySync.reloadHistory();

			const editor = this.#getEditor();
			if (Type.isObject(editor) && Type.isFunction(editor.reload))
			{
				await editor.reload();
			}
		}
		catch (error)
		{
			console.error('landing.markup-editor: the editor was not reread after the edit of the chat', error);
		}
	}
}
