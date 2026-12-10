import {ReactionType, ReactionUser, RawReaction} from '../../../../model/messages/src/reactions/types';
import {UserRole, UsersModelState} from '../../../../model/users/src/types';
import {DialogType, DialoguesModelState} from '../../../../model/dialogues/src/types';
import {MessageParams} from '../../../../model/messages/src/types/messages';
import {CopilotRecentItemData} from "../../../../controller/recent/copilot/types/recent";
import {RecentConfigSections} from "./recent";
import {RawFile, RawMessage, RawPin, RawUser} from "./common";
import {DialogId} from "../../../../types/common";
import {OpenlinesSessionModelState} from "../../../../model/dialogues/src/openlines/type";
import {BlockConfig, BaseBlockElementType} from "../../../../model/messages/src/types/block";

export type MessagesAutoDeleteDelayParams = {
	delay: number,
	chatId: number,
	dialogId: string,
};

export type AddReactionParams = {
	actualReactions: {
		reaction: RawReaction,
		usersShort: ReactionUser[]
	},
	reaction: ReactionType,
	userId: number,
	dialogId: string|number,
};

export type DeleteReactionParams = {
	actualReactions: {
		reaction: RawReaction,
		usersShort: ReactionUser[]
	},
	reaction: ReactionType,
	userId: number
};

type MessagePullHandlerMessageDeleteCompleteParams = {
	chatId: number,
	counter: number,
	dialogId: string | number,
	fromUserId: number,
	id: number,
	lastMessageViews: {
		messageId: number,
		firstViewers: Array<number>,
		countOfViewers: number,
	},
	muted: boolean,
	newLastMessage: {
		id: number,
		uuid: string,
		author_id: number,
		chat_id: number,
		date: string,
		isSystem: boolean,
		text: string,
		unread: boolean,
		viewedByOthers: boolean,
		viewed: boolean,
		params: object,
		files?: Array<any>,
	},
	params: object,
	senderId: number,
	text: string,
	toUserId: number,
	type: string,
	unread: boolean,
};

type MessagePullHandlerMessageDeleteV2Params = {
	chatId: number,
	counter: number,
	dialogId: string | number,
	fromUserId: number,
	lastMessageViews: {
		messageId: number,
		firstViewers: Array<number>,
		countOfViewers: number,
	},
	messages: Array<DeleteV2MessageObject>,
	muted: boolean,
	// only the events of a discussion chat carry it
	replyCount?: number,
	newLastMessage: NewLastMessageDataMessageDeleteV2Params,
	toUserId: number,
	unread: boolean,
	type: 'private' | 'chat',
	recentConfig: {
		chatId: number,
		sections: RecentConfigSections,
	},
};

