import { type Store } from 'ui.vue3.vuex';

import { type RestClient } from 'rest.client';

import { Core } from 'im.v2.application.core';
import { RestMethod } from 'im.v2.const';
import { Logger } from 'im.v2.lib.logger';
import { Notifier } from 'im.v2.lib.notifier';
import { runAction } from 'im.v2.lib.rest';
import {
	type RawFile,
	type RawMessage,
	type RawPin,
	type RawUser,
} from 'im.v2.provider.service.types';

type PinTailRestResult = {
	pins?: RawPin[],
	additionalMessages?: RawMessage[],
	users?: RawUser[],
	files?: RawFile[],
	hasNextPage?: boolean
};

// A page is asked for at the ceiling the server accepts (BaseController::MAX_LIMIT); a larger value
// is silently replaced by the default of 50 and would only make the chain longer.
const TAIL_PAGE_LIMIT = 200;
// The chain is bounded: a chat that gathered more than this many pages of pins is read no further,
// and the set stays marked as truncated instead of the reading running beside the chat unbounded.
const TAIL_MAX_PAGES = 10;

// One chain per chat and never two: the panel asks for the rest of the set while the reading of the
// chat load may still be running, and a second chain would walk the same pages over again. The
// service is made anew by every caller, so the chats being read are kept beside the instances.
const chatsBeingRead: Set<number> = new Set();

export class PinService
{
	#store: Store;
	#restClient: RestClient;

	constructor()
	{
		this.#store = Core.getStore();
		this.#restClient = Core.getRestClient();
	}

	pinMessage(chatId: number, messageId: number): Promise<boolean>
	{
		Logger.warn(`Dialog: PinManager: pin message ${messageId}`);
		const payload = {
			chatId,
			messageId,
		};
		void this.#store.dispatch('messages/pin/add', payload);

		return this.#restClient.callMethod(RestMethod.imV2ChatMessagePin, { id: messageId })
			.then(() => true)
			.catch((result: RestResult) => {
				this.#handlePinError(chatId, messageId, result);

				return false;
			});
	}

	unpinMessage(chatId: number, messageId: number): Promise<boolean>
	{
		Logger.warn(`Dialog: PinManager: unpin message ${messageId}`);
		const payload = {
			chatId,
			messageId,
		};
		void this.#store.dispatch('messages/pin/delete', payload);

		return this.#restClient.callMethod(RestMethod.imV2ChatMessageUnpin, { id: messageId })
			.then(() => true)
			.catch(() => {
				this.#handleUnpinError(chatId, messageId);

				return false;
			});
	}

	/**
	 * Only common pins are read this way. A personal set always arrives whole: its ceiling is twenty
	 * marks per chat against the fifty a block carries, so the server never raises the flag of a next
	 * page over it.
	 */
	loadPinsTail(chatId: number, dialogId: string, lastMessageId: ?number): Promise<void>
	{
		return this.#runTail(chatId, dialogId, lastMessageId);
	}

