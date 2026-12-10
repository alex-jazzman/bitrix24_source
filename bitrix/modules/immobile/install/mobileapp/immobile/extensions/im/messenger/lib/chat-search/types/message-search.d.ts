import { UsersModelState } from '../../../model/users/src/types';

declare global
{
	type MessageSearchSort = 'relevance' | 'date';

	type MessageSearchAuthor = {
		id: number,
		name: string,
	};

	type MessageSearchChat = {
		title: string | null,
		type: string,
	};

	type MessageSearchSnippetSegment = {
		text: string,
		highlighted: boolean,
	};

	type MessageSearchParent = {
		chatId: number,
		dialogId: string,
		title: string,
		postId: number,
	};

	/** A search result row as it comes from im.v2.Search.Message.search */
	type MessageSearchRow = {
		messageId: number,
		chatId: number,
		dialogId: string,
		date: string,
		author: MessageSearchAuthor,
		chat: MessageSearchChat,
		snippet: Array<MessageSearchSnippetSegment>,
		parent: MessageSearchParent | null,
	};

	type MessageSearchResponse = {
		messages: Array<MessageSearchRow>,
		users: Array<UsersModelState>,
		hasNextPage: boolean,
		nextOffset: number,
	};

	type MessageSearchError = Array<{ code: string, message: string }> | Error;

	type MessageSearchState = {
		items: Array<MessageSearchRow>,
		sort: MessageSearchSort,
		loading: boolean,
		hasNextPage: boolean,
		error: MessageSearchError | null,
	};
}

export {};
