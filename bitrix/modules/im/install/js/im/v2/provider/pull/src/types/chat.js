import { type JsonObject } from 'main.core';

import { type InputActionType } from 'im.v2.lib.input-action';
import { type RecentTypeItem, type Relation, type ParentChatIdType } from 'im.v2.const';

import { type RawChat, type RawFile, type RawMessage, type RawUser } from './common';

export type ChatOwnerParams = {
	chatId: number,
	dialogId: string,
	userId: number
};

export type ChatManagersParams = {
	chatId: number,
	dialogId: string,
	list: number[]
};

export type ChatUserAddParams = {
	chatId: number,
	dialogId: string,
	chatTitle: string,
	chatOwner: number,
	chatExtranet: boolean,
	containsCollaber: boolean,
	users: {[userId: string]: RawUser},
	newUsers: number[],
	userCount: number,
	guestCount: number,
	relations: Relation[],
};

export type ChatUserLeaveParams = {
	chatId: number,
	chatTitle: string,
	dialogId: string,
	message: string,
	userCount: number,
	guestCount: number,
	userId: number,
	chatExtranet: boolean,
	containsCollaber: boolean,
	relations: Relation[],
};

export type StartWritingParams = {
	dialogId: string,
	userId: number,
	userName: string
};

export type InputActionNotifyParams = {
	dialogId: string,
	userId: number,
	userName: string,
	type: InputActionType,
	statusMessageCode: string | null,
	userFirstName: string | null,
	duration: number | null,
};

export type ChatUnreadParams = {
	chatId: number,
	dialogId: string,
	chat: RawChat,
	message: RawMessage,
	files: RawFile[],
	users: RawUser[],
	active: boolean,
	muted: boolean,
	counter: number,
	markedId: number | "0",
	lines: boolean,
	isNonAnswered?: boolean,
	parentChatId: number,
	lastActivityDate: ?string,
	recentConfig: {
		chatId: number,
		sections: RecentTypeItem[],
	},
};

export type ChatMuteNotifyParams = {
	chatId: number,
	dialogId: string,
	chat: RawChat,
	message: RawMessage,
	files: RawFile[],
	users: RawUser[],
	muted: boolean,
	mute: boolean,
	counter: number,
	lines: boolean,
	unread: boolean,
	parentChatId: number,
	recentConfig: {
		chatId: number,
		sections: RecentTypeItem[],
	},
};

export type ChatRenameParams = {
	chatId: number,
	name: string,
	isDefault?: boolean
};

export type ChatAvatarParams = {
	chatId: number,
	avatar: string
};

export type ChatHideParams = {
	dialogId: string,
	chatId: string,
	lines: Object | false,
};

export type ChatConvertParams = {
	dialogId: string,
	oldType: string,
	newType: string,
	newPermissions: JsonObject,
	newTypeParams: ?JsonObject,
};

export type ChatDeleteParams = {
	dialogId: string,
	chatId: number,
	userId: string,
	type: string,
	parentChatId: number,
};

export type MessagesAutoDeleteDelayParams = {
	chatId: number,
	dialogId: string,
	delay: number,
};

export type ChatReadAllParams = {
	recentSection: RecentTypeItem,
	parentChatId: ParentChatIdType,
};

// chatHistoryDeletedForSelf and chatHistoryDeletedForAll differ by their recipients, not by their
// payload: lastId is the border the history was cleared up to in both of them. counter is what the
// recipient has left unread after the cleanup; a recipient with no counter row of their own - a
// reader of an open chat - gets no such field.
export type ChatHistoryDeletedParams = {
	chatId: number,
	dialogId: string,
	lastId: number,
	counter?: number,
};
