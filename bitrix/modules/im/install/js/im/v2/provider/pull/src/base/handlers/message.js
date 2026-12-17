import { Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { type Store } from 'ui.vue3.vuex';

import { Core } from 'im.v2.application.core';
import { EventType, DialogScrollThreshold, UserRole, ChatType, CopilotSimpleReasoningPlanField } from 'im.v2.const';
import { CopilotManager } from 'im.v2.lib.copilot';
import { CopilotSimpleStatus } from 'im.v2.lib.copilot-simple-status';
import { DeliveryWatchdog } from 'im.v2.lib.delivery-watchdog';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { InputActionListener } from 'im.v2.lib.input-action';
import { Logger } from 'im.v2.lib.logger';
import { PlaybackQueue } from 'im.v2.lib.playback';
import { UserManager } from 'im.v2.lib.user';
import { type ImModelChat, type ImModelMessage } from 'im.v2.model';
import { MessageService } from 'im.v2.provider.service.message';

import { type RawFile, type RawUser, type RawMessage } from '../../types/common';
import {
	type MessageAddParams,
	type MessageUpdateParams,
	type MessageDeleteParams,
	type MessageDeleteCompleteParams,
	type MultipleMessageDeleteParams,
	type ReadMessageParams,
	type ReadMessageOpponentParams,
	type PinAddParams,
	type PinDeleteParams,
	type PersonalPinAddParams,
	type PersonalPinDeleteParams,
	type AddReactionParams,
	type DeleteReactionParams,
	type MessageDeleteCompletePreparedParams,
	type PrepareDeleteMessageParams,
	type RawReaction,
	type MessageBlockElementAppendParams,
	type MessageBlockElementDeleteParams,
	type MessageBlockElementUpdateParams,
} from '../../types/message';
import { MessageDeleteManager } from './classes/message-delete-manager';
import { AiPullHandler } from './ai';
import { NewMessageManager } from '../../classes/new-message-manager';
import { withKnownForwardTitle } from '../../classes/forward-source-title';

type UserId = number;

export class MessagePullHandler
{
	#store: Store;
	#messageViews: {[messageId: string]: Set<UserId>} = {};
	#messageDeleteManager: MessageDeleteManager;
	#aiPullHandler: AiPullHandler;
	#copilotSimpleStatus: CopilotSimpleStatus;

	constructor()
	{
		this.#store = Core.getStore();
		this.#messageDeleteManager = new MessageDeleteManager();
		this.#aiPullHandler = new AiPullHandler();
		// Taken here, at messenger boot: the player also picks up placeholders that come back with a
		// history load, and such a turn has no pull event of its own to wake it up.
		this.#copilotSimpleStatus = CopilotSimpleStatus.getInstance();
	}

	handleMessageAdd(params: MessageAddParams)
	{
		Logger.warn('MessagePullHandler: handleMessageAdd', params);
		this.#setMessageChat(params);
		this.#setUsers(params.users);
		this.#setFiles(params);
		// after the files: the queue reads them from the model
		PlaybackQueue.getInstanceIfCreated()?.handleMessageAdd({
			chatId: params.chatId,
			messageId: params.message.id,
			fileIds: Object.keys(params.files ?? {}),
		});
		this.#setAdditionalEntities(params);
		this.#setCommentInfo(params);
		this.#setCopilotData(params);
		this.#setMessagesAutoDeleteConfig(params);
		this.#setStickers(params);
		this.#aiPullHandler.handleAiTaskTriggerMessage(params.chatId, params.message);

		const messageWithTemplateId = this.#store.getters['messages/isInChatCollection']({
			messageId: params.message.templateId,
		});

		const messageWithRealId = this.#store.getters['messages/isInChatCollection']({
			messageId: params.message.id,
		});
		const message = withKnownForwardTitle(params.message, this.#store);

		// update message with parsed link info
		if (messageWithRealId)
		{
			Logger.warn('New message pull handler: we already have this message', params.message);
			this.#applyMessageSnapshot({ ...message, error: false });
			this.#sendScrollEvent(params.chatId);
		}
		else if (!messageWithRealId && messageWithTemplateId)
		{
			Logger.warn('New message pull handler: we already have the TEMPORARY message', params.message);
			void this.#store.dispatch('messages/updateWithId', {
				id: params.message.templateId,
				fields: { id: params.message.id, error: false },
			});
			this.#applyMessageSnapshot({
				...message, error: false,
			});
		}
		// it's an opponent message or our own message from somewhere else
		else if (!messageWithRealId && !messageWithTemplateId)
		{
			Logger.warn('New message pull handler: we dont have this message', params.message);
			this.#handleAddingMessageToModel({ ...params, message });
		}

		// the loading message has to be dropped no matter which branch handled the message
		const hasLoadingMessage: boolean = this.#store.getters['messages/hasLoadingMessageByMessageId'](
			params.message.templateId,
		);
		if (hasLoadingMessage)
		{
			void this.#store.dispatch('messages/delete', {
				id: params.message.templateId,
			});
		}

		InputActionListener.getInstance().stopAction({
			userId: params.message.senderId,
			dialogId: params.dialogId,
		});

		DeliveryWatchdog.getInstance().schedule(params.message);

		this.#updateDialog(params);
		this.#syncCopilotSimpleReasoning(params.message.id);
	}

	handleMessageUpdate(params: MessageUpdateParams)
	{
		Logger.warn('MessagePullHandler: handleMessageUpdate', params);
		InputActionListener.getInstance().stopAction({
			userId: params.senderId,
			dialogId: params.dialogId,
		});
		// Before the composition: it comes as file ids in params, and the files getter has nothing
		// to return for an id whose entity is not in the model yet.
		this.#setFiles(params);
		this.#applyMessageSnapshot({
			id: params.id,
			chatId: params.chatId,
			text: params.text,
			params: params.params,
			block: params.block,
			files: Type.isArray(params.params.FILE_ID) ? params.params.FILE_ID : undefined,
		});
		this.#sendScrollEvent(params.chatId);
		this.#syncCopilotSimpleReasoning(params.id);
	}

	handleMessageDeleteV2(params: MultipleMessageDeleteParams)
	{
		Logger.warn('MessageDeletePullHandler: handleMultipleMessageDelete', params);

		const messages = params.messages;

		messages.forEach((message) => {
			this.#copilotSimpleStatus.stop(message.id);
			DeliveryWatchdog.getInstance().cancel(message.id);

			if (message.completelyDeleted)
			{
				const preparedParams = this.#prepareDeleteMessageParams(params, true, message);
				this.#messageDeleteManager.deleteMessageComplete(preparedParams);

				return;
			}

			const preparedParams = this.#prepareDeleteMessageParams(params, false, message);
			this.#messageDeleteManager.deleteMessage(preparedParams);
		});

		this.#setReplyCountAfterDelete(params);
	}

	handleMessageDelete(params: MessageDeleteParams)
	{
		Logger.warn('MessageDeletePullHandler: handleMessageDelete', params);
		this.#copilotSimpleStatus.stop(params.id);
		DeliveryWatchdog.getInstance().cancel(params.id);
		const preparedParams = this.#prepareDeleteMessageParams(params);
		this.#messageDeleteManager.deleteMessage(preparedParams);
	}

	handleMessageDeleteComplete(params: MessageDeleteCompleteParams)
	{
		Logger.warn('MessageDeletePullHandler: handleMessageDeleteComplete', params);
		this.#copilotSimpleStatus.stop(params.id);
		DeliveryWatchdog.getInstance().cancel(params.id);
		const preparedParams = this.#prepareDeleteMessageParams(params, true);
		this.#messageDeleteManager.deleteMessageComplete(preparedParams);
	}

	handleAddReaction(params: AddReactionParams)
	{
		Logger.warn('MessagePullHandler: handleAddReaction', params);
		const {
			actualReactions: { reaction: actualReactionsState, usersShort },
			userId,
			reaction,
		} = params;

		if (Core.getUserId() === userId)
		{
			actualReactionsState.ownReactions = [reaction];
		}

		const userManager = new UserManager();
		void userManager.addUsersToModel(usersShort);

		void this.#store.dispatch('messages/reactions/set', [actualReactionsState]);
	}

	handleDeleteReaction(params: DeleteReactionParams)
	{
		Logger.warn('MessagePullHandler: handleDeleteReaction', params);
		const { actualReactions: { reaction: rawReaction }, reaction: reactionType, userId } = params;

		const newReactionItem: RawReaction = { ...rawReaction };

		if (Core.getUserId() === userId)
		{
			newReactionItem.ownReactionsToRemove = [reactionType];
		}

		void this.#store.dispatch('messages/reactions/set', [newReactionItem]);
	}

	handleMessageParamsUpdate(params)
	{
		Logger.warn('MessagePullHandler: handleMessageParamsUpdate', params);

		void this.#store.dispatch('messages/applyRecentGenerationSnapshot', {
			message: { id: params.id, chatId: params.chatId, params: params.params },
			source: 'params',
			addToChatCollection: false,
		});
		this.#syncCopilotSimpleReasoning(params.id);

		const rawSending = params.params?.SENDING;
		if (rawSending === 'Y')
		{
			DeliveryWatchdog.getInstance().schedule({ id: params.id, params: params.params });
		}
		else if (!Type.isUndefined(rawSending))
		{
			DeliveryWatchdog.getInstance().cancel(params.id);
		}
	}

	handleReadMessage(params: ReadMessageParams)
	{
		Logger.warn('MessagePullHandler: handleReadMessage', params);
		const { chatId, dialogId, viewedMessages, lastId, exact } = params;

		void this.#store.dispatch('messages/readMessages', {
			chatId,
			messageIds: viewedMessages,
			exact,
		});

		// Exact read: the server cursor didn't move, lastId here is the old value.
		// Don't update lastReadId so the cursor isn't rolled back. Normal read (no flag) —
		// prior behavior.
		if (!exact)
		{
			void this.#store.dispatch('chats/update', {
				dialogId,
				fields: { lastId },
			});
		}
	}

	handleReadMessageOpponent(params: ReadMessageOpponentParams)
	{
		if (params.userId === Core.getUserId())
		{
			return;
		}
		Logger.warn('MessagePullHandler: handleReadMessageOpponent', params);
		this.#updateMessageViewedByOthers(params);
		this.#updateChatLastMessageViews(params);
	}

	handlePinAdd(params: PinAddParams)
	{
		Logger.warn('MessagePullHandler: handlePinAdd', params);
		this.#setFiles(params);
		this.#setUsers(params.users);
		this.#store.dispatch('messages/store', params.additionalMessages);
		this.#store.dispatch('messages/pin/add', {
			chatId: params.pin.chatId,
			messageId: params.pin.messageId,
		});
		if (Core.getUserId() !== params.pin.authorId)
		{
			// this.#sendScrollEvent(params.link.chatId);
		}
	}

	handlePinDelete(params: PinDeleteParams)
	{
		Logger.warn('MessagePullHandler: handlePinDelete', params);
		this.#store.dispatch('messages/pin/delete', {
			chatId: params.chatId,
			messageId: params.messageId,
		});
	}

	/**
	 * A personal mark is silent: it leaves the common collection alone and scrolls nobody to the
	 * message. The event is addressed and reaches its owner alone, so the recipient is not checked
	 * here - a check of its own would make a second source of truth about ownership.
	 */
	handlePersonalPinAdd(params: PersonalPinAddParams)
	{
		if (!this.#isPersonalPinAvailable())
		{
			return;
		}

		Logger.warn('MessagePullHandler: handlePersonalPinAdd', params);
		this.#setFiles(params);
		this.#setUsers(params.users);
		this.#store.dispatch('messages/store', params.additionalMessages);
		this.#store.dispatch('messages/pin/addPersonalPin', {
			chatId: params.personalPin.chatId,
			personalPin: params.personalPin,
		});
	}

	/**
	 * The event comes for two reasons - the owner dropping the mark and the cascade of a deleted
	 * message - and both are handled the same way: the record leaves the collection by its id.
	 */
	handlePersonalPinDelete(params: PersonalPinDeleteParams)
	{
		if (!this.#isPersonalPinAvailable())
		{
			return;
		}

		Logger.warn('MessagePullHandler: handlePersonalPinDelete', params);
		this.#store.dispatch('messages/pin/deletePersonalPin', {
			chatId: params.chatId,
			id: params.id,
		});
	}

	handleMessageBlockElementAppend(params: MessageBlockElementAppendParams)
	{
		Logger.warn('MessagePullHandler: handleMessageBlockElementAppend', params);
		const { element, messageId, text, chatId, files } = params;
		if (this.#store.getters['messages/getById'](messageId)?.isDeleted
			|| !this.#store.getters['messages/canApplyRecentGenerationBlock'](messageId))
		{
			return;
		}

		void this.#store.dispatch('messages/builder/appendBlock', { messageId, block: element });
		this.#updateMessageText(messageId, text);
		void this.#store.dispatch('files/set', files);
		// incoming content, not a user action: follow it only while the user stays at the bottom,
		// otherwise the appended block (the BitrixGPT "Thinking" status) steals the reading position
		this.#sendScrollEvent(chatId);
		this.#ensurePreviewBase(messageId);
	}

	handleMessageBlockElementUpdate(params: MessageBlockElementUpdateParams)
	{
		Logger.warn('MessagePullHandler: handleMessageBlockElementUpdate', params);
		const { element, elementId, messageId, text, files } = params;
		if (this.#store.getters['messages/getById'](messageId)?.isDeleted
			|| !this.#store.getters['messages/canApplyRecentGenerationBlock'](messageId))
		{
			return;
		}

		void this.#store.dispatch('messages/builder/updateBlock', { messageId, blockId: elementId, block: element });
		this.#updateMessageText(messageId, text);
		void this.#store.dispatch('files/set', files);
		this.#ensurePreviewBase(messageId);
	}

	handleMessageBlockElementDelete(params: MessageBlockElementDeleteParams)
	{
		Logger.warn('MessagePullHandler: handleMessageBlockElementDelete', params);
		const { elementId, messageId, text } = params;
		if (this.#store.getters['messages/getById'](messageId)?.isDeleted
			|| !this.#store.getters['messages/canApplyRecentGenerationBlock'](messageId))
		{
			return;
		}

		void this.#store.dispatch('messages/builder/deleteBlock', { messageId, blockId: elementId });
		this.#updateMessageText(messageId, text);
		this.#ensurePreviewBase(messageId);
	}

	// helpers
	#setMessageChat(params: MessageAddParams)
	{
		const manager = new NewMessageManager(params);

		const chat = manager.getChat();
		if (!chat)
		{
			return;
		}

		const chatToAdd = { ...chat, dialogId: params.dialogId };
		const dialogExists = Boolean(this.#getDialog(params.dialogId));
		if (dialogExists && chat.type === ChatType.copilot
			&& !this.#store.getters['copilot/chats/canApplyDefaultTitle'](params.dialogId))
		{
			delete chatToAdd.name;
		}
		const messageWithoutNotification = !params.notify || params.message?.params?.NOTIFY === 'N';
		if (!dialogExists && !messageWithoutNotification && !chatToAdd.role)
		{
			chatToAdd.role = UserRole.member;
		}

		void this.#store.dispatch('chats/set', chatToAdd);
	}

	// Feature gate of the data entry: with the feature down the addressed events are ignored and the
	// personal collection stays empty.
	#isPersonalPinAvailable(): boolean
	{
		return FeatureManager.isFeatureAvailable(Feature.isPersonalPinAvailable);
	}

	#setUsers(users: {[userId: string]: RawUser} | [])
	{
		if (!users)
		{
			return;
		}

		const userManager = new UserManager();
		userManager.setUsersToModel(Object.values(users));
	}

	#setFiles(params: {files: {[fileId: string]: RawFile} | [], message?: RawMessage})
	{
		if (!params.files)
		{
			return;
		}

		void this.#store.dispatch('files/set', Object.values(params.files));
	}

	#setAdditionalEntities(params: MessageAddParams): void
	{
		if (!params.message.additionalEntities)
		{
			return;
		}

		const {
			additionalMessages,
			messages,
			files,
			users,
			stickers,
		} = params.message.additionalEntities;
		const newMessages = [...messages, ...additionalMessages];
		newMessages.forEach((message) => this.#applyMessageSnapshot(message, false, true));
		void this.#store.dispatch('files/set', files);
		void this.#store.dispatch('users/set', users);
		void this.#store.dispatch('stickers/set', stickers);
	}

	#setCommentInfo(params: MessageAddParams): void
	{
		const manager = new NewMessageManager(params);

		const chat = manager.getChat();
		if (!chat || !manager.isCommentChat())
		{
			return;
		}

		this.#store.dispatch('messages/comments/set', {
			messageId: chat.parent_message_id,
			chatId: params.chatId,
			messageCount: chat.message_count,
			// EVENT-01: the reply aggregate rides the chat block of the event, so the plate grows in a
			// live session. An older server omits it, and then the stored value simply stays.
			replyCount: chat.replyCount,
		});
		this.#store.dispatch('messages/comments/setLastUser', {
			messageId: chat.parent_message_id,
			newUserId: params.message.senderId,
		});
	}

	// EVENT-01: on a deletion the aggregate is named at the top level of the event and only by a
	// discussion chat, so its presence is what tells a deleted reply from a deleted post. The plate is
	// keyed by the root message, and the event names the chat - the model resolves one from the other.
	#setReplyCountAfterDelete(params: MultipleMessageDeleteParams): void
	{
		if (!Type.isNumber(params.replyCount))
		{
			return;
		}

		const postId = this.#store.getters['messages/comments/getMessageIdByChatId'](params.chatId);
		if (!postId)
		{
			return;
		}

		void this.#store.dispatch('messages/comments/set', {
			messageId: postId,
			replyCount: params.replyCount,
		});
	}

	#handleAddingMessageToModel(params: MessageAddParams)
	{
		const dialog = this.#getDialog(params.dialogId, true);
		if (dialog.hasNextPage)
		{
			this.#applyMessageSnapshot(params.message, false, true);

			return;
		}

		const chatIsOpened = this.#store.getters['application/isChatOpen'](params.dialogId);
		const unreadMessages: ImModelMessage[] = this.#store.getters['messages/getChatUnreadMessages'](params.chatId);
		const RELOAD_LIMIT = MessageService.getMessageRequestLimit() * 5;
		if (dialog.inited && !chatIsOpened && unreadMessages.length > RELOAD_LIMIT)
		{
			this.#applyMessageSnapshot(params.message, false, true);
			const messageService = new MessageService({ chatId: params.chatId });
			messageService.reloadMessageList();

			return;
		}

		this.#addMessageToModel(params.message);
		this.#sendScrollEvent(params.chatId);
	}

	#addMessageToModel(message)
	{
		const newMessage = { ...message };
		if (message.senderId === Core.getUserId())
		{
			newMessage.unread = false;
		}
		else
		{
			newMessage.unread = true;
			newMessage.viewed = false;
		}
		this.#applyMessageSnapshot(newMessage, true, true);
	}

	#updateDialog(params: MessageAddParams)
	{
		const manager = new NewMessageManager(params);
		const { dialogId, chatId, message } = params;

		const dialog = this.#getDialog(dialogId, true);

		const dialogFieldsToUpdate = {};
		if (message.id > dialog.lastMessageId)
		{
			dialogFieldsToUpdate.lastMessageId = message.id;
		}

		if (message.senderId === Core.getUserId() && message.id > dialog.lastReadId)
		{
			dialogFieldsToUpdate.lastId = message.id;
		}

		if (manager.isUserChat() && !dialog.chatId)
		{
			dialogFieldsToUpdate.chatId = chatId;
		}

		void this.#store.dispatch('chats/update', {
			dialogId,
			fields: dialogFieldsToUpdate,
		});
		void this.#store.dispatch('chats/clearLastMessageViews', {
			dialogId,
		});
	}

	#updateMessageViewedByOthers(params: ReadMessageOpponentParams)
	{
		this.#store.dispatch('messages/setViewedByOthers', { ids: params.viewedMessages });
	}

	#updateChatLastMessageViews(params: ReadMessageOpponentParams)
	{
		const dialog = this.#getDialog(params.dialogId);
		if (!dialog)
		{
			return;
		}

		const isLastMessage = params.viewedMessages.includes(dialog.lastMessageId);
		if (!isLastMessage)
		{
			return;
		}

		if (this.#checkMessageViewsRegistry(params.userId, dialog.lastMessageId))
		{
			return;
		}

		const hasFirstViewer = Boolean(dialog.lastMessageViews.firstViewer);
		if (hasFirstViewer)
		{
			this.#store.dispatch('chats/incrementLastMessageViews', {
				dialogId: params.dialogId,
			});
			this.#updateMessageViewsRegistry(params.userId, dialog.lastMessageId);

			return;
		}

		this.#store.dispatch('chats/setLastMessageViews', {
			dialogId: params.dialogId,
			fields: {
				userId: params.userId,
				userName: params.userName,
				date: params.date,
				messageId: dialog.lastMessageId,
			},
		});

		this.#updateMessageViewsRegistry(params.userId, dialog.lastMessageId);
	}

	#checkMessageViewsRegistry(userId: number, messageId: number): boolean
	{
		return Boolean(this.#messageViews[messageId]?.has(userId));
	}

	#updateMessageViewsRegistry(userId: number, messageId: number): void
	{
		if (!this.#messageViews[messageId])
		{
			this.#messageViews[messageId] = new Set();
		}

		this.#messageViews[messageId].add(userId);
	}

	// Block events carry the whole payload text, which stays the same for edits that don't
	// change it (a progress tick, for one). Updating the message anyway replaces its object
	// in the collection and makes the whole loaded chat list re-render for nothing.
	#updateMessageText(messageId: number, text: string): void
	{
		const message: ?ImModelMessage = this.#store.getters['messages/getById'](messageId);
		if (message && message.text === text)
		{
			return;
		}

		void this.#store.dispatch('messages/update', { id: messageId, fields: { text } });
	}

	#sendScrollEvent(
		chatId: number,
		threshold: $Values<typeof DialogScrollThreshold> = DialogScrollThreshold.nearTheBottom,
	)
	{
		EventEmitter.emit(EventType.dialog.scrollToBottom, { chatId, threshold });
	}

	#getDialog(dialogId: string, temporary: boolean = false): ?ImModelChat
	{
		return this.#store.getters['chats/get'](dialogId, temporary);
	}

	#setCopilotData(params)
	{
		if (!params.copilot)
		{
			return;
		}

		const copilotManager = new CopilotManager();
		void copilotManager.handleMessageAdd(params.copilot);
	}

	/**
	 * A reasoning plan on a message is the only sign of a BitrixGPT placeholder in simple mode.
	 * Deletion is a terminal signal handled where it happens, not here: a soft delete leaves the plan
	 * on the message, and reconciling with the model would restart the show on a deleted bubble.
	 */
	#syncCopilotSimpleReasoning(messageId: number | string): void
	{
		const message: ?ImModelMessage = this.#store.getters['messages/getById'](messageId);
		const plan = message?.[CopilotSimpleReasoningPlanField];
		if (plan)
		{
			this.#copilotSimpleStatus.start(messageId, plan);

			return;
		}

		this.#copilotSimpleStatus.stop(messageId);
	}

	#setMessagesAutoDeleteConfig(params: MessageAddParams)
	{
		const { messagesAutoDeleteConfigs } = params;
		void this.#store.dispatch('chats/autoDelete/set', messagesAutoDeleteConfigs);
	}

	#setStickers(params: MessageAddParams)
	{
		const hasMessageSticker = Type.isPlainObject(params.message.params?.STICKER_PARAMS);
		if (hasMessageSticker)
		{
			void this.#store.dispatch('stickers/messages/set', [{
				messageId: params.message.id,
				...params.message.params.STICKER_PARAMS,
			}]);
			void this.#store.dispatch('stickers/set', params.stickers);
		}
	}

	#applyMessageSnapshot(
		message: RawMessage,
		addToChatCollection: boolean = false,
		checkAiContent: boolean = false,
	): void
	{
		void this.#store.dispatch('messages/applyRecentGenerationSnapshot', {
			message,
			block: message.block,
			source: 'messageUpdate',
			addToChatCollection,
		});
		if (checkAiContent)
		{
			const acceptedMessage = this.#store.getters['messages/getById'](message.id);
			if (acceptedMessage)
			{
				void this.#store.dispatch('copilot/chats/checkMessagesForAiContent', { messages: [acceptedMessage] });
			}
		}

		this.#ensurePreviewBase(message.id);
	}

	#ensurePreviewBase(messageId: number): void
	{
		const preview = this.#store.getters['messages/getPreviewLoadState'](messageId);
		if (preview.blockPresence === 'present' && !preview.blocksComplete)
		{
			void MessageService.getPreviewLoader().ensure([messageId]);
		}
	}

	#prepareDeleteMessageParams(
		params: PrepareDeleteMessageParams,
		isComplete = false,
		message = null,
	): MessageDeleteCompletePreparedParams
	{
		const baseParams = {
			id: message ? message.id : params.id,
			senderId: message ? message.senderId : params.senderId,
			dialogId: params.dialogId,
		};

		if (isComplete)
		{
			return {
				...baseParams,
				newLastMessage: params.newLastMessage,
				lastMessageViews: params.lastMessageViews,
			};
		}

		return baseParams;
	}
}
