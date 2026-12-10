import { sendData } from 'ui.analytics';

import { Core } from 'im.v2.application.core';
import { getChatType } from '../helpers/get-chat-type';

import {
	AnalyticsCategory,
	AnalyticsEvent,
	AnalyticsSection,
	AnalyticsTool,
	AnalyticsType,
} from '../const';

import type { ImModelChat } from 'im.v2.model';

export class MessageDelete
{
	onNotFoundNotification({ dialogId }: {dialogId: string}): void
	{
		const chat: ImModelChat = Core.getStore().getters['chats/get'](dialogId);
		if (!chat)
		{
			return;
		}

		sendData({
			tool: AnalyticsTool.im,
			category: AnalyticsCategory.chatPopup,
			event: AnalyticsEvent.view,
			type: AnalyticsType.deletedMessage,
			p1: `chatType_${getChatType(chat)}`,
		});
	}

	/**
	 * The post a discussion grew from is gone, and the discussion opened under it closes. The dialog
	 * named here is that PARENT chat, not the comment chat, so its id is already the one the chat-id
	 * axis of the group asks for: p5 parentChatId_, p4 left to the project (ARD section 2.3).
	 */
	onDeletedPostNotification({ dialogId }: {dialogId: string}): void
	{
		const chat: ImModelChat = Core.getStore().getters['chats/get'](dialogId);

		sendData({
			tool: AnalyticsTool.im,
			category: AnalyticsCategory.chatPopup,
			event: AnalyticsEvent.view,
			type: AnalyticsType.deletedMessage,
			c_section: AnalyticsSection.comments,
			p1: `chatType_${chat.type}`,
			p5: `parentChatId_${chat.chatId}`,
		});
	}
}
