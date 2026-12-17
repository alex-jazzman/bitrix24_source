import { type Store } from 'ui.vue3.vuex';

import { Core } from 'im.v2.application.core';
import { callBatch, runAction } from 'im.v2.lib.rest';
import { UserManager } from 'im.v2.lib.user';
import { Logger } from 'im.v2.lib.logger';
import { RestMethod, ErrorCode } from 'im.v2.const';
import { CopilotManager } from 'im.v2.lib.copilot';
import { Analytics } from 'im.v2.lib.analytics';
import { TariffManager } from 'im.v2.lib.feature';
import { Notifier } from 'im.v2.lib.notifier';

import { type ImModelChat, type ImModelMessage } from 'im.v2.model';
import {
	type RawMessage,
	type RawCommentInfo,
	type RawStickerMessage,
} from 'im.v2.provider.service.types';

import { type MessageTailQuery, type PaginationRestResult } from '../types/message';
import { BasePageManager } from './pages/base-page-manager';
import { HistoryPageManager } from './pages/history-page-manager';
import { UnreadPageManager } from './pages/unread-page-manager';

export class LoadService
{
	static MESSAGE_REQUEST_LIMIT = 25;

	#store: Store;
	#chatId: number;
	#userManager: UserManager;

	#historyPageManager: HistoryPageManager;
	#unreadPageManager: UnreadPageManager;
	#isLoading: boolean = false;
	#contextLoadsInFlight: number = 0;

	constructor(chatId: number)
	{
		this.#store = Core.getStore();
		this.#userManager = new UserManager();

		this.#chatId = chatId;
		this.#historyPageManager = new HistoryPageManager(chatId);
		this.#unreadPageManager = new UnreadPageManager(chatId);
	}

	async loadUnread(): Promise
	{
		return this.#loadDirection(this.#unreadPageManager);
	}

	async loadHistory(): Promise
	{
		return this.#loadDirection(this.#historyPageManager);
	}

	async #loadDirection(pageManager: BasePageManager): Promise
	{
		if (this.#isLoading || !pageManager.hasMorePages())
		{
			return Promise.resolve(false);
		}

		if (pageManager.hasPreparedPage())
		{
			return Promise.resolve(false);
		}

		Logger.warn(`MessageService: ${pageManager.getLogName()}`);
		const lastId = pageManager.getRequestLastId();
		if (!lastId)
		{
			Logger.warn(`MessageService: no message to continue from, cant ${pageManager.getLogName()}`);

			return Promise.resolve(false);
		}

		this.#isLoading = true;
		let loadToken = null;
		try
		{
			loadToken = await this.#store.dispatch('messages/beginRecentGenerationLoad');
			const query: MessageTailQuery = {
				chatId: this.#chatId,
				filter: { lastId },
				order: pageManager.getOrder(),
				limit: LoadService.MESSAGE_REQUEST_LIMIT,
			};
			const result: PaginationRestResult = await runAction(RestMethod.imV2ChatMessageTail, { data: query })
				.catch((error) => {
					console.error(`MessageService: ${pageManager.getLogName()} error:`, error);
					throw error;
				});
			Logger.warn(`MessageService: ${pageManager.getLogName()} result`, result);
			const rawData = pageManager.getRawData(result);
			if (result.messages.length === 0)
			{
				await this.#updateModels(pageManager.getFieldsForEmptyAnswer(rawData, lastId), loadToken);

				return Promise.resolve();
			}
			pageManager.storePage(result, lastId);
			await this.#updateModels({ ...rawData, hasNextPage: null, hasPrevPage: null }, loadToken);

			return Promise.resolve();
		}
		finally
		{
			this.#isLoading = this.#contextLoadsInFlight > 0;
			await this.#store.dispatch('messages/endRecentGenerationLoad', loadToken);
		}
	}

	hasPreparedHistoryMessages(): boolean
	{
		return this.#historyPageManager.hasPreparedPage();
	}

	drawPreparedHistoryMessages(): Promise
	{
		return this.#historyPageManager.drawPreparedPage();
	}

	hasPreparedUnreadMessages(): boolean
	{
		return this.#unreadPageManager.hasPreparedPage();
	}

	drawPreparedUnreadMessages(): Promise
	{
		return this.#unreadPageManager.drawPreparedPage();
	}

	clearPreparedMessages(lastId: ?number): void
	{
		this.#historyPageManager.keepMessagesAboveBorder(lastId);
		this.#unreadPageManager.keepMessagesAboveBorder(lastId);
	}

	async loadFirstPage(): Promise
	{
		Logger.warn('MessageService: loadFirstPage for: ', this.#chatId);
		this.#isLoading = true;
		let loadToken = null;
		try
		{
			loadToken = await this.#store.dispatch('messages/beginRecentGenerationLoad');
			const payload = {
				data: {
					chatId: this.#chatId,
					limit: LoadService.MESSAGE_REQUEST_LIMIT,
					order: { id: 'ASC' },
				},
			};
			const restResult = await runAction(RestMethod.imV2ChatMessageTail, payload)
				.catch(([error]) => {
					console.error('MessageService: loadFirstPage error:', error);
					throw error;
				});
			Logger.warn('MessageService: loadFirstPage result', restResult);
			await this.#handleLoadedMessages(restResult, loadToken);
			await this.#store.dispatch('chats/update', {
				dialogId: this.#getDialog().dialogId,
				fields: {
					hasPrevPage: false,
					hasNextPage: restResult.hasNextPage,
				},
			});
		}
		finally
		{
			this.#isLoading = this.#contextLoadsInFlight > 0;
			await this.#store.dispatch('messages/endRecentGenerationLoad', loadToken);
		}
	}

