import { Core } from 'im.v2.application.core';
import { type ParentChatIdType, type RecentTypeItem } from 'im.v2.const';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { type ImModelChat } from 'im.v2.model';

// What the answer needs to know about the chat. A row of the counters carries all of it already.
export type ChatMuteFields = {
	chatId: number,
	isMuted: boolean,
	parentChatId: ParentChatIdType,
	recentSections: RecentTypeItem[],
};

export const MuteManager = {
	// For a caller holding nothing but the identifier of a chat it knows the models have: a row being
	// drawn, the flag of the unread mode. The fields are fetched here and the answer is the same.
	isMutedByChatId(chatId: number): boolean
	{
		const store = Core.getStore();
		const chat: ?ImModelChat = store.getters['chats/getByChatId'](chatId);
		if (!chat)
		{
			return false;
		}

		return this.isMutedByChatFields({
			chatId,
			isMuted: chat.isMuted,
			parentChatId: chat.parentChatId,
			recentSections: store.getters['counters/getRecentSectionsByChatId'](chatId),
		});
	},
	// For a caller that holds the fields itself, and holds them where the models cannot be asked: the
	// pass over the counters, whose collection is fuller than the model of chats, and the handler of an
	// incoming message, which learns the sections of the chat before the counters do.
	// A portal with the feature off keeps the rules already written on its folders and none of them
	// silences a chat any more, so the folders are not asked at all.
	isMutedByChatFields(chat: ChatMuteFields): boolean
	{
		if (chat.isMuted === true)
		{
			return true;
		}

		if (!FeatureManager.isFeatureAvailable(Feature.isFolderMuteAvailable))
		{
			return false;
		}

		return Core.getStore().getters['recent/folders/isChatMutedByFolder'](
			chat.chatId,
			chat.parentChatId,
			chat.recentSections,
		);
	},
};
