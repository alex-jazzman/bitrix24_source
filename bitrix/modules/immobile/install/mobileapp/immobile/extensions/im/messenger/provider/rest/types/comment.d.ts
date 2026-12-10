import { DialogId } from '../../../types/common';
import { MessagesModelState } from '../../../model/messages/src/types/messages';
import { UsersModelState } from '../../../model/users/src/types';
import { FilesModelState } from '../../../model/files/src/types';

declare type ThreadListRequestOptions = {
	dialogId: DialogId,
	limit?: number,
	offset?: number,
};

declare type ThreadListRequestParams = {
	dialogId: string,
	limit?: number,
	offset?: number,
};

/**
 * DTO-04: one cell of the thread list. replyCount is the actual aggregate of the replies and the
 * cell is signed by it; messageCount rides along for diagnostics and is not a sign of a non-empty
 * thread, so the client makes no correction of its own.
 */
declare type ThreadListItem = {
	chatId: number,
	dialogId: string,
	parentMessageId: number,
	messageCount: number,
	replyCount: number,
	unreadCount: number,
	lastMessageDate: string,
	lastUserIds: number[],
	isUserSubscribed: boolean,
};

/**
 * The popup block of the answer carries the root messages, their authors and files. There is no
 * chats key in it: the cell holds chatId and dialogId of the thread by itself.
 */
declare type ThreadListResponse = {
	threads: ThreadListItem[],
	hasNextPage: boolean,
	nextOffset: number,
	messages?: MessagesModelState[],
	users?: UsersModelState[],
	files?: FilesModelState[],
};