	async loadContext(messageId: number, options: { isActual?: () => boolean } = {}): Promise
	{
		const { isActual = () => true } = options;
		this.#contextLoadsInFlight++;
		const query = {
			[RestMethod.imV2ChatMessageGetContext]: {
				id: messageId,
				range: LoadService.MESSAGE_REQUEST_LIMIT,
			},
			[RestMethod.imV2ChatMessageRead]: {
				chatId: this.#chatId,
				ids: [messageId],
			},
		};
		Logger.warn('MessageService: loadContext for: ', messageId);
		this.#isLoading = true;

		let loadToken = null;
		try
		{
			loadToken = await this.#store.dispatch('messages/beginRecentGenerationLoad');

			return await callBatch(query)
				.then((data) => {
					Logger.warn('MessageService: loadContext result', data);
					if (!isActual())
					{
						Logger.warn('MessageService: loadContext for', messageId, 'is not wanted any more');

						return null;
					}

					return this.#handleLoadedMessages(data[RestMethod.imV2ChatMessageGetContext], loadToken);
				})
				.catch((error) => {
					this.#sendAnalytics(error);
					console.error('MessageService: loadContext error:', error);
					if (error.code === ErrorCode.message.accessDeniedByTariff)
					{
						const { dialogId } = this.#getDialog();
						Analytics.getInstance().historyLimit.onGoToContextLimitExceeded({ dialogId });
						TariffManager.chatHistory.openFeatureSlider();

						return;
					}
					Notifier.message.handleLoadContextError(error);
				});
		}
		finally
		{
			this.#contextLoadsInFlight--;
			this.#isLoading = this.#contextLoadsInFlight > 0;
			await this.#store.dispatch('messages/endRecentGenerationLoad', loadToken);
		}
	}

	async loadContextByChatId(chatId: number): Promise<number>
	{
		let loadToken = null;
		try
		{
			loadToken = await this.#store.dispatch('messages/beginRecentGenerationLoad');
			const queryParams = {
				data: { commentChatId: chatId },
			};
			const result = await runAction(RestMethod.imV2ChatMessageGetContext, queryParams)
				.catch(([error]) => {
					console.error('MessageService: loadContextByChatId error:', error);
					throw error;
				});
			const commentInfo: RawCommentInfo[] = result.commentInfo;
			const targetCommentInfo: ?RawCommentInfo = commentInfo.find((item) => {
				return item.chatId === chatId;
			});
			const targetMessageId = targetCommentInfo?.messageId;
			Logger.warn('MessageService: loadContextByChatId result', result);
			await this.#handleLoadedMessages(result, loadToken);

			return targetMessageId;
		}
		finally
		{
			await this.#store.dispatch('messages/endRecentGenerationLoad', loadToken);
		}
	}

