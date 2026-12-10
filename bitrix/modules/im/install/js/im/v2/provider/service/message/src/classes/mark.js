import { type Store } from 'ui.vue3.vuex';
import { type RestClient } from 'rest.client';

import { Core } from 'im.v2.application.core';
import { ErrorCode, RestMethod } from 'im.v2.const';
import { ThreadManager } from 'im.v2.lib.channel';
import { Logger } from 'im.v2.lib.logger';
import { extractRestErrorCode, Notifier } from 'im.v2.lib.notifier';

// Both refusals mean the same for the user: the chat cannot be marked. The server tells them apart
// because access to the message and a relation in the chat are not the same thing in an open channel
// (CONTRACT-UNREAD-01).
const AccessErrorCodes = new Set([ErrorCode.chat.accessDenied, ErrorCode.chat.readUserNotInChat]);

export class MarkService
{
	#chatId: number;
	#store: Store;
	#restClient: RestClient;

	constructor(chatId: number)
	{
		this.#chatId = chatId;
		this.#store = Core.getStore();
		this.#restClient = Core.getRestClient();
	}

	markMessage(messageId: number): void
	{
		Logger.warn('MessageService: markMessage', messageId);
		const { dialogId } = this.#store.getters['chats/getByChatId'](this.#chatId);
		void this.#store.dispatch('chats/update', {
			dialogId,
			fields: { markedId: messageId },
		});
		this.#restClient.callMethod(RestMethod.imV2ChatMessageMark, {
			dialogId,
			id: messageId,
		}).catch((result: RestResult) => {
			console.error('MessageService: error marking message', result.error());
		});
	}

	/**
	 * The read-later gesture of a chat without a recent row (AC-029). `markMessage` writes `markedId`
	 * through recent, which a thread has no row for, and a recent mark creates no unread anyway - while
	 * the thread plate needs exactly an unread to show its indicator. `markedId` of a thread therefore
	 * stays zero, and the indicator of the feed is drawn from `localMarkedId` - the mark the client
	 * keeps itself (CONTRACT-UNREAD-01). It is written before the server answers, so the plate appears
	 * on the gesture, and taken back if the chat turns out to be refused.
	 */
	unreadFromMessage(messageId: number): void
	{
		Logger.warn('MessageService: unreadFromMessage', messageId);
		const { dialogId, localMarkedId } = this.#store.getters['chats/getByChatId'](this.#chatId);
		this.#setLocalMark(dialogId, messageId);

		this.#restClient.callMethod(RestMethod.imV2ChatMessageUnread, { id: messageId })
			.catch((result: RestResult) => {
				console.error('MessageService: error marking message unread', result.error());
				this.#setLocalMark(dialogId, localMarkedId);
				this.#notifyUnreadError(result);
			});
	}

	#setLocalMark(dialogId: string, markedId: number): void
	{
		// remembered as well, so a reload of the page finds the mark where the user left it
		ThreadManager.rememberLocalMark(dialogId, markedId);
		void this.#store.dispatch('chats/update', {
			dialogId,
			fields: { localMarkedId: markedId },
		});
	}

	#notifyUnreadError(result: RestResult): void
	{
		// through the reader of the notifier: a transport failure answers with no `ex` at all, and reading
		// it by hand would replace the refusal with an exception thrown inside this very `catch`
		if (AccessErrorCodes.has(extractRestErrorCode(result.error())))
		{
			Notifier.chat.onAccessDeniedError();

			return;
		}

		Notifier.onDefaultError();
	}
}
