import { Core } from 'im.v2.application.core';
import { ChatType, type ChatTypeItem } from 'im.v2.const';

import type { ImModelChat } from 'im.v2.model';

import { AnalyticsCategory, PROJECT_CHAT_TYPE } from '../const';
import { getProjectCollabChatId } from './get-collab-id';

export function getCategoryByChatType(type: ChatTypeItem): $Values<typeof AnalyticsCategory>
{
	switch (type)
	{
		case ChatType.channel:
		case ChatType.openChannel:
		case ChatType.comment:
		case ChatType.generalChannel:
			return AnalyticsCategory.channel;
		case ChatType.copilot:
			return AnalyticsCategory.copilot;
		case ChatType.videoconf:
			return AnalyticsCategory.videoconf;
		case ChatType.collab:
		case PROJECT_CHAT_TYPE:
			return AnalyticsCategory.collab;
		default:
			return AnalyticsCategory.chat;
	}
}

export function getCategoryByChat(chat: ImModelChat): $Values<typeof AnalyticsCategory>
{
	// A comment chat is counted in the category of the chat it belongs to: the comments of a channel
	// stay 'channel', and a discussion of any other chat lands in the category of its parent, project
	// subtree included (LBL-01, rows 6 and 8-9). Discussions are told apart from the comments of a
	// channel by the chat-type axis inside that category, not by a category of their own.
	const categoryChat = getCategoryChat(chat);
	const intrinsicCategory = getCategoryByChatType(categoryChat.type);

	// Channel-like chats keep their intrinsic category even inside a project (chat-type priority).
	if (intrinsicCategory === AnalyticsCategory.channel)
	{
		return intrinsicCategory;
	}

	if (getProjectCollabChatId(categoryChat) !== null)
	{
		return AnalyticsCategory.collab;
	}

	return intrinsicCategory;
}

/**
 * The chat whose type decides the category: the parent for a comment chat, the chat itself for every
 * other one. A comment chat whose parent is missing from the store keeps its own type, counted as
 * 'channel' - the category its rows carried before threads existed.
 */
function getCategoryChat(chat: ImModelChat): ImModelChat
{
	if (chat.type !== ChatType.comment || !chat.parentChatId)
	{
		return chat;
	}

	const parentChat: ?ImModelChat = Core.getStore().getters['chats/getByChatId'](chat.parentChatId);

	return parentChat ?? chat;
}
