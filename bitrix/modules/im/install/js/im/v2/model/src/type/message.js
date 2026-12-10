import { type JsonObject } from 'main.core';

import {
	MessageComponent,
	type AttachConfig,
	type ChatTypeItem,
	type CopilotSimpleReasoningPlan,
	type KeyboardButtonConfig,
} from 'im.v2.const';

export type Message = {
	id: number | string,
	temporaryId?: string,
	chatId: number,
	authorId: number,
	date: Date,
	text: string,
	unread: boolean,
	viewed: boolean,
	viewedByOthers: boolean,
	sending: boolean,
	error: boolean,
	notDelivered: boolean,
	sendingTs: number,
	componentId: $Values<typeof MessageComponent>,
	componentParams: Object,
	forward: {
		userId: number,
		id: string,
		chatTitle: string | null,
		chatType: ChatTypeItem,
		parentChatId: number,
		parentMessageId: number,
		parentChatType: ChatTypeItem | null,
	},
	files: number[],
	attach: AttachConfig[] | boolean | string,
	keyboard: KeyboardButtonConfig[],
	isEdited: boolean,
	replyId: number,
	isDeleted: boolean,
	removeLinks: boolean,
	copilotRole?: string,
	langfuseTraceId?: string,
	sticker: boolean,
	copilotSimpleReasoningPlan: CopilotSimpleReasoningPlan | null,
	canRegenerate: boolean,
};

export type RawMessage = {
	authorId: number,
	author_id: number,
	chatId: number,
	chat_id: number,
	date: string,
	id: number,
	templateId?: string,
	isSystem: boolean,
	params: JsonObject,
	stickerParams: JsonObject | null,
	replaces: Array,
	text: string,
	unread: boolean,
	uuid: string | null,
	viewed: boolean,
	viewedByOthers: boolean,
};

export type CommentInfo = {
	chatId: number,
	lastUserIds: number[],
	messageCount: 0,
	replyCount: number,
	messageId: number,
	isUserSubscribed: boolean,
};

export type PersonalPin = {
	id: number,
	messageId: number,
	chatId: number,
	authorId: number,
	dateCreate: string, // ISO 8601
};
