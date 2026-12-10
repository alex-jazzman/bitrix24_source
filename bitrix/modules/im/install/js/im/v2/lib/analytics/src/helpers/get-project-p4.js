import { ChatType } from 'im.v2.const';

import { type ImModelChat } from 'im.v2.model';

import { AnalyticsCategory } from '../const';
import { getCategoryByChatType } from './get-category-by-chat-type';
import { getProjectId } from './get-collab-id';

/**
 * The project label an emitter puts in p4: the project of the subtree the chat lies in, whatever
 * category that chat is counted under. The two axes answer different questions - the comments of a
 * channel stay in category `channel` and still name the project they lie in (label-matrix.php rows
 * 6 and 9), so the category is no gate for this slot.
 *
 * A channel is the one kind left out of the rule: its rows name the parent chat instead (row 5).
 * The comments under a channel are no channel themselves, hence the exception for them - they share
 * the category of a channel and nothing else.
 */
export function getProjectP4(chat: ImModelChat): ?string
{
	if (isChannelChat(chat))
	{
		return null;
	}

	return getProjectId(chat);
}

function isChannelChat(chat: ImModelChat): boolean
{
	return getCategoryByChatType(chat.type) === AnalyticsCategory.channel && chat.type !== ChatType.comment;
}
