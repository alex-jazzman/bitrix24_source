import { Loc, Reflection, Type } from 'main.core';
import { Center as NotificationCenter } from 'ui.notification';

import { Messenger } from 'im.public';
import { ChatType } from 'im.v2.const';
import { type ImModelChat } from 'im.v2.model';

const SYNC_CALL_STARTER = 'BX.SyncConnector.startCall';

// Shape of the public method of syncconnector; see its call-start-api spec for the contract
type SyncCallTarget = { type: 'chat', chatId: number };
type SyncCallStarter = (target: SyncCallTarget) => Promise<{ callId: string }>;

/**
 * A call of Sync started from the call button of the chat header through the web SDK of syncconnector.
 */
export class SyncCall
{
	static #startInFlight: boolean = false;

	/**
	 * The main button of any chat but a videoconference starts a call of Sync, a private chat and a group one alike.
	 * The answer is the one of im.public shared by every entry of a call; an im without it has no Sync to offer.
	 */
	static isPrimary(chat: ImModelChat): boolean
	{
		return Type.isFunction(Messenger.isSyncPrimaryCall) ? Messenger.isSyncPrimaryCall(chat.type) : false;
	}

	/**
	 * The SDK opens the tab of the caller before it awaits anything, and a browser allows that only inside
	 * the click that asked for it: call this right in the handler of the click, with nothing awaited before it.
	 * A call with the companion of a private chat is started by im.public, shared with the other entries of a call.
	 * A start made while the previous one is in flight is ignored: a double click opens one tab of Sync.
	 */
	static start(chat: ImModelChat): void
	{
		if (chat.type === ChatType.user)
		{
			// im.public holds back its own repeated start
			Messenger.startSyncUserCall(chat.dialogId);

			return;
		}

		if (SyncCall.#startInFlight)
		{
			return;
		}

		const startCall = SyncCall.#getStarter();
		if (startCall === null)
		{
			SyncCall.#notifyStartError();

			return;
		}

		const target: SyncCallTarget = { type: 'chat', chatId: chat.chatId };
		SyncCall.#startInFlight = true;
		void startCall(target)
			.catch((error: { reasonSentToTab?: unknown } | null | undefined) => {
				// The call tab was asked to show the reason itself: a toast would be a second message
				if (error?.reasonSentToTab === true)
				{
					return;
				}

				SyncCall.#notifyStartError();
			})
			.finally(() => {
				SyncCall.#startInFlight = false;
			})
		;
	}

	/**
	 * syncconnector.embed is absent from documents its own embedding refuses - a slider, admin pages, a user
	 * it does not let in - so the published function is looked up instead of being declared a dependency.
	 */
	static #getStarter(): SyncCallStarter | null
	{
		const starter = Reflection.getClass(SYNC_CALL_STARTER);

		return Type.isFunction(starter) ? starter as SyncCallStarter : null;
	}

	static #notifyStartError(): void
	{
		NotificationCenter.notify({
			content: Loc.getMessage('CALL_CONTENT_CHAT_HEADER_CALL_MENU_SYNC_START_ERROR') ?? '',
		});
	}
}
