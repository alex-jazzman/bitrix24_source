import { type JsonObject } from 'main.core';

import { type RecentTypeItem } from 'im.v2.const';
import {
	type RawChat,
	type RawFile,
	type RawUser,
	type RawMessage,
	type RawMultidialog,
	type RawLines,
	type MultipleRawMessage,
	type RawBlock,
} from './common';

export type MessageAddParams = {
	chat?: {[chatId: string]: RawChat} | [],
	chatId: number,
	counter: number,
	dateLastActivity: string,
	dialogId: string | number,
	files: {[fileId: string]: RawFile} | [],
	isNonAnswered?: boolean,
	lines: RawLines | null,
	message: RawMessage,
	notify: boolean,
	skipRecentUpdate?: true,
	userBlockChat: {[chatId: string]: {[userId: string]: boolean}} | [],
	userInChat: {[chatId: string]: number[]} | [],
	users: {[userId: string]: RawUser} | null,
	messagesAutoDeleteConfigs: { delay: number, chatId: number }[],
	recentConfig: {
		chatId: number,
		sections: RecentTypeItem[],
	},
	stickers: RawSticker[]
};

export type MessageUpdateParams = {
	chatId: number,
	dialogId: string,
	id: number,
	// Comes only while editing files is available on the server; the composition itself always
	// arrives as ids in params.FILE_ID, an empty array included.
	files?: {[fileId: string]: RawFile},
	params: {
		IS_EDITED: 'Y' | 'N',
		FILE_ID?: number[],
	},
	senderId: number,
	text: string,
	textLegacy: string,
	type: string,
	block: RawBlock | null,
};

export type LastMessageViewsParams = {
	countOfViewers: number,
	firstViewers: Array<{
		id: number,
		name: string,
		avatar: string
	}>,
	messageId: number,
}

export type PrepareDeleteMessageParams = Partial<MessageDeleteCompleteParams> & {
	messages?: MultipleRawMessage[],
}

export type MultipleMessageDeleteParams = {
	chatId: number,
	counter: number,
	dialogId: number,
	lastMessageViews?: LastMessageViewsParams,
	newLastMessageViews?: Object,
	messages: MultipleRawMessage[],
	muted: boolean,
	unread: boolean,
	newLastMessage?: RawMessage,
	type: string,
	parentChatId: number,
	// present only when the deletion happened inside a discussion chat (EVENT-01)
	replyCount?: number,
	recentConfig: {
		chatId: number,
		sections: RecentTypeItem[],
	},
};

export type MessageDeleteCompleteParams = {
	chatId: number,
	dialogId: string,
	counter: number,
	unread: boolean,
	muted: boolean,
	id: number,
	lastMessageViews?: LastMessageViewsParams,
	newLastMessage?: RawMessage,
	params: Object<string, any>,
	senderId: number,
	text: string,
	type: string,
};

export type MessageDeleteParams = {
	chatId: number,
	dialogId: string,
	id: number,
	params: {
		IS_DELETED: 'Y' | 'N'
	},
	senderId: number,
	text: string,
	type: string
};

export type MessageDeletePreparedParams = {
	id: number,
	dialogId: number,
	senderId: number,
}

export type MessageDeleteCompletePreparedParams = {
	counter: number,
	newLastMessage: RawMessage,
	lastMessageViews: LastMessageViewsParams,
} & MessageDeletePreparedParams

export type DialogUpdateFieldsParams = {
	counter: number,
	lastMessageId?: number,
	lastMessageViews?: LastMessageViewsParams,
}

export type ReadMessageParams = {
	chatId: number,
	counter: number,
	dialogId: string,
	lastId: number,
	lines: boolean,
	muted: boolean,
	unread: boolean,
	viewedMessages: number[],
	// Exact read (Feed->IM sync): clear indication for EXACTLY viewedMessages, no sweep
	// up to max(ID) and no cursor rollback by lastId. Old backend omits the flag (prior behavior).
	exact?: boolean,
	type: string,
	parentChatId: number,
	recentConfig: {
		chatId: number,
		sections: RecentTypeItem[],
	},
};

