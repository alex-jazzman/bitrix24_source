import { ChatType } from 'im.v2.const';

import { type ImModelChat } from 'im.v2.model';

/**
 * The chat-id axis (p5) of an event: a discussion names the chat it hangs on, every other chat names
 * itself (ARD section 2.3, the whole `chatType_comment` group). The id of the comment chat itself is
 * deliberately dropped - p4 is left to the project, and counting discussions one by one is outside
 * the contract.
 */
export function getChatIdParam(chat: ImModelChat): string
{
	if (chat.type === ChatType.comment && chat.parentChatId)
	{
		return `parentChatId_${chat.parentChatId}`;
	}

	return `chatId_${chat.chatId}`;
}