	/**
	 * The rest of a set the first reading did not reach the end of. The reading belongs to the chat on
	 * screen and stops the moment another one is opened, so a set left truncated that way is read to
	 * the end from the two surfaces that need the whole of it: the chat being shown and the panel of
	 * its pins being opened.
	 */
	resumePinsTail(chatId: number, dialogId: string): Promise<void>
	{
		if (this.#isPinsSetComplete(chatId))
		{
			return Promise.resolve();
		}

		return this.#runTail(chatId, dialogId, this.#lastReadPinId(chatId));
	}

	#runTail(chatId: number, dialogId: string, lastMessageId: ?number): Promise<void>
	{
		if (chatsBeingRead.has(chatId))
		{
			return Promise.resolve();
		}

		chatsBeingRead.add(chatId);

		return this.#readTail(chatId, dialogId, lastMessageId).finally(() => {
			chatsBeingRead.delete(chatId);
		});
	}

	/**
	 * The reading stops at the cursor, at the bound of pages, or with the chat. Only the last page of
	 * the set clears the flag of completeness; every other way out leaves it standing, so a set that
	 * was not read to the end stays truncated and the surfaces over it count nothing.
	 */
	async #readTail(chatId: number, dialogId: string, lastMessageId: ?number): Promise<void>
	{
		Logger.warn(`MessageService: PinService: read pins tail of ${dialogId}`);
		let cursor = lastMessageId;
		let pagesRead = 0;

		while (cursor > 0)
		{
			// Asked before the request and not after it: the reading belongs to the chat on screen, so
			// another chat opened by now takes the next page off the wire altogether.
			if (!this.#isChatOpened(dialogId))
			{
				this.#logStopByChat(dialogId);

				return;
			}

			// Sequential paging: a request is cursored by the last record of the previous answer.
			// eslint-disable-next-line no-await-in-loop
			const page: ?PinTailRestResult = await this.#readTailPage(dialogId, cursor);
			if (!page)
			{
				return;
			}

			// The chat was left while the request was in flight: a page that belongs to a chat nobody
			// is looking at is dropped whole, and neither its records nor its messages, users and files
			// reach the store.
			if (!this.#isChatOpened(dialogId))
			{
				this.#logStopByChat(dialogId);

				return;
			}

			const records = page.pins ?? [];
			this.#storeAdditionalData(page);
			// The whole page lands in one write: a record at a time searches the growing collection
			// once per record, which costs the square of the set.
			void this.#store.dispatch('messages/pin/addMany', {
				chatId,
				messageIds: records.map((pin: RawPin) => pin.messageId),
			});
			pagesRead++;

			// The last page of the set: this is the one and only way out that makes the set whole.
			if (page.hasNextPage !== true)
			{
				void this.#store.dispatch('messages/pin/setPinsPaging', { chatId, hasNextPage: false });

				return;
			}

			const nextCursor = records[records.length - 1]?.messageId ?? null;
			// An answer that did not move the cursor would be asked for again, so the reading stops -
			// and the set stays marked as truncated, because it is.
			if (nextCursor === null || nextCursor >= cursor)
			{
				Logger.warn(
					`MessageService: PinService: pins tail of ${dialogId} stopped at ${cursor} - the answer`
					+ ' did not move the cursor, the set stays truncated',
				);

				return;
			}

			if (pagesRead >= TAIL_MAX_PAGES)
			{
				Logger.warn(
					`MessageService: PinService: pins tail of ${dialogId} stopped at the bound of`
					+ ` ${TAIL_MAX_PAGES} pages, the set stays truncated`,
				);

				return;
			}

			cursor = nextCursor;
		}
	}

	#logStopByChat(dialogId: string): void
	{
		Logger.warn(
			`MessageService: PinService: ${dialogId} is not the chat on screen, pins tail stopped, the`
			+ ' set stays truncated until the chat is shown again or the panel of its pins is opened',
		);
	}

	#readTailPage(dialogId: string, lastMessageId: number): Promise<?PinTailRestResult>
	{
		// The search of the list is local, so paging goes without a search filter.
		const query = {
			dialogId,
			filter: { lastId: lastMessageId },
			order: { id: 'DESC' },
			limit: TAIL_PAGE_LIMIT,
		};

		return runAction(RestMethod.imV2ChatPinTail, { data: query })
			.catch((error) => {
				console.error('MessageService: PinService: error reading pins tail', error);

				return null;
			});
	}

	// The reading is nothing the user waits for, so it belongs only to the chat that is on screen.
	#isChatOpened(dialogId: string): boolean
	{
		return this.#store.getters['application/isChatOpen'](dialogId);
	}

	#isPinsSetComplete(chatId: number): boolean
	{
		return this.#store.getters['messages/pin/isPinsSetComplete'](chatId);
	}

	// The collection keeps the order of the server (messageId DESC), so the record to go on from is
	// the last one of it.
	#lastReadPinId(chatId: number): ?number
	{
		const pinned = this.#store.getters['messages/pin/getPinned'](chatId);

		return pinned[pinned.length - 1]?.id ?? null;
	}

	#storeAdditionalData(page: PinTailRestResult): void
	{
		void this.#store.dispatch('messages/store', page.additionalMessages ?? []);
		void this.#store.dispatch('users/set', page.users ?? []);
		void this.#store.dispatch('files/set', page.files ?? []);
	}

	#handlePinError(chatId: number, messageId: number, result: RestResult): void
	{
		void this.#store.dispatch('messages/pin/delete', { chatId, messageId });
		Notifier.chat.handleMessagePinError(result.error(), {
			retry: () => {
				void this.pinMessage(chatId, messageId);
			},
		});
	}

	#handleUnpinError(chatId: number, messageId: number): void
	{
		void this.#store.dispatch('messages/pin/add', { chatId, messageId });
		Notifier.chat.handleMessageUnpinError({
			retry: () => {
				void this.unpinMessage(chatId, messageId);
			},
		});
	}
}
