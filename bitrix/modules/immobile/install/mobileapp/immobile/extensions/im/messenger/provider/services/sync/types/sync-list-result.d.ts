import { DialogId } from '../../../../types/common';
import { MessagesAutoDeleteConfigs } from '../../../pull/base/types/message';
import { UserRole } from '../../../../model/users/src/types';
import { DialogType } from '../../../../model/dialogues/src/types';
import {
	ChatsCopilotDataItem,
	CopilotRoleData,
	MessageCopilotDataItem,
} from '../../../../model/dialogues/src/copilot/types';
import {StickerState} from "../../../../model/sticker-pack/src/types";
import {RecentConfig} from "../../../../controller/recent/config/types";
import {RecentConfigSections} from "../../../pull/base/types/recent";

declare type SyncListResult = {
	chatSync: {
		addedChats: Record<string, number> | [],
		addedRecent: Record<string, number> | [],
		completeDeletedChats: Record<string, number> | [],
		deletedChats: Record<string, number> | [],
		hiddenHistoryChats?: Array<DialogId>,
		// the last hidden message of every chat of hiddenHistoryChats; 0 means the whole history went
		hiddenHistoryBorders?: Record<DialogId, number>,
	},
	chats: Array<SyncRawChat>,
	// optional: a server without the section does not send the key at all.
	// Cells of several parent chats arrive in one array.
	commentInfo?: Array<CommentInfoModelState>,
	copilot: null | CopilotSyncData,
	dialogIds: Record<number, string> | [],
	navigationData: {
		lastServerDate: string | null, // null only when the log is empty on server
		hasMore: boolean,
		lastId: number | null,
	},
	files: Array<SyncRawFile>,
	reactions: Array<SyncRawReaction>,
	messages: Array<SyncRawMessage>,
	additionalMessages: Array<SyncRawMessage>,
	messagesAutoDeleteConfigs: Array<MessagesAutoDeleteConfigs>, // use only in vuex
	messageSync: {
		addedMessages: Record<number, number> | [],
		completeDeletedMessages: Record<number, number> | [],
		updatedMessages: Record<number, number> | []
	},
	pinSync: {
		addedPins: Record<number, number> | [],
		deletedPins: Record<number, number> | [],
	},
	pins: Array<SyncRawPin>,
	// optional: a server that does not know the personal pin sends neither key.
	// The keys above keep the meaning of the shared set only (CONTRACT-DTO-03)
	personalPinSync?: {
		addedPins: number[],
		deletedPins: number[],
	},
	personalPins?: Array<SyncRawPin>,

	recentItems: Array<SyncRawRecentItem>,
	users: Array<SyncRawUser>,
	usersShort: Array<SyncRawShortUser>,
	userSync: {
		// updatedUsers is informational only; the client relies on the 'users' section
		// (full profile + active flag) rather than this list. Part of backend DTO-01 contract — do not remove.
		updatedUsers: number[],
		deletedUsers: number[],
	} | null,
	stickers: Array<StickerState>,
	recentConfigs: Array<{
		chatId: number,
		sections: RecentConfigSections,
	}>
}

export type SyncRequestResultReceivedEvent = {
	uuid: string,
	result: SyncListResult,
}

export type CopilotSyncData = {
	aiProvider: string,
	chats: Array<ChatsCopilotDataItem> | null,
	messages: Array<MessageCopilotDataItem> | null,
	roles: Record<string, CopilotRoleData> | null,
	engines: object,
}

export type SyncRawMessage = {
	author_id: number,
	chat_id: number,
	date: string,
	forward: {
		id: string,
		userId: number,
		chatTitle: string | null,
		chatType: DialogType,
	},
	id: number,
	isSystem: boolean,
	params: Object | [],
	text: string,
	unread: boolean,
	uuid: string | null,
	viewed: boolean,
	viewedByOthers: boolean
};

export type SyncRawChat = {
	avatar: string,
	color: string,
	// the server counts a chat again only after a cleanup hid a part of its history (im/lib/V2/Sync/ChatsSync.php)
	counter?: number,
	containsCollaber: boolean,
	dateCreate: string,
	description: string,
	dialogId: string,
	diskFolderId: number,
	entityData1: string,
	entityData2: string,
	entityData3: string,
	entityId: string,
	entityType: string,
	entityLink: { type: string, url: string, id: string },
	extranet: boolean,
	id: number,
	isNew: boolean,
	lastId: number,
	lastMessageId: number,
	lastMessageViews: {
		countOfViewers: number,
		firstViewers: Array<{
			date: string,
			userId: number,
			userName: string
		}>,
		messageId: number
	},
	managerList: number[],
	markedId: number,
	messageCount: number,
	messageType: string,
	muteList: number[],
	name: string,
	optionalParams: [],
	owner: number,
	parentChatId: number,
	parentMessageId: number,
	permissions: {
		canPost: UserRole,
		manageUsersAdd: UserRole,
		manageUsersDelete: UserRole,
		manageUi: UserRole,
		manageSettings: UserRole,
		manageMessages: UserRole
	},
	public: string,
	role: string,
	type: DialogType,
	unreadId: number,
	userCounter: number
};

export type SyncRawFile = {
	authorId: number,
	authorName: string,
	chatId: number,
	date: string,
	extension: string,
	id: number,
	image: {
		height: number,
		width: number,
	},
	name: string,
	progress: number,
	size: number,
	status: string,
	type: string,
	urlDownload: string,
	urlPreview: string,
	urlShow: string,
	viewerAttrs: {
		actions: string,
		imChatId: number,
		objectId: string,
		src: string,
		title: string,
		viewer: null | string,
		viewerGroupBy: string,
		viewerResized: null | string,
		viewerType: string
	}
};

export type SyncRawPin = {
	authorId: number,
	chatId: number,
	dateCreate: string,
	id: number,
	messageId: number,
};

export type SyncRawReaction = {
	messageId: number,
	ownReactions?: Array<string>,
	reactionCounters: { [reactionType: string]: number },
	reactionUsers: { [reactionType: string]: Array<number> },
};

export type SyncReaction = SyncRawReaction & {
	dialogId: string,
};

export type SyncRawUser = {
	absent: false | string,
	active: boolean,
	avatar: string,
	avatarHr: string,
	birthday: string,
	bot: boolean,
	botData?: {
		code: string,
		isHidden: boolean,
		isSupportOpenline: boolean,
		type: string,
	},
	color: string,
	connector: boolean,
	departments: Array<number>,
	desktopLastDate: false | string,
	externalAuthId: string,
	extranet: boolean,
	firstName: string,
	gender: 'M' | 'F',
	id: number,
	idle: false | string,
	lastActivityDate: false | string,
	lastName: string,
	mobileLastDate: false | string,
	name: string,
	network: boolean,
	phones: false | { personal_mobile: string },
	status: string,
	workPosition: string,
	type: string,
};

export type SyncRawShortUser = {
	id: number,
	name: string,
	avatar: string,
	color: string,
	type: string,
};

export type SyncRawRecentItem = {
	chatId: number,
	dateLastActivity: string,
	dateUpdate: string,
	dialogId: string,
	messageId: number,
	pinned: boolean,
	unread: boolean,
};

export type SyncLoadServiceLoadPageResult = {
	hasMore: boolean,
	lastServerDate: string,
	lastId: number | null,
	addedMessageIdList: Array<number>,
	deletedChatIdList: Array<number>,
	deletedMessageIdList: Array<number>,
};
