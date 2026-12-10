import { Loc } from 'main.core';

import { ChatType } from 'im.v2.const';
import { CollabManager } from 'im.v2.lib.collab';

const SubtitleByChatType: { [string]: () => string } = {
	[ChatType.openChannel]: () => Loc.getMessage('IM_SEARCH_ITEM_OPEN_CHANNEL_TYPE_GROUP'),
	[ChatType.generalChannel]: () => Loc.getMessage('IM_SEARCH_ITEM_OPEN_CHANNEL_TYPE_GROUP'),
	[ChatType.channel]: () => Loc.getMessage('IM_SEARCH_ITEM_PRIVATE_CHANNEL_TYPE_GROUP'),
	[ChatType.collab]: () => CollabManager.getSearchItemSubtitleText(),
	[ChatType.tasks]: () => Loc.getMessage('IM_SEARCH_ITEM_TASK_COMMENTS_TYPE'),
	[ChatType.taskComments]: () => Loc.getMessage('IM_SEARCH_ITEM_TASK_COMMENTS_TYPE'),
	[ChatType.comment]: () => Loc.getMessage('IM_SEARCH_ITEM_COMMENT_TYPE'),
	[ChatType.lines]: () => Loc.getMessage('IM_SEARCH_ITEM_OPENLINE_TYPE'),
	[ChatType.calendar]: () => Loc.getMessage('IM_SEARCH_ITEM_CALENDAR_TYPE'),
};

/**
 * Subtitle of the chat type shared by both search blocks: the type of a chat is signed the same way in the
 * rows of the chats and in the rows of the messages.
 *
 * The set of the types is open - the server names a chat by any entity it knows - so an unrecognized code
 * gets no subtitle at all, and neither does a plain group chat. Unfolding that default belongs to the
 * caller: the row of the chat search signs a group chat the way it always has, and the row of a message
 * leaves it unsigned.
 */
export function getChatTypeSubtitle(chatType: string): ?string
{
	return SubtitleByChatType[chatType]?.() ?? null;
}
