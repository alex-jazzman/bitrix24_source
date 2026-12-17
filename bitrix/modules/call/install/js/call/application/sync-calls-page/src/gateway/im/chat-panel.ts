import { Type } from 'main.core';

import { ErrorCode } from 'call.adapter.im-const';
import { Logger } from 'call.adapter.logger';
import { type ChatPanel, type ChatPanelMountPayload } from 'call.component.view.sync-calls-page';

import { notifyPhrase } from '../../notification/notify';

import { type SyncCallsApplication, type SyncCallsApplicationResource } from './im-application';

// The port of the chat panel satisfied by the embedded application of the messenger. Every kind of "the
// chat is not there" leaves the port as one callback, and the reason goes to the log before it.

// A chat that is there and could not be opened: a retry may help.
const UNAVAILABLE_PHRASE_CODE = 'CALL_SYNC_CALLS_CHAT_UNAVAILABLE';

// A record with no chat at all: a fact of the server, there is nothing to retry.
const NO_CHAT_PHRASE_CODE = 'CALL_SYNC_CALLS_NO_CHAT';

const LOG_PREFIX = 'SyncCallsPage: chat panel';

// The messenger tells the reader about these two itself, through the same notification center.
const SILENT_CODES: Set<string> = new Set([ErrorCode.chat.notFound, ErrorCode.chat.accessDenied]);

export type ImChatPanelOptions = {
	// a resource and not an instance: nothing is raised until a chat is asked for
	loadApplication: SyncCallsApplicationResource;
};

function errorCodeOf(error: unknown): string
{
	const code = (error as { code?: unknown } | null)?.code;

	return Type.isString(code) ? code : '';
}

/**
 * The state of one panel and the operations over it, bound by the rules of the ChatPanel contract: the
 * operations run in turn, a request displaced before its turn does no work, and neither of them rejects.
 */
class ImChatPanelDriver
{
	#loadApplication: SyncCallsApplicationResource;
	// never left rejected, see #enqueue()
	#queue: Promise<void> = Promise.resolve();
	// the number of the last operation asked for
	#requestId: number = 0;
	#application: SyncCallsApplication | null = null;
	// the node the application stands in, null when it stands nowhere: a dialog is changed only in place
	#mountedContainer: HTMLElement | null = null;

	constructor(loadApplication: SyncCallsApplicationResource)
	{
		this.#loadApplication = loadApplication;
	}

	mount(payload: ChatPanelMountPayload): Promise<void>
	{
		this.#requestId += 1;
		const id = this.#requestId;

		return this.#enqueue((): Promise<void> => this.#runMount(id, payload));
	}

	unmount(): Promise<void>
	{
		this.#requestId += 1;

		return this.#enqueue((): void => {
			this.#takeDown();
		});
	}

	// A link puts out its own exception: a rejection here would be inherited by every link behind it and
	// switch the panel off until the page is reloaded.
	#enqueue(task: () => Promise<void> | void): Promise<void>
	{
		this.#queue = this.#queue
			.then(task)
			.catch((error: unknown): void => {
				Logger.error(`${LOG_PREFIX}: an operation of the queue failed`, error);
			});

		return this.#queue;
	}

	async #runMount(id: number, payload: ChatPanelMountPayload): Promise<void>
	{
		if (id !== this.#requestId)
		{
			return;
		}

		if (!payload.dialogId)
		{
			this.#announceUnavailable(id, payload, 'the row carries no dialog', NO_CHAT_PHRASE_CODE);

			return;
		}

		// a channel of this very request: a refusal of a show that is gone stays silent
		const onLoadRefused = (refusedDialogId: string, error: unknown): void => {
			this.#handleLoadRefusal(id, payload, refusedDialogId, error);
		};

		try
		{
			const application = await this.#loadApplication();

			this.#application = application;

			// the reader went on walking the list while the extension was on its way
			if (id !== this.#requestId)
			{
				return;
			}

			const isChanged = this.#mountedContainer === payload.container
				&& application.changeDialog({ dialogId: payload.dialogId, onLoadRefused })
			;

			if (!isChanged)
			{
				// Before every mount, even into the same node: a second mount over the first would leave the
				// first one impossible to take down.
				this.#takeDown();
				await application.mount({
					rootContainer: payload.container,
					dialogId: payload.dialogId,
					onLoadRefused,
				});
				this.#mountedContainer = payload.container;
			}
		}
		catch (error)
		{
			this.#announceUnavailable(id, payload, 'the chat could not be opened', UNAVAILABLE_PHRASE_CODE, error);

			return;
		}

		// something else was asked for while this one was being shown
		if (id !== this.#requestId)
		{
			this.#takeDown();
		}
	}

	#takeDown(): void
	{
		// the resource is not asked here: taking down what is not there must not load the messenger
		this.#application?.unmount();
		this.#mountedContainer = null;
	}

	// The reason is written down either way; the reader is told nothing about a request they have left.
	#announceUnavailable(
		id: number,
		payload: ChatPanelMountPayload,
		reason: string,
		phraseCode: string,
		error?: unknown,
	): void
	{
		Logger.error(`${LOG_PREFIX}: ${reason}`, payload.dialogId, error);

		if (id !== this.#requestId)
		{
			return;
		}

		notifyPhrase(phraseCode);
		payload.onUnavailable();
	}

	// The channel of a show that is gone is replaced inside the application by the channel of the show on
	// the screen, so a late answer about a chat the reader has left arrives with a current request number:
	// the dialog it names is what tells the two apart.
	#handleLoadRefusal(id: number, payload: ChatPanelMountPayload, refusedDialogId: string, error: unknown): void
	{
		Logger.error(`${LOG_PREFIX}: the chat did not load`, refusedDialogId, errorCodeOf(error), error);

		if (id !== this.#requestId || refusedDialogId !== payload.dialogId)
		{
			return;
		}

		if (!SILENT_CODES.has(errorCodeOf(error)))
		{
			notifyPhrase(UNAVAILABLE_PHRASE_CODE);
		}

		payload.onUnavailable();
	}
}

export function createImChatPanel(options: ImChatPanelOptions): ChatPanel
{
	const driver = new ImChatPanelDriver(options.loadApplication);

	return {
		mount: (payload: ChatPanelMountPayload): Promise<void> => driver.mount(payload),
		unmount: (): Promise<void> => driver.unmount(),
	};
}
