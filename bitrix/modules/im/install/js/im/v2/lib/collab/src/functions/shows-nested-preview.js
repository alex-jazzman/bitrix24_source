import { Core } from 'im.v2.application.core';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { type ImModelChat } from 'im.v2.model';

export const showsNestedPreview = (dialogId: string): boolean => {
	if (!FeatureManager.isFeatureAvailable(Feature.isCollabPreviewSourceEnabled))
	{
		return false;
	}

	const chat: ?ImModelChat = Core.getStore().getters['chats/get'](dialogId);
	const shownChatId: number = Core.getStore().getters['recent/getShownChatId'](dialogId);

	return Boolean(chat?.chatId) && shownChatId > 0 && shownChatId !== chat.chatId;
};
