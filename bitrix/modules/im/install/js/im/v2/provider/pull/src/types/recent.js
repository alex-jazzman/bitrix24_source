import { type RecentTypeItem } from 'im.v2.const';
import { type RawSticker, type RawCopilot } from 'im.v2.provider.service.types';

import { type RawChat, type RawFile, type RawUser, type RawMessage } from './common';
import { type RawReaction } from './message';

type RecentChat = RawChat & { dialogId: string };

export type RecentUpdateParams = {
	dialogId: string,
	chatId: number,
	parentChatId: number,
	additionalMessages: RawMessage[],
	chat: RecentChat,
	chats?: {[chatId: string]: RecentChat},
	counter: number,
	lastActivityDate: ?string,
	message: RawMessage,
	files: RawFile[],
	users: RawUser[],
	reactions: RawReaction[],
	stickers: RawSticker[],
	recentConfig: {
		chatId: number,
		sections: RecentTypeItem[],
	},
};

export type RecentPinChatParams = {
	active: boolean,
	additionalMessages: RawMessage[],
	chat: RecentChat,
	copilot: RawCopilot,
	dialogId: string,
	files: RawFile[],
	// Both facts are optional (EVENT-01): folderId names the folder whose pin set moved,
	// globalPinned is the new value of the overall flag. A missing field means that fact did
	// not change, so neither is derived from the other and neither has a default.
	folderId?: number,
	globalPinned?: boolean,
	message: RawMessage,
	recentConfig: {
		chatId: number,
		sections: RecentTypeItem[],
	},
	stickers: RawSticker[],
	users: RawUser[],
};

export type UserShowInRecentParams = {
	items: UserShowInRecentItem[],
};

export type RecentHideParams = {
	chatId: number,
	dialogId: string,
	lines: boolean,
	recentConfigToHide: {
		chatId: number,
		sections: RecentTypeItem[],
	}
};

type UserShowInRecentItem = {
	user: RawUser,
	date: string,
};
