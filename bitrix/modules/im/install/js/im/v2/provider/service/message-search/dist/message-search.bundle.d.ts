/* eslint-disable */
type MessageSearchParams = {
	query: string;
	sort: MessageSearchSort;
	offset: number;
	limit: number;
};

type MessageSearchSort = 'relevance' | 'date';

type MessageSearchResult = {
	messages: MessageSearchItem[];
	users: BX.JsonObject[];
	hasNextPage: boolean;
	nextOffset: number;
};

type MessageSearchItem = {
	messageId: number;
	chatId: number;
	dialogId: string;
	date: string;
	author: MessageSearchItemAuthor;
	chat: MessageSearchItemChat;
	snippet: SnippetSegment[];
	parent: MessageSearchItemParent | null;
};

type MessageSearchItemAuthor = {
	id: number;
	name: string;
};

type MessageSearchItemChat = {
	title: string | null;
	type: string;
};

type SnippetSegment = {
	text: string;
	highlighted: boolean;
};

type MessageSearchItemParent = {
	chatId: number;
	dialogId: string;
	title: string;
	postId: number;
};

declare namespace BX.Messenger.v2.Service {
	class MessageSearchService {
		search({ query, sort, offset, limit }: MessageSearchParams): Promise<MessageSearchResult>;
		/**
		 * The authors of a portion, put into the store as a separate step: whoever asked for the portion is
		 * the only one who knows whether its answer is still the current one, and the users of an answer
		 * nobody is going to draw have no business being written into the model.
		 */
		addUsersToModel(users: BX.JsonObject[]): Promise<void>;
	}
}
