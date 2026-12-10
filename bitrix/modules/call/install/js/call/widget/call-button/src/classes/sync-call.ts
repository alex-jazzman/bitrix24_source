import { Extension, Loc, Reflection, Type } from 'main.core';
import { Center as NotificationCenter } from 'ui.notification';

import { ChatType } from 'im.v2.const';
import { type ImModelChat } from 'im.v2.model';

const EXTENSION_NAME = 'call.widget.call-button';
const SYNC_CALL_STARTER = 'BX.SyncConnector.startCall';

// Shape of the public method of syncconnector; see its call-start-api spec for the contract
type SyncCallTarget = { type: 'user', userId: string } | { type: 'chat', chatId: number };
type SyncCallStarter = (target: SyncCallTarget) => Promise<{ callId: string }>;

/**
 * A call of Sync started from the call button of the chat header through the web SDK of syncconnector.
 */
export class SyncCall
{
	/**
	 * The menu offers a call of Sync next to the calls of this module.
	 */
	static isMenuItemEnabled(): boolean
	{
		return SyncCall.#isSettingEnabled('syncCallEnabled') && SyncCall.#getStarter() !== null;
	}

	/**
	 * The main button of a group chat starts a call of Sync, and the calls of this module leave its menu.
	 * A private chat keeps the calls of this module, and so does a document the web SDK never reached.
	 */
	static isPrimary(chat: ImModelChat): boolean
	{
		return (
			chat.type !== ChatType.user
			&& SyncCall.#isSettingEnabled('syncPrimaryCallEnabled')
			&& SyncCall.#getStarter() !== null
		);
	}

	/**
	 * The SDK opens the tab of the caller before it awaits anything, and a browser allows that only inside
	 * the click that asked for it: call this right in the handler of the click, with nothing awaited before it.
	 */
	static start(chat: ImModelChat): void
	{
		const startCall = SyncCall.#getStarter();
		if (startCall === null)
		{
			SyncCall.#notifyStartError();

			return;
		}

		void startCall(SyncCall.#getTarget(chat)).catch((error: { reasonSentToTab?: unknown } | null | undefined) => {
			// The call tab was asked to show the reason itself: a toast would be a second message
			if (error?.reasonSentToTab === true)
			{
				return;
			}

			SyncCall.#notifyStartError();
		});
	}

	static #isSettingEnabled(name: string): boolean
	{
		return Extension.getSettings(EXTENSION_NAME).get(name, false) === true;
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

	static #getTarget(chat: ImModelChat): SyncCallTarget
	{
		if (chat.type === ChatType.user)
		{
			return { type: 'user', userId: chat.dialogId };
		}

		return { type: 'chat', chatId: chat.chatId };
	}

	static #notifyStartError(): void
	{
		NotificationCenter.notify({
			content: Loc.getMessage('CALL_CONTENT_CHAT_HEADER_CALL_MENU_SYNC_START_ERROR') ?? '',
		});
	}
}