	reloadMessageList(): void
	{
		Logger.warn('MessageService: loadChatOnExit for: ', this.#chatId);
		let targetMessageId = 0;
		if (this.#getDialog().chatId <= 0)
		{
			return;
		}

		if (this.#getDialog().markedId)
		{
			targetMessageId = this.#getDialog().markedId;
		}
		else if (this.#getDialog().savedPositionMessageId)
		{
			targetMessageId = this.#getDialog().savedPositionMessageId;
		}

		const wasInitedBefore = this.#getDialog().inited;
		this.#setDialogInited(false);
		if (targetMessageId)
		{
			void this.loadContext(targetMessageId)
				.finally(() => {
					this.#setDialogInited(true, wasInitedBefore);
				});

			// one load and no more: with both of them under way the list keeps whichever answer came last,
			// and the piece around the message the user stopped on loses to the first page as often as not
			return;
		}

		void this.loadInitialMessages()
			.finally(() => {
				this.#setDialogInited(true, wasInitedBefore);
			});
	}

	async loadInitialMessages(): Promise
	{
		Logger.warn('MessageService: loadInitialMessages for: ', this.#chatId);
		this.#isLoading = true;
		let loadToken = null;
		try
		{
			loadToken = await this.#store.dispatch('messages/beginRecentGenerationLoad');
			const payload = {
				data: {
					chatId: this.#chatId,
					limit: LoadService.MESSAGE_REQUEST_LIMIT,
				},
			};
			const restResult = await runAction(RestMethod.imV2ChatMessageList, payload)
				.catch(([error]) => {
					console.error('MessageService: loadInitialMessages error:', error);
					throw error;
				});
			Logger.warn('MessageService: loadInitialMessages result', restResult);
			restResult.messages = this.#prepareInitialMessages(restResult.messages);
			await this.#handleLoadedMessages(restResult, loadToken);

			return Promise.resolve();
		}
		finally
		{
			this.#isLoading = this.#contextLoadsInFlight > 0;
			await this.#store.dispatch('messages/endRecentGenerationLoad', loadToken);
		}
	}

	#prepareInitialMessages(rawMessages: RawMessage[]): RawMessage[]
	{
		if (rawMessages.length === 0)
		{
			return rawMessages;
		}

		const lastMessageId = this.#getDialog().lastMessageId;
		const newMaxId = Math.max(...rawMessages.map((message) => message.id));
		if (newMaxId >= lastMessageId)
		{
			return rawMessages;
		}

		const messagesCollection: ImModelMessage[] = this.#store.getters['messages/getByChatId'](this.#chatId);
		const additionalMessages = messagesCollection.filter((message) => {
			return message.id > newMaxId;
		});
		Logger.warn('MessageService: loadInitialMessages: local id is higher than server one', additionalMessages);

		return [...rawMessages, ...additionalMessages];
	}

	isLoading(): boolean
	{
		return this.#isLoading;
	}

	async #handleLoadedMessages(restResult, loadToken: Object): Promise
	{
		// The check at drawing time does not catch this: the message the page continues from often lands
		// inside the new window too, so a page fetched for the window that is going away is dropped here
		this.#historyPageManager.forgetPreparedPage();
		this.#unreadPageManager.forgetPreparedPage();

		const { messages, additionalMessages } = restResult;
		await this.#updateModels(restResult, loadToken);

		return this.#store.dispatch('messages/setChatCollection', {
			messages: this.#getAcceptedMessages(messages),
			clearCollection: true,
			preservePreviewEvidence: true,
			previewEvidenceMessageIds: this.#getAcceptedMessages(additionalMessages ?? [])
				.map((message) => message.id),
		});
	}

	#getAcceptedMessages(messages: RawMessage[]): ImModelMessage[]
	{
		return messages.map((message) => this.#store.getters['messages/getById'](message.id)).filter(Boolean);
	}

	async #updateModels(rawData: PaginationRestResult, loadToken: Object): Promise
	{
		const {
			files,
			users,
			usersShort,
			reactions,
			hasPrevPage,
			hasNextPage,
			additionalMessages,
			commentInfo,
			copilot,
			tariffRestrictions,
			stickers,
			messages,
		} = rawData;
		await Promise.all([...messages, ...(additionalMessages ?? [])].map((message) => this.#store.dispatch(
			'messages/applyRecentGenerationSnapshot',
			{ message, block: message.block, source: 'rest', loadToken, addToChatCollection: false },
		)));

		const dialogPromise = this.#store.dispatch('chats/update', {
			dialogId: this.#getDialog().dialogId,
			fields: {
				hasPrevPage,
				hasNextPage,
				tariffRestrictions,
			},
		});
		const usersPromise = Promise.all([
			this.#userManager.setUsersToModel(users),
			this.#userManager.addUsersToModel(usersShort),
		]);
		const filesPromise = this.#store.dispatch('files/set', files);
		const reactionsPromise = this.#store.dispatch('messages/reactions/set', reactions);
		const commentInfoPromise = this.#store.dispatch('messages/comments/set', commentInfo);
		const copilotManager = new CopilotManager();
		const copilotPromise = copilotManager.handleChatLoadResponse(copilot);

		const stickersPromise = Promise.all([
			this.#store.dispatch('stickers/messages/set', this.#getStickerMessages(rawData)),
			this.#store.dispatch('stickers/set', stickers),
		]);

		return Promise.all([
			dialogPromise,
			filesPromise,
			usersPromise,
			reactionsPromise,
			commentInfoPromise,
			copilotPromise,
			stickersPromise,
		]);
	}

	#setDialogInited(flag: boolean, wasInitedBefore: boolean = true)
	{
		const fields = {
			inited: flag,
			loading: !flag,
		};
		if (flag === true && !wasInitedBefore)
		{
			delete fields.inited;
		}

		this.#store.dispatch('chats/update', {
			dialogId: this.#getDialog().dialogId,
			fields,
		});
	}

	#getDialog(): ImModelChat
	{
		return this.#store.getters['chats/getByChatId'](this.#chatId);
	}

	#sendAnalytics(error)
	{
		if (error.code !== ErrorCode.message.notFound)
		{
			return;
		}

		const chat = this.#getDialog();
		const dialogId = chat.dialogId;
		Analytics.getInstance().messageDelete.onNotFoundNotification({ dialogId });
	}

	#getStickerMessages(rawData: PaginationRestResult): RawStickerMessage[]
	{
		const stickerMessages = [];
		rawData.messages.forEach((message) => {
			const isSticker = Boolean(message.params?.STICKER_PARAMS);
			if (!isSticker)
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
}
