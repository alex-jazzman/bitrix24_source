import { Type } from 'main.core';
import { type Store } from 'ui.vue3.vuex';

import { Core } from 'im.v2.application.core';
import { Logger } from 'im.v2.lib.logger';
import { runAction } from 'im.v2.lib.rest';
import { ChatDataExtractor } from 'im.v2.provider.service.chat';
import { type RawMessage, type RawStickerMessage } from 'im.v2.provider.service.types';

import { RestMethod } from 'imopenlines.v2.const';

import { SyntheticChat } from './synthetic-chat';
import {
	type HistoryLoadResult,
	type HistorySessionBlock,
	type LinesHistoryPageRestResult,
	type LinesHistoryRestResult,
	type LinesHistorySessionRest,
} from './types';

export type { HistoryLoadResult, HistorySessionBlock } from './types';

const PAGE_MESSAGE_LIMIT = 25;

export class HistoryLoadService
{
	#store: Store;
	#sessionId: number = 0;
	#syntheticChat: ?SyntheticChat = null;
	#isLoading: boolean = false;

	constructor()
	{
		this.#store = Core.getStore();
	}

	async load(historyId: string): Promise<?HistoryLoadResult>
	{
		const sessionId = this.#extractSessionId(historyId);
		if (!sessionId)
		{
			Logger.error(`LinesHistory: can not extract sessionId from "${historyId}"`);

			return null;
		}

		const restResult: ?LinesHistoryRestResult = await this.#requestHistory({ sessionId });
		if (!restResult)
		{
			return null;
		}

		this.#sessionId = sessionId;
		this.#syntheticChat = new SyntheticChat(sessionId);

		const extractor = new ChatDataExtractor(this.#syntheticChat.makeResult(restResult));
		await this.#updateModels(extractor);

		return {
			dialogId: this.getDialogId(),
			chatId: this.#syntheticChat.getChatId(),
			sessionBlock: this.#buildSessionBlock(restResult),
			hasMoreHistory: Boolean(restResult.hasPrevPage),
		};
	}

	async loadHistory(): Promise<?boolean>
	{
		if (this.#isLoading || !this.#syntheticChat)
		{
			return false;
		}

		const lastId = this.#store.getters['messages/getFirstId'](this.#syntheticChat.getChatId());
		if (!lastId)
		{
			return false;
		}

		this.#isLoading = true;
		try
		{
			const restResult: ?LinesHistoryPageRestResult = await this.#requestHistory({
				sessionId: this.#sessionId,
				lastId: this.#syntheticChat.toRealId(lastId),
				limit: PAGE_MESSAGE_LIMIT,
			});
			if (!restResult)
			{
				return null;
			}

			await this.#updateMessageModels(this.#syntheticChat.makePage(restResult));

			return Boolean(restResult.hasPrevPage);
		}
		finally
		{
			this.#isLoading = false;
		}
	}

	// Deletes the synthetic duplicate from the store
	async unload(): Promise<void>
	{
		await this.#syntheticChat?.unload();
	}

	getDialogId(): string
	{
		return this.#syntheticChat?.getDialogId() ?? '';
	}

	async #requestHistory(data: Object): Promise<?Object>
	{
		try
		{
			return await runAction(RestMethod.linesV2SessionGetHistory, { data });
		}
		catch (error)
		{
			const [restError] = Array.isArray(error) ? error : [error];
			Logger.error('LinesHistory: error loading session history', restError, data);

			return null;
		}
	}

	#extractSessionId(historyId: string): number
	{
		if (!Type.isStringFilled(historyId))
		{
			return 0;
		}

		const [type, id] = historyId.split('|');
		const rawId = Type.isUndefined(id) ? type : id;

		return Number.parseInt(rawId, 10) || 0;
	}

	async #updateModels(extractor: ChatDataExtractor): Promise<void>
	{
		await Promise.all([
			this.#store.dispatch('chats/set', extractor.getChats()),
			this.#store.dispatch('files/set', extractor.getFiles()),
			this.#store.dispatch('users/set', extractor.getUsers()),
			this.#store.dispatch('messages/setChatCollection', {
				messages: extractor.getMessages(),
				clearCollection: true,
			}),
			this.#store.dispatch('messages/store', extractor.getMessagesToStore()),
			this.#store.dispatch('messages/pin/setPinned', {
				chatId: extractor.getChatId(),
				pinnedMessages: extractor.getPinnedMessageIds(),
			}),
			this.#store.dispatch('messages/reactions/set', extractor.getReactions()),
			this.#store.dispatch('stickers/messages/set', extractor.getStickerMessages()),
			this.#store.dispatch('stickers/set', extractor.getStickers()),
			this.#store.dispatch('messages/builder/set', extractor.getMessages()),
		]);

		await this.#store.dispatch('chats/update', {
			dialogId: extractor.getDialogId(),
			fields: {
				inited: true,
				loading: false,
			},
		});
	}

	async #updateMessageModels(restResult: LinesHistoryPageRestResult): Promise<void>
	{
		await Promise.all([
			this.#store.dispatch('users/set', restResult.users ?? []),
			this.#store.dispatch('files/set', restResult.files ?? []),
			this.#store.dispatch('messages/reactions/set', restResult.reactions ?? []),
			this.#store.dispatch('stickers/messages/set', this.#getStickerMessages(restResult.messages ?? [])),
			this.#store.dispatch('stickers/set', restResult.stickers ?? []),
			this.#store.dispatch('messages/store', restResult.additionalMessages ?? []),
			this.#store.dispatch('messages/setChatCollection', { messages: restResult.messages ?? [] }),
			this.#store.dispatch('messages/builder/set', restResult.messages ?? []),
		]);
	}

	// Mirrors ChatDataExtractor.getStickerMessages for the older-page payload,
	// which is dispatched without an extractor.
	#getStickerMessages(messages: RawMessage[]): RawStickerMessage[]
	{
		const stickerMessages = [];
		messages.forEach((message) => {
			if (!Type.isPlainObject(message.params) || !message.params.STICKER_PARAMS)
			{
				return;
			}

			stickerMessages.push({
				messageId: message.id,
				...message.params.STICKER_PARAMS,
			});
		});

		return stickerMessages;
	}

	#buildSessionBlock(restResult: LinesHistoryRestResult): HistorySessionBlock
	{
		const session: ?LinesHistorySessionRest = restResult.session;

		return {
			sessionId: session?.sessionId ?? 0,
			canJoin: Boolean(session?.canJoin),
			canVoteAsHead: Boolean(session?.canVoteAsHead),
			sessionVoteHead: session?.sessionVoteHead ?? 0,
			sessionCommentHead: session?.sessionCommentHead ?? '',
			entityId: String(restResult.chat?.entityId ?? ''),
		};
	}
}
