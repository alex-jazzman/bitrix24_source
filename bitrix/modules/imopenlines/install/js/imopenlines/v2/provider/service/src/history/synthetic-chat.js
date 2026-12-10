import { Type } from 'main.core';
import { type Store } from 'ui.vue3.vuex';

import { Core } from 'im.v2.application.core';
import { UserRole } from 'im.v2.const';
import { Utils } from 'im.v2.lib.utils';
import {
	type RawChat,
	type RawMessage,
	type RawPin,
	type RawReaction,
} from 'im.v2.provider.service.types';

import { type LinesHistoryPageRestResult, type LinesHistoryRestResult } from './types';

// The session slice is rendered as a synthetic chat duplicate, so the store models of the
// live chat are never touched: chat and message ids of the payload are shifted by this
// offset before dispatching, and the whole duplicate is deleted when the window closes.
// The split holds as long as real chat and message ids stay below the offset.
const SYNTHETIC_ID_OFFSET = 10 ** 12;

// Owns the synthetic identity of one session window: id mapping of the rest payload
// and the cleanup of everything the mapping has put into the store.
export class SyntheticChat
{
	#store: Store;
	#chatId: number;
	#dialogId: string;
	#loadedMessageIds: Set<number> = new Set();

	constructor(sessionId: number)
	{
		this.#store = Core.getStore();
		// Derived from the session, so two windows of one session would share the message
		// collection. Unreachable for now: SliderManager does not open a second slider
		// with the same url.
		this.#chatId = SYNTHETIC_ID_OFFSET + sessionId;
		// A UUID makes `im` treat the chat as a local demo one (DemoChatBuilder.isDemoDialogId):
		// PullWatchManager skips the subscription, so no extendPullWatch request is sent for
		// the synthetic dialogId.
		this.#dialogId = Utils.text.getUuidV4();
	}

	getChatId(): number
	{
		return this.#chatId;
	}

	getDialogId(): string
	{
		return this.#dialogId;
	}

	toRealId(id: number): number
	{
		return id > SYNTHETIC_ID_OFFSET ? id - SYNTHETIC_ID_OFFSET : id;
	}

	makeResult(restResult: LinesHistoryRestResult): LinesHistoryRestResult
	{
		const messages = (restResult.messages ?? []).map((message) => this.#makeMessage(message));
		const lastMessageId = messages.length > 0 ? messages[messages.length - 1].id : 0;
		const pins = (restResult.pins ?? []).map((pin) => this.#makePin(pin));
		const pinnedMessages = pins.map((pin) => pin.message).filter(Boolean);

		return {
			...restResult,
			chat: this.#makeChat(restResult.chat, lastMessageId),
			messages,
			additionalMessages: [
				...(restResult.additionalMessages ?? []).map((message) => this.#makeMessage(message)),
				...pinnedMessages,
			],
			pins,
			reactions: this.#makeReactions(restResult.reactions),
			hasPrevPage: false,
			hasNextPage: false,
		};
	}

	makePage(restResult: LinesHistoryPageRestResult): LinesHistoryPageRestResult
	{
		return {
			...restResult,
			messages: (restResult.messages ?? []).map((message) => this.#makeMessage(message)),
			additionalMessages: (restResult.additionalMessages ?? []).map((message) => this.#makeMessage(message)),
			reactions: this.#makeReactions(restResult.reactions),
		};
	}

	// Deletes the synthetic duplicate from the store.
	// Users, files and sticker packs are left as is on purpose: they carry real ids
	// shared with the live chat under the slider, deleting them would break the main window.
	async unload(): Promise<void>
	{
		const pinnedMessages = this.#store.getters['messages/pin/getPinned'](this.#chatId);
		await Promise.all(pinnedMessages.map((message) => {
			return this.#store.dispatch('messages/pin/delete', { chatId: this.#chatId, messageId: message.id });
		}));

		const messageIds = new Set([
			...this.#loadedMessageIds,
			...this.#store.getters['messages/getByChatId'](this.#chatId).map((message) => message.id),
		]);
		await Promise.all([...messageIds].flatMap((id) => [
			this.#store.dispatch('messages/delete', { id }),
			this.#store.dispatch('messages/reactions/delete', { messageId: id }),
			this.#store.dispatch('stickers/messages/delete', { messageId: id }),
		]));
		this.#loadedMessageIds.clear();

		await this.#store.dispatch('chats/delete', { dialogId: this.#dialogId });
	}

	#toSyntheticId(id: number): number
	{
		return id > 0 ? SYNTHETIC_ID_OFFSET + id : id;
	}

	// A normal chat entry for the components, but under synthetic ids and in the state
	// of a read-only fully read chat: guest role, no unread, no native pagination.
	// The guest role also switches off the read path in ChatDialog, so no read request
	// with synthetic message ids is sent.
	// `lastId` is the read cursor (mapped to `lastReadId` by the chats model): pointing it
	// at the newest message is what marks the whole window as read.
	#makeChat(chat: RawChat, lastMessageId: number): RawChat
	{
		return {
			...chat,
			id: this.#chatId,
			dialogId: this.#dialogId,
			role: UserRole.guest,
			markedId: 0,
			lastId: lastMessageId,
			lastMessageId,
			textFieldEnabled: false,
		};
	}

	#makeMessage(message: RawMessage): RawMessage
	{
		const synthetic = {
			...message,
			id: this.#toSyntheticId(message.id),
			chat_id: this.#chatId,
			chatId: this.#chatId,
		};

		if (Type.isPlainObject(message.params))
		{
			synthetic.params = this.#makeParams(message.params);
		}

		if (message.replyId)
		{
			synthetic.replyId = this.#toSyntheticId(Number(message.replyId));
		}

		this.#loadedMessageIds.add(synthetic.id);

		return synthetic;
	}

	// The rest payload carries message params under the server-side key (REPLY_ID);
	// the camelCase variant is handled as well in case the payload was already normalized.
	#makeParams(params: { [key: string]: string | number }): { [key: string]: string | number }
	{
		const synthetic = { ...params };
		['REPLY_ID', 'replyId'].forEach((key) => {
			if (synthetic[key])
			{
				synthetic[key] = this.#toSyntheticId(Number(synthetic[key]));
			}
		});

		return synthetic;
	}

	#makePin(pin: RawPin): RawPin
	{
		return {
			...pin,
			chatId: this.#chatId,
			messageId: this.#toSyntheticId(pin.messageId),
			message: Type.isPlainObject(pin.message) ? this.#makeMessage(pin.message) : pin.message,
		};
	}

	#makeReactions(reactions: ?RawReaction[]): RawReaction[]
	{
		return (reactions ?? []).map((reaction) => {
			return { ...reaction, messageId: this.#toSyntheticId(reaction.messageId) };
		});
	}
}
