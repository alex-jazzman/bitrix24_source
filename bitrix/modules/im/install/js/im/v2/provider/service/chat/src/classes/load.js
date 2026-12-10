import { Extension, Type } from 'main.core';
import { type Store } from 'ui.vue3.vuex';

import { CallTokenManager } from 'call.lib.call-token-manager';

import { Messenger } from 'im.public';
import { Core } from 'im.v2.application.core';
import { RestMethod, ErrorCode, CopilotGenerationStatus } from 'im.v2.const';
import { CopilotManager } from 'im.v2.lib.copilot';
import { Feature, FeatureManager, TariffManager } from 'im.v2.lib.feature';
import { LayoutManager } from 'im.v2.lib.layout';
import { Notifier } from 'im.v2.lib.notifier';
import { runAction, type RunActionError } from 'im.v2.lib.rest';
import { UserManager } from 'im.v2.lib.user';
import { Utils } from 'im.v2.lib.utils';
import {
	type ImModelChat,
	type ImModelCommentInfo,
	type ImModelCopilotGenerationState,
	type ImModelInputActions,
	type ImModelMessage,
} from 'im.v2.model';
import { MessageService, PinService } from 'im.v2.provider.service.message';

import { type ChatLoadRestResult, type CommentInfoRestResult, type LoadChatOptions } from '../types/chat';
import { ChatDataExtractor } from './chat-data-extractor';

const { callInstalled } = Extension.getSettings('im.v2.lib.call');

type UpdateModelsResult = {
	dialogId: string,
	chatId: number,
};

type ChatActionResult = RunActionError | ChatLoadRestResult;

type CopilotLoadStateSnapshot = {
	dialogId: ?string,
	generationState: ?ImModelCopilotGenerationState,
	inputActions: ImModelInputActions,
};

export class LoadService
{
	#store: Store;

	// static: every component creates its own service instance, but the memory of the asked posts
	// must be app-wide
	static #requestedCommentInfoIds: Set<number> = new Set();

	constructor()
	{
		this.#store = Core.getStore();
	}

	loadChat(dialogId: string, options: LoadChatOptions = {}): Promise
	{
		const params = { dialogId };

		return this.#requestChat(RestMethod.imV2ChatShallowLoad, params, options);
	}

	loadChatByChatId(chatId: number): Promise
	{
		const params = {
			chatId,
			messageLimit: MessageService.getMessageRequestLimit(),
		};

		return this.#requestChat(RestMethod.imV2ChatLoad, params);
	}

	loadChatWithMessages(dialogId: string): Promise
	{
		const params = {
			dialogId,
			messageLimit: MessageService.getMessageRequestLimit(),
		};
		const method = this.getLoadRestMethodName();

		return this.#requestChat(method, params);
	}