export type NewLastMessageDataMessageDeleteV2Params = {
	id: number,
	uuid: string,
	author_id: number,
	chat_id: number,
	date: string,
	isSystem: boolean,
	text: string,
	unread: boolean,
	viewedByOthers: boolean,
	viewed: boolean,
	params: MessageParams,
	file?: object,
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
	// up to max(ID) and no cursor rollback by lastId. Old backend omits the flag (field optional).
	exact?: boolean,
	type: string,
	parentChatId: number,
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

type DeleteV2MessageObject = {
	completelyDeleted: boolean,
	id: number,
	params: MessageParams,
	senderId: number,
	text: string,
}

type MessagePullHandlerUpdateDialogParams = {
	dialogId: string | number,
	chatId?: number,
	message: {
		id: number,
		senderId: number,
	},
	counter: number,
	users?: Record<number, UsersModelState>,
	chat: Record<number, Partial<DialoguesModelState>>,
	userInChat: Record<number, Array<number>>,
	copilot: CopilotRecentItemData,
	messagesAutoDeleteConfigs: Array<MessagesAutoDeleteConfigs>
}

export type MessagesAutoDeleteConfigs = {
	chatId: number,
	delay: number,
}

declare type MessagePullHandlerUpdateParams = {
	id: number, // message id
	chatId: number,
	dialogId: DialogId,
	params: MessageParams,
	type: string,
	senderId?: number, // only open chat
	fromUserId?: number, // only private chat
	toUserId?: number, // only private chat
	text: string,
	textLegacy: string,
	block?: BlockConfig,
	files?: {[fileId: string]: RawFile} | [],
}

declare type MessagePullHandlerMessageParamsUpdateParams = {
	id: number, // message id
	chatId: number,
	params: MessageParams,
	type: string,
	senderId?: number, // only open chat
	fromUserId?: number, // only private chat
	toUserId?: number, // only private chat
}

declare type MessagePullHandlerPinAddParams = {
	additionalMessages: Array<RawMessage>,
	files: Array<RawFile>,
	pin: RawPin,
	users: Array<RawUser>
}

declare type MessagePullHandlerPinDeleteParams = {
	chatId: number,
	linkId: number,
	messageId: number
}

// the record of the personal mark comes under a key of its own, so a payload of the shared pin can
// never be taken for a personal one (CONTRACT-EVENT-01)
declare type MessagePullHandlerPersonalPinAddParams = {
	additionalMessages: Array<RawMessage>,
	files: Array<RawFile>,
	personalPin: RawPin,
	users: Array<RawUser>
}

declare type MessagePullHandlerPersonalPinDeleteParams = {
	id: number,
	chatId: number,
	messageId: number
}

declare type MessagePullHandlerAdditionalEntities = {
	additionalMessages: Array<RawMessage>,
	files: Array<RawFile>,
	messages: Array<RawMessage>,
	users: Array<RawUser>,
	reactions: any,
}

declare type MessagePullHandleAutoTaskStatus = {
	status: string,
	messageId: number, // anchor of the operation, counted by the backend over the surviving set
	// Null on the terminal refusal: the source message is already gone, so the event carries no chat.
	chatId: number | null,
	type: string, // type of the anchor message, not of the operation
	isPartial?: boolean, // sent with the task creation completion status only, absent everywhere else
}

declare type MessageAddParams = {
	chat?: {[chatId: string]: MessageAddParamsRawChat} | [],
	chatId: number,
	copilot: CopilotRecentItemData | null,
	counter: number,
	dateLastActivity: string,
	dialogId: string,
	files: {[fileId: string]: RawFile} | [],
	lines: OpenlinesSessionModelState | null,
	message: RawMessage,
	messagesAutoDeleteConfigs: { delay: number, chatId: number }[],
	multidialog: [],
	notify: boolean,
	recentConfig: {
		chatId: number,
		sections: RecentConfigSections,
	},
	skipRecentUpdate?: true,
	userBlockChat: {[chatId: string]: {[userId: string]: boolean}} | [],
	userInChat: {[chatId: string]: Array<number>} | [],
	users: {[userId: string]: RawUser} | null,
};


declare type MessagePullHandlerBlockAppendParams = {
	messageId: number,
	text: string,
	block: BaseBlockElementType,
	files?: Array<RawFile>,
}

declare type MessagePullHandlerBlockUpdateParams = {
	messageId: number,
	text: string,
	blockId: string,
	block: BaseBlockElementType,
	files?: Array<RawFile>,
}

declare type MessagePullHandlerBlockDeleteParams = {
	messageId: number,
	text: string,
	blockId: string,
}

export type MessageAddParamsRawChat = {
	ai_provider: null | string,
	avatar: string,
	backgroundId: string | null,
	call: number,
	call_number: string,
	color: string,
	counter: number,
	contains_collaber: boolean,
	date_create: string,
	description: string,
	dialogId: string,
	entity_data_1: string,
	entity_data_2: string,
	entity_data_3: string,
	entityId: string,
	entity_type: string,
	entity_link: { type: string, url: string },
	extranet: boolean,
	id: number,
	isNew: boolean,
	manager_list: number[],
	message_count: number,
	message_type: string,
	muteList: number[],
	name: string,
	owner: number,
	parent_chat_id: number,
	parent_Message_id: number,
	// the aggregate of the replies of a discussion, beside the legacy message_count
	replyCount?: number,
	permissions: {
		canPost: UserRole,
		manageUsersAdd: UserRole,
		manageUsersDelete: UserRole,
		manageUi: UserRole,
		manageSettings: UserRole,
		manageMessages: UserRole
	}
	public: string,
	role: string,
	type: DialogType
}
