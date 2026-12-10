import { Text } from 'main.core';
import { type AnalyticsOptions, sendData } from 'ui.analytics';

import { Core } from 'im.v2.application.core';
import { ChatType } from 'im.v2.const';
import { type ImModelChat, type ImModelCopilotRole } from 'im.v2.model';

import {
	AnalyticsCategory,
	AnalyticsEvent,
	AnalyticsSection,
	AnalyticsSubSection,
	AnalyticsTool,
} from '../const';
import { getCategoryByChat } from '../helpers/get-category-by-chat-type';
import { getChatType } from '../helpers/get-chat-type';
import { getProjectId } from '../helpers/get-collab-id';

type SendDataHandler = (data: AnalyticsOptions) => void;

const CHANNEL_AND_COMMENT_TYPES = new Set([
	ChatType.channel,
	ChatType.openChannel,
	ChatType.generalChannel,
	ChatType.comment,
]);

export class ChatClearHistory
{
	#sendData: SendDataHandler;

	constructor(sendDataHandler: SendDataHandler = sendData)
	{
		this.#sendData = sendDataHandler;
	}

	onClick(dialogId: string): void
	{
		const chat: ?ImModelChat = Core.getStore().getters['chats/get'](dialogId);
		if (!chat)
		{
			return;
		}

		const category = getCategoryByChat(chat);

		const params = {
			tool: AnalyticsTool.im,
			category,
			event: AnalyticsEvent.clickClearChatHistory,
			c_section: AnalyticsSection.chatSidebar,
			c_sub_section: AnalyticsSubSection.contextMenu,
			p1: `chatType_${getChatType(chat)}`,
			p5: `chatId_${chat.chatId}`,
		};

		const chatContext = this.#getChatContext(chat, category);
		if (chatContext)
		{
			params.p4 = chatContext;
		}

		this.#sendData(params);
	}

	// The project label follows the category, not the chat type: a chat nested in a collab reports its
	// project even though its own type is an ordinary one.
	#getChatContext(chat: ImModelChat, category: string): ?string
	{
		if (category === AnalyticsCategory.collab)
		{
			return getProjectId(chat);
		}

		if (CHANNEL_AND_COMMENT_TYPES.has(chat.type))
		{
			return `parentChatId_${chat.parentChatId}`;
		}

		if (chat.type === ChatType.copilot)
		{
			const role: ?ImModelCopilotRole = Core.getStore().getters['copilot/chats/getRole'](chat.dialogId);

			return role ? `role_${Text.toCamelCase(role.code)}` : null;
		}

		return null;
	}
}