	loadCopilotDraftChat(): Promise<{ dialogId: string, chatId: number }>
	{
		return this.#requestChat(RestMethod.imV2CopilotDraftChatGet, {
			messageLimit: MessageService.getMessageRequestLimit(),
		});
	}

	loadChatWithContext(dialogId: string, messageId: number): Promise
	{
		const params = {
			dialogId,
			messageId,
			messageLimit: MessageService.getMessageRequestLimit(),
		};

		return this.#requestChat(RestMethod.imV2ChatLoadInContext, params);
	}

	prepareDialogId(dialogId: string): Promise<string>
	{
		if (!Utils.dialog.isExternalId(dialogId))
		{
			return Promise.resolve(dialogId);
		}

		return runAction(RestMethod.imV2ChatGetDialogId, {
			data: { externalId: dialogId },
		})
			.then((result: {dialogId: string}) => {
				return result.dialogId;
			})
			.catch((error) => {
				console.error('ChatService: Load: error preparing external id', error);
			});
	}

	async loadComments(postId: number): Promise
	{
		const params = {
			postId,
			messageLimit: MessageService.getMessageRequestLimit(),
			autoJoin: true,
			createIfNotExists: true,
		};
		const { chatId } = await this.#requestChat(RestMethod.imV2ChatLoad, params);

		return this.#store.dispatch('messages/comments/set', {
			messageId: postId,
			chatId,
		});
	}

	async loadCommentInfo(channelDialogId: string): Promise
	{
		const dialog: ImModelChat = this.#store.getters['chats/get'](channelDialogId, true);
		const messageIds = this.#getMessageIdsToRefresh(dialog);
		if (messageIds.length === 0)
		{
			return;
		}

		messageIds.forEach((messageId: number) => LoadService.#requestedCommentInfoIds.add(messageId));

		let result: CommentInfoRestResult;
		try
		{
			result = await runAction(RestMethod.imV2ChatMessageCommentInfoList, { data: { messageIds } });
		}
		catch (error)
		{
			// the ids return to the pool: without a second attempt the plates of these posts would stay empty
			messageIds.forEach((messageId: number) => LoadService.#requestedCommentInfoIds.delete(messageId));
			console.error('ChatService: Load: error loading comment info', error);

			return;
		}

		const { commentInfo, usersShort } = result;
		const userManager = new UserManager();

		void this.#store.dispatch('messages/comments/set', commentInfo);
		void userManager.addUsersToModel(usersShort);
	}

	clearChat(dialogId: string): Promise
	{
		const dialog: ImModelChat = this.#store.getters['chats/get'](dialogId, true);
		this.#store.dispatch('messages/clearChatCollection', { chatId: dialog.chatId });
		this.#store.dispatch('chats/update', {
			dialogId,
			fields: { inited: false },
		});
	}

	getLoadRestMethodName(): string
	{
		return RestMethod.imV2ChatLoad;
	}

	updateChatCustomModels(restResult: ChatLoadRestResult): Promise<void>[]
	{
		return [];
	}

	// The server answers with a cell only for a post that really has a discussion, so in the model a
	// post without one looks exactly like a post never asked about. That is why the asked ids are
	// remembered: otherwise every reopening would ask about the same discussion-less posts again.
	//
	// The memory does not cover what the user has in front of them right after the chat opens: the tail
	// of the feed and the surroundings of the message the feed is positioned at. Their metadata is
	// exactly what changes while the chat is left: the tag of the comments is dropped on leaving
	// (PullWatchManager.unsubscribe), so no thread event reaches this chat, and a first reply or a new
	// count of replies would otherwise never show up on the return.
	#getMessageIdsToRefresh(dialog: ImModelChat): number[]
	{
		const messages: ImModelMessage[] = this.#store.getters['messages/getByChatId'](dialog.chatId);
		const pageSize: number = MessageService.getMessageRequestLimit();
		// the feed is ordered oldest first, so its last page is the tail - one page of messages is what
		// the chat itself is loaded with
		const tailFrom = Math.max(messages.length - pageSize, 0);
		// one page around the open position as well: split in halves, because the feed opens with that
		// message at the top of the viewport and is read downwards, but the posts above it are seen too
		const openPositionIndex = this.#getOpenPositionIndex(messages, dialog);
		const halfPage = Math.floor(pageSize / 2);

		return messages
			.filter((message: ImModelMessage, index: number) => {
				if (index >= tailFrom)
				{
					return true;
				}

				if (openPositionIndex >= 0 && Math.abs(index - openPositionIndex) <= halfPage)
				{
					return true;
				}

				if (LoadService.#requestedCommentInfoIds.has(message.id))
				{
					return false;
				}

				const commentInfo: ImModelCommentInfo = this.#store.getters['messages/comments/getByMessageId'](
					message.id,
				);

				return commentInfo.chatId === 0;
			})
			.map((message: ImModelMessage) => message.id);
	}

	#getOpenPositionIndex(messages: ImModelMessage[], dialog: ImModelChat): number
	{
		const openPositionMessageId = this.#getOpenPositionMessageId(dialog);
		if (openPositionMessageId === 0)
		{
			return -1;
		}

		return messages.findIndex((message: ImModelMessage) => message.id === openPositionMessageId);
	}

	// Where the feed stands right after a loaded chat is reopened, resolved in the order the chat itself
	// resolves it (ChatDialog.scrollOnStart, MessageService.reloadMessageList): a mark set by the user,
	// then the position saved on leaving, then the last read message. chats/getInitialMessageId answers
	// for the first and the last of them - for a marked chat it is min(lastReadId, markedId) - so only
	// the saved position is left to ask about. Its zero means the chat was left at the bottom, and that
	// is what the tail window already covers.
	#getOpenPositionMessageId(dialog: ImModelChat): number
	{
		const initialMessageId: number = this.#store.getters['chats/getInitialMessageId'](dialog.dialogId);
		if (dialog.markedId > 0)
		{
			return initialMessageId;
		}

		return dialog.savedPositionMessageId || initialMessageId;
	}

	async #requestChat(
		actionName: string,
		params: Object<string, any>,
		options: LoadChatOptions = {},
	): Promise<{ dialogId: string, chatId: number }>
	{
		const { dialogId, messageId } = params;
		const { silent = false } = options;
		const copilotLoadStateSnapshot = this.#getCopilotLoadStateSnapshot(dialogId, params.chatId);
		if (this.#affectsDialogLoadingState(actionName))
		{
			this.#markDialogAsLoading(dialogId);
		}

		const actionResult = await runAction(actionName, { data: params })
			.catch(([error]: RunActionError[]) => {
				console.error('ChatService: Load: error loading chat', error);
				if (this.#isTariffError(error))
				{
					return error;
				}

				if (!silent)
				{
					this.#markDialogAsNotLoaded(dialogId);
					Notifier.chat.handleLoadError(error);
				}

				throw error;
			});

		if (this.#checkFeatureDisabled(actionResult))
		{
			await this.#markDialogAsNotLoaded(dialogId);
			await Messenger.openChat();

			return this.#openFeatureSlider(actionResult);
		}

		if (this.#needLayoutRedirect(actionResult))
		{
			return this.#redirectToLayout(actionResult, messageId);
		}

		const {
			dialogId: loadedDialogId,
			chatId,
		} = await this.#updateModels(actionResult, copilotLoadStateSnapshot);

		const { callInfo } = actionResult;

		if (callInstalled)
		{
			CallTokenManager.setToken(callInfo.chatId, callInfo.token);
		}

		if (this.#affectsDialogLoadingState(actionName))
		{
			await this.#markDialogAsLoaded(loadedDialogId);
		}

		return { dialogId: loadedDialogId, chatId };
	}

	#getCopilotLoadStateSnapshot(dialogId: ?string, chatId: ?number): CopilotLoadStateSnapshot
	{
		const storedDialogId = Type.isStringFilled(dialogId)
			? dialogId
			: this.#store.getters['chats/getByChatId'](chatId)?.dialogId ?? null;
		if (!storedDialogId)
		{
			return { dialogId: null, generationState: null, inputActions: [] };
		}

		return {
			dialogId: storedDialogId,
			generationState: this.#store.getters['copilot/chats/getGenerationState']?.(storedDialogId) ?? null,
			inputActions: [...(this.#store.getters['chats/inputActions/getByDialogId']?.(storedDialogId) ?? [])],
		};
	}

	#markDialogAsLoading(dialogId: string)
	{
		void this.#store.dispatch('chats/update', {
			dialogId,
			fields: { loading: true },
		});
	}

	#markDialogAsLoaded(dialogId: string): Promise
	{
		return this.#store.dispatch('chats/update', {
			dialogId,
			fields: {
				inited: true,
				loading: false,
			},
		});
	}

	#markDialogAsNotLoaded(dialogId: string): Promise
	{
		return this.#store.dispatch('chats/update', {
			dialogId,
			fields: { loading: false },
		});
	}

	#affectsDialogLoadingState(actionName: string): boolean
	{
		return actionName !== RestMethod.imV2ChatShallowLoad;
	}

	async #updateModels(
		restResult: ChatLoadRestResult,
		copilotLoadStateSnapshot: CopilotLoadStateSnapshot,
	): Promise<UpdateModelsResult>
	{
		const extractor = new ChatDataExtractor(restResult);

		const chatsPromise = this.#store.dispatch('chats/set', extractor.getChats());
		const filesPromise = this.#store.dispatch('files/set', extractor.getFiles());
		const autoDeletePromise = this.#store.dispatch('chats/autoDelete/set', extractor.getAutoDeleteConfig());

		const userManager = new UserManager();
		const usersPromise = Promise.all([
			this.#store.dispatch('users/set', extractor.getUsers()),
			userManager.addUsersToModel(extractor.getAdditionalUsers()),
		]);
		const messagesPromise = Promise.all([
			this.#store.dispatch('messages/setChatCollection', {
				messages: extractor.getMessages(),
				clearCollection: true,
			}),
			this.#store.dispatch('messages/store', extractor.getMessagesToStore()),
			this.#store.dispatch('messages/pin/setPinned', {
				chatId: extractor.getChatId(),
				pinnedMessages: extractor.getPinnedMessageIds(),
			}),
			// An empty block empties the set of the chat, so an answer that carries no block at all
			// - a shallow load, a server older than the client - must not reach the set.
			extractor.hasPersonalPinsBlock()
				? this.#store.dispatch('messages/pin/setPersonalPinned', {
					chatId: extractor.getChatId(),
					personalPins: extractor.getPersonalPins(),
				})
				: null,
			this.#store.dispatch('messages/reactions/set', extractor.getReactions()),
			this.#store.dispatch('messages/comments/set', extractor.getCommentInfo()),
		]);

		const copilotManager = new CopilotManager();
		const dialogId = extractor.getDialogId();
		const copilotGenerationState = extractor.getCopilotGenerationState();
		const isCopilotLoadStateActual = this.#isCopilotLoadStateActual(dialogId, copilotLoadStateSnapshot);
		// chat-load is the source of truth for the generation state, but there is nothing to sync when
		// the server sends none and the store has none either — skip the dispatch on every regular chat load
		const hasStoredGenerationState = this.#store.getters['copilot/chats/getGenerationState'](dialogId) !== null;
		const copilotPromise = Promise.all([
			copilotManager.handleChatLoadResponse(extractor.getCopilot()),
			(isCopilotLoadStateActual && (copilotGenerationState || hasStoredGenerationState))
				? this.#store.dispatch('copilot/chats/setGenerationState', {
					dialogId,
					generationState: copilotGenerationState,
				})
				: null,
		]);

		const collabPromise = this.#store.dispatch('chats/collabs/set', {
			chatId: extractor.getChatId(),
			collabInfo: extractor.getCollabInfo(),
		});

		const stickersPromise = Promise.all([
			this.#store.dispatch('stickers/messages/set', extractor.getStickerMessages()),
			this.#store.dispatch('stickers/set', extractor.getStickers()),
		]);

		const builderPromise = this.#store.dispatch('messages/builder/set', extractor.getMessages());
		const customPromises = this.updateChatCustomModels(restResult);

		await Promise.all([
			chatsPromise,
			filesPromise,
			usersPromise,
			messagesPromise,
			copilotPromise,
			collabPromise,
			autoDeletePromise,
			stickersPromise,
			builderPromise,
			...customPromises,
		]);

		if (
			extractor.isCopilotChat()
			&& isCopilotLoadStateActual
			&& copilotGenerationState?.status !== CopilotGenerationStatus.generating
		)
		{
			copilotManager.stopCopilotTyping(dialogId, copilotLoadStateSnapshot.inputActions);
		}

		this.#readIncompletePinBlock(extractor);

		return { dialogId: extractor.getDialogId(), chatId: extractor.getChatId() };
	}

	#isCopilotLoadStateActual(dialogId: string, snapshot: CopilotLoadStateSnapshot): boolean
	{
		if (!snapshot.dialogId)
		{
			return true;
		}

		return snapshot.dialogId === dialogId
			&& this.#store.getters['copilot/chats/getGenerationState'](dialogId) === snapshot.generationState;
	}

	/**
	 * The pin block is capped by the controller limit, so the rest is read beside the chat load and
	 * does not hold it back. The truncation reaches the model before the reading starts: until the
	 * set is whole the surfaces over it show the pins but count nothing. Only the common block needs
	 * a tail - a personal set stays under its ceiling of twenty marks per chat.
	 */
	#readIncompletePinBlock(extractor: ChatDataExtractor): void
	{
		const chatId = extractor.getChatId();
		const hasNextPage = extractor.hasNextPinsPage();

		// Written for a whole block too: a set that shrank below the cap must stop counting as truncated.
		void this.#store.dispatch('messages/pin/setPinsPaging', { chatId, hasNextPage });

		if (!hasNextPage)
		{
			return;
		}

		void new PinService().loadPinsTail(
			chatId,
			extractor.getDialogId(),
			extractor.getLastPinnedMessageId(),
		);
	}

	#needLayoutRedirect(actionResult: ChatLoadRestResult): boolean
	{
		return this.#needRedirectToOpenLinesLayout(actionResult);
	}

	#redirectToLayout(actionResult: ChatLoadRestResult): Promise
	{
		const extractor = new ChatDataExtractor(actionResult);
		const layoutManager = LayoutManager.getInstance();
		layoutManager.setLastOpenedElement(layoutManager.getLayout().name, '');

		if (this.#needRedirectToOpenLinesLayout(actionResult))
		{
			return Messenger.openLines(extractor.getDialogId());
		}

		return Promise.resolve();
	}

	#needRedirectToOpenLinesLayout(actionResult: ChatLoadRestResult): boolean
	{
		const optionOpenLinesV2Activated = FeatureManager.isFeatureAvailable(Feature.openLinesV2);

		if (optionOpenLinesV2Activated)
		{
			return false;
		}

		const extractor = new ChatDataExtractor(actionResult);

		return extractor.isOpenlinesChat() && Type.isStringFilled(extractor.getDialogId());
	}

	#isTariffError(actionResult: ChatActionResult): boolean
	{
		const errors = new Set([ErrorCode.collabV2.tariffRestricted]);

		return errors.has(actionResult.code);
	}

	#checkCollabFeatureDisabled(actionResult: ChatActionResult): boolean
	{
		const extractor = new ChatDataExtractor(actionResult);

		return extractor.isCollabChat() && !TariffManager.collab.isAvailable();
	}

	#checkFeatureDisabled(actionResult: ChatActionResult): boolean
	{
		return this.#isTariffError(actionResult) || this.#checkCollabFeatureDisabled(actionResult);
	}

	#openFeatureSlider(actionResult: ChatActionResult)
	{
		if (actionResult.code === ErrorCode.collabV2.tariffRestricted)
		{
			TariffManager.collabV2.openFeatureSlider();

			return;
		}

		TariffManager.collab.openFeatureSlider();
	}
}
