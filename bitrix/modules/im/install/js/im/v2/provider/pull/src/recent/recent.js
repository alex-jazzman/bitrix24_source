import { Type } from 'main.core';
import { EventEmitter } from 'main.core.events';

import { Core } from 'im.v2.application.core';
import { RecentType, EventType, type RecentTypeItem } from 'im.v2.const';
import { LayoutManager } from 'im.v2.lib.layout';
import { Logger } from 'im.v2.lib.logger';
import { Utils } from 'im.v2.lib.utils';
import { type ImModelRecentItem, type ImModelMessage, type ImModelChat } from 'im.v2.model';

import {
	type ChatHistoryDeletedParams,
	type ChatUnreadParams,
	type ChatUserLeaveParams,
} from '../types/chat';
import { type PullExtraParams, type RawMessage } from '../types/common';
import {
	type MessageAddParams,
	type AddReactionParams,
	type MessageDeleteCompleteParams,
	type MultipleMessageDeleteParams,
} from '../types/message';
import {
	type RecentHideParams,
	type RecentUpdateParams,
	type UserShowInRecentParams,
	type RecentPinChatParams,
} from '../types/recent';
import { type UserInviteParams } from '../types/user';
import { NewMessageManager } from '../classes/new-message-manager';
import { RecentUpdateManager } from './classes/recent-update-manager';
import { buildRecentItem } from './helpers/helpers';

// noinspection JSUnusedGlobalSymbols
export class RecentPullHandler
{
	getModuleId(): string
	{
		return 'im';
	}

	handleMessage(params, extra)
	{
		this.handleMessageAdd(params, extra);
	}

	handleMessageChat(params, extra)
	{
		this.handleMessageAdd(params, extra);
	}

	handleMessageAdd(params: MessageAddParams, extra: PullExtraParams)
	{
		const { recentConfig, dialogId } = params;

		const manager = new NewMessageManager(params, extra);

		if (!manager.isUserInChat())
		{
			return;
		}

		Logger.warn('RecentPullHandler: handleMessageAdd', params);

		const isMetadataOnly = params.skipRecentUpdate === true;
		const hasRecentItem = Boolean(Core.getStore().getters['recent/get'](dialogId));
		if (isMetadataOnly && hasRecentItem)
		{
			this.#updateRecentMetadata(params);

			return;
		}

		const newRecentItem = buildRecentItem(params);

		recentConfig.sections.forEach((section: RecentTypeItem) => {
			void Core.getStore().dispatch('recent/setCollection', {
				type: section,
				items: [newRecentItem],
				parentChatId: manager.getParentChatId(),
			});
			this.#recordGenerationPointers(dialogId, newRecentItem);
		});
	}

	handleMessageDeleteV2(params: MultipleMessageDeleteParams)
	{
		this.#deleteLastMessage(params.dialogId, params.newLastMessage);
	}

	handleMessageDeleteComplete(params: MessageDeleteCompleteParams)
	{
		this.#deleteLastMessage(params.dialogId, params.newLastMessage);
	}

	handleAddReaction(params: AddReactionParams)
	{
		const { dialogId, userId, actualReactions } = params;
		Logger.warn('RecentPullHandler: handleAddReaction', params);
		const recentItem: ?ImModelRecentItem = Core.getStore().getters['recent/get'](dialogId);
		if (!recentItem)
		{
			return;
		}

		const chatIsOpened = Core.getStore().getters['application/isChatOpen'](dialogId);
		if (chatIsOpened)
		{
			return;
		}

		const message: ?ImModelMessage = Core.getStore().getters['recent/getMessage'](dialogId);
		const isOwnLike = Core.getUserId() === userId;
		const isOwnLastMessage = Core.getUserId() === message.authorId;
		if (isOwnLike || !isOwnLastMessage)
		{
			return;
		}

		Core.getStore().dispatch('recent/like', {
			dialogId,
			messageId: actualReactions.reaction.messageId,
			liked: true,
		});
	}

	handleChatPin(params: RecentPinChatParams)
	{
		const { dialogId, active, folderId, globalPinned } = params;
		Logger.warn('RecentPullHandler: handleChatPin', params);

		const manager = new RecentUpdateManager(params);
		manager.addToRecentCollection();

		// A field left out of the payload means that fact did not change: apply only what came.
		if (Type.isNumber(folderId))
		{
			Core.getStore().commit('recent/pinned/toggleInFolder', {
				folderId,
				dialogId: String(dialogId),
				pinned: active,
			});
		}

		if (Type.isBoolean(globalPinned))
		{
			Core.getStore().dispatch('recent/pin', { dialogId, action: globalPinned });
		}
	}

	handleChatUnread(params: ChatUnreadParams)
	{
		Logger.warn('RecentPullHandler: handleChatUnread', params);

		// the server marks only a chat that has a recent row, so the event of a mark carries the row it holds
		if (!params.active)
		{
			return;
		}

		new RecentUpdateManager(params).addToRecentCollection();
	}

	handleChatHide(params: RecentHideParams)
	{
		const { dialogId } = params;
		Logger.warn('RecentPullHandler: handleChatHide', params);
		const recentItem: ?ImModelRecentItem = Core.getStore().getters['recent/get'](dialogId);
		if (recentItem)
		{
			void Core.getStore().dispatch('recent/hide', { dialogId });
			EventEmitter.emit(EventType.recent.closeNestedList, { dialogId });
		}

		LayoutManager.getInstance().clearCurrentChat(dialogId);
	}

