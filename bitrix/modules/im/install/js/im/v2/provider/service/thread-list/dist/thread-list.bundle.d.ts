/* eslint-disable */
type ThreadListResponse = {
	threads: RawThreadListItem[];
	hasNextPage: boolean;
	nextOffset: number;
	messages?: BX.JsonObject[];
	users?: BX.JsonObject[];
	files?: BX.JsonObject[];
};

type RawThreadListItem = {
	chatId: number;
	dialogId: string;
	parentMessageId: number;
	messageCount: number;
	replyCount: number;
	unreadCount: number;
	lastMessageDate: string;
	lastUserIds: number[];
	isUserSubscribed: boolean;
};

declare namespace BX.Messenger.v2.Service {
	class ThreadListService {
		constructor({ dialogId }: {
			dialogId: string;
		});
		loadFirstPage(): Promise<void>;
		reloadFirstPage(): Promise<void>;
		/**
		 * The pagination is by offset and not by cursor: the order follows what this reader has left
		 * unread and shifts as they read. The offset comes from the answer and not from the number of
		 * cells held: the server drops empty and unreachable threads out of the window it read them in,
		 * so a page walked fifty places can hand back three cells - or none at all.
		 */
		loadNextPage(): Promise<void>;
		refreshLoadedPages(): Promise<void>;
		/**
		 * API-03, the only bulk way to clear the unread of threads: leaving a thread-capable parent does
		 * not auto-clear them the way leaving a channel does.
		 *
		 * The optimistic clearing and its rollback live here and not in the shared comments service: its
		 * three methods serve channels too and have no rollback of their own.
		 */
		readAll(): Promise<void>;
		requestPage(offset: number): Promise<void>;
		requestPageData(offset: number): Promise<ThreadListResponse>;
		requestReadAll(): Promise<void>;
		updateModels(response: ThreadListResponse): Promise<void>;
		updateRelatedModels(response: ThreadListResponse): Promise<void>;
	}
}