export type MessageParams = {
	chat?: {[chatId: string]: RawChat} | [],
	chatId: number,
	counter: number,
	dateLastActivity: string,
	dialogId: string,
	files: {[fileId: string]: RawFile} | [],
	lines: boolean,
	message: RawMessage,
	multidialog: RawMultidialog,
	notify: boolean,
	skipRecentUpdate?: true,
	userBlockChat: {[chatId: string]: {[userId: string]: boolean}} | [],
	userInChat: {[chatId: string]: number[]} | [],
	users: {[userId: string]: RawUser} | null,
};

export type MessageChatParams = {
	chat?: {[chatId: string]: RawChat} | [],
	chatId: number,
	counter: number,
	dateLastActivity: string,
	dialogId: string,
	files: {[fileId: string]: RawFile} | [],
	lines: boolean,
	message: RawMessage,
	multidialog: RawMultidialog,
	notify: boolean,
	skipRecentUpdate?: true,
	userBlockChat: {[chatId: string]: {[userId: string]: boolean}} | [],
	userInChat: {[chatId: string]: number[]} | [],
	users: {[userId: string]: RawUser} | null,
};

export type ReadMessageChatParams = {
	chatId: number,
	counter: number,
	dialogId: string,
	lastId: number,
	lines: boolean,
	muted: boolean,
	unread: boolean,
	viewedMessages: number[],
	type: string,
	parentChatId: number,
};

export type UnreadMessageParams = {
	chatId: number,
	counter: number,
	dialogId: string,
	lines: boolean,
};

export type ReadMessageOpponentParams = {
	chatId: number,
	chatMessageStatus: string,
	date: string,
	dialogId: string,
	lastId: number,
	userId: number,
	userName: string,
	viewedMessages: number[]
};

export type PinAddParams = {
	files: {[fileId: string]: RawFile} | [],
	pin: {
		authorId: number,
		chatId: number,
		dateCreate: string,
		id: number,
		messageId: number
	},
	additionalMessages: RawMessage[],
	reminders: Object | [],
	users: RawUser[]
};

export type PinDeleteParams = {
	chatId: number,
	linkId: number,
	messageId: number
};

// Both personal pin events are addressed and reach the owner of the mark alone.
export type PersonalPinAddParams = {
	files: {[fileId: string]: RawFile} | [],
	personalPin: {
		authorId: number,
		chatId: number,
		dateCreate: string,
		id: number,
		messageId: number
	},
	additionalMessages: RawMessage[],
	users: RawUser[]
};

export type PersonalPinDeleteParams = {
	id: number,
	chatId: number,
	messageId: number
};

export type AddReactionParams = {
	actualReactions: {
		reaction: RawReaction,
		usersShort: ReactionUser[]
	},
	reaction: string,
	userId: number,
	dialogId: string
};

export type DeleteReactionParams = {
	actualReactions: {
		reaction: RawReaction,
		usersShort: ReactionUser[]
	},
	reaction: string,
	userId: number
};

export type RawReaction = {
	messageId: number,
	reactionCounters: {[reactionType: string]: number},
	reactionUsers: {[reactionType: string]: number[]},
	ownReactions?: string[]
};

export type MessageBlockElementAppendParams = {
	chatId: number,
	element: JsonObject,
	messageId: number,
	text: string,
	files: {[fileId: string]: RawFile} | [],
};

export type MessageBlockElementUpdateParams = {
	chatId: number,
	element: JsonObject,
	elementId: string,
	messageId: number,
	text: string,
	files: {[fileId: string]: RawFile} | [],
};

export type MessageBlockElementDeleteParams = {
	chatId: number,
	elementId: string,
	messageId: number,
	text: string
};

type ReactionUser = {
	id: number,
	name: string,
	avatar: string
};

type RawStickerPackType = 'vendor' | 'custom';

type RawSticker = {
	id: number,
	packId: number,
	packType: RawStickerPackType,
	type: 'image',
	uri: string,
	width: number,
	height: number,
	sort: number,
};