	handleChatUserLeave(params: ChatUserLeaveParams)
	{
		const { dialogId, userId } = params;
		Logger.warn('RecentPullHandler: handleChatUserLeave', params);
		const recentItem: ?ImModelRecentItem = Core.getStore().getters['recent/get'](dialogId);
		if (!recentItem || userId !== Core.getUserId())
		{
			return;
		}

		void Core.getStore().dispatch('recent/hide', { dialogId });
	}

	handleUserInvite(params: UserInviteParams)
	{
		Logger.warn('RecentPullHandler: handleUserInvite', params);

		const messageId = Utils.text.getUuidV4();
		void Core.getStore().dispatch('messages/store', {
			id: messageId,
			date: params.date,
		});

		const recentItem = {
			id: params.user.id,
			invited: params.invited ?? false,
			isFakeElement: true,
			messageId,
		};
		void Core.getStore().dispatch('recent/setCollection', {
			type: RecentType.default,
			items: [recentItem],
		});
	}

	handleUserShowInRecent(params: UserShowInRecentParams)
	{
		Logger.warn('RecentPullHandler: handleUserShowInRecent', params);
		const { items } = params;

		items.forEach((item) => {
			const messageId = Utils.text.getUuidV4();
			void Core.getStore().dispatch('messages/store', {
				id: messageId,
				date: item.date,
			});

			const recentItem = { id: item.user.id, messageId };
			void Core.getStore().dispatch('recent/setCollection', {
				type: RecentType.default,
				items: [recentItem],
			});
		});
	}

	handleRecentUpdate(params: RecentUpdateParams)
	{
		Logger.warn('RecentPullHandler: handleRecentUpdate', params);

		const manager = new RecentUpdateManager(params);

		// lastActivityDate=null marks an info-only RecentUpdateMeta: refresh the preview of an already
		// listed item (e.g. a collab pointer recomputed after a source message delete or a muted child
		// message) without adding the item to sections or moving it.
		const isMetadataOnly = params.lastActivityDate === null;
		if (isMetadataOnly)
		{
			manager.updateExistingItem();

			return;
		}

		manager.addToRecentCollection();
	}

	handleChatHistoryDeletedForSelf(params: ChatHistoryDeletedParams)
	{
		Logger.warn('RecentPullHandler: handleChatHistoryDeletedForSelf', params);
		this.#deleteClearedChatFromRecent(params.dialogId, params.lastId);
	}

	handleChatHistoryDeletedForAll(params: ChatHistoryDeletedParams)
	{
		Logger.warn('RecentPullHandler: handleChatHistoryDeletedForAll', params);
		this.#deleteClearedChatFromRecent(params.dialogId, params.lastId);
	}

	// lastId is the border the server cleared up to. Which row survives it - the one of a message that
	// arrived above the border, or of a message still being sent, whose id is not a number yet - is the
	// rule of the model, the one place every collection reads it from. The border is left with the
	// model either way - a list request that started before the cleanup answers with the removed
	// message, and without the border it would put the chat back or downgrade the row it kept.
	#deleteClearedChatFromRecent(dialogId: string, lastId: number)
	{
		void Core.getStore().dispatch('recent/clearHistory', { dialogId, lastId });
	}

	#updateRecentMetadata(params: MessageAddParams): void
	{
		const fields = { lastActivityDate: params.dateLastActivity };
		if (params.message.chatId === params.chatId)
		{
			fields.ownMessageId = params.message.id;
		}

		void Core.getStore().dispatch('recent/update', {
			dialogId: params.dialogId,
			fields,
		});
		this.#recordGenerationPointers(params.dialogId, fields);
	}

	#deleteLastMessage(dialogId: number, newLastMessage: RawMessage)
	{
		const lastMessageWasDeleted = Boolean(newLastMessage);

		if (lastMessageWasDeleted)
		{
			this.#updateRecentForMessageDelete(dialogId, newLastMessage);
		}
	}

	#updateRecentForMessageDelete(dialogId: string, newLastMessage: RawMessage): void
	{
		const newLastMessageId = newLastMessage.id;
		if (!newLastMessageId)
		{
			void Core.getStore().dispatch('recent/hide', { dialogId });

			return;
		}

		const fields = { messageId: newLastMessageId };

		if (this.#newLastMessageIsOwn(dialogId, newLastMessage))
		{
			fields.ownMessageId = newLastMessageId;
		}

		void Core.getStore().dispatch('recent/update', {
			dialogId,
			fields,
		});
		this.#recordGenerationPointers(dialogId, fields);
	}

	#recordGenerationPointers(dialogId: string, changedFields: Object): void
	{
		const store = Core.getStore();
		const recentItem = store.getters['recent/get'](dialogId);
		if (!recentItem)
		{
			return;
		}

		const fields = {};
		Object.keys(changedFields).forEach((field) => {
			if (field === 'messageId' || field === 'ownMessageId')
			{
				fields[field] = recentItem[field];
			}
		});
		void store.dispatch('recent/recordGenerationPointerEvent', { dialogId, fields });
	}

	#newLastMessageIsOwn(dialogId: string, newLastMessage: RawMessage): boolean
	{
		const dialog: ?ImModelChat = Core.getStore().getters['chats/get'](dialogId);

		return Boolean(dialog?.chatId) && newLastMessage.chatId === dialog.chatId;
	}
}
