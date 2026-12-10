import { Core } from 'im.v2.application.core';
import { type ImModelChat, type ImModelCommentInfo } from 'im.v2.model';

import { ThreadEmptiness } from '../const';

/**
 * Whether a discussion has no reply yet, taken at the moment it was opened. The number comes from the
 * server aggregate `replyCount` - the very one the plate under the message shows - and not from
 * messageCount: that one counts the system root of the chat and is not lowered by deletions.
 *
 * `null` means the number never reached the client: the plate of the discussion was never loaded, so
 * the chat is known while the count of its replies is not. Such an open leaves the slot empty instead
 * of calling the discussion empty - an unknown count written as a zero would count a cold open as a
 * thread nobody has answered.
 */
export function getThreadEmptiness(chat: ImModelChat): ?string
{
	const store = Core.getStore();
	const postId: ?number = store.getters['messages/comments/getMessageIdByChatId'](chat.chatId);
	if (!postId)
	{
		return null;
	}

	const commentInfo: ImModelCommentInfo = store.getters['messages/comments/getByMessageId'](postId);

	return commentInfo.replyCount > 0 ? ThreadEmptiness.notEmpty : ThreadEmptiness.empty;
}
