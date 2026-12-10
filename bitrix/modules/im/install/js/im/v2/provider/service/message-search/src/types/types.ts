import { type JsonObject } from 'main.core';

export type MessageSearchSort = 'relevance' | 'date';

export type MessageSearchParams = {
	query: string,
	sort: MessageSearchSort,
	offset: number,
	limit: number,
};

export type SnippetSegment = {
	text: string,
	highlighted: boolean,
};

export type MessageSearchItemAuthor = {
	id: number,
	name: string,
};

export type MessageSearchItemChat = {
	title: string | null,
	type: string,
};

export type MessageSearchItemParent = {
	chatId: number,
	dialogId: string,
	title: string,
	postId: number,
};

export type MessageSearchItem = {
	messageId: number,
	chatId: number,
	dialogId: string,
	date: string,
	author: MessageSearchItemAuthor,
	chat: MessageSearchItemChat,
	snippet: SnippetSegment[],
	parent: MessageSearchItemParent | null,
};

export type MessageSearchResult = {
	messages: MessageSearchItem[],
	users: JsonObject[],
	hasNextPage: boolean,
	nextOffset: number,
};
