import { type ChatLoadRestResult } from 'im.v2.provider.service.chat';
import {
	type RawFile,
	type RawMessage,
	type RawReaction,
	type RawSticker,
	type RawUser,
} from 'im.v2.provider.service.types';

export type LinesHistorySessionRest = {
	sessionId: number,
	canJoin: boolean,
	canVoteAsHead: boolean,
	sessionVoteHead: number,
	sessionCommentHead: string,
};

// Chat.load payload shape with the `session` block replaced by the header meta.
export type LinesHistoryRestResult = {
	...ChatLoadRestResult,
	session?: LinesHistorySessionRest,
	hasPrevPage: boolean,
};

export type LinesHistoryPageRestResult = {
	messages: RawMessage[],
	users: RawUser[],
	files: RawFile[],
	reactions: RawReaction[],
	additionalMessages: RawMessage[],
	stickers?: RawSticker[],
	hasPrevPage: boolean,
};

export type HistorySessionBlock = {
	...LinesHistorySessionRest,
	entityId: string,
};

export type HistoryLoadResult = {
	dialogId: string,
	chatId: number,
	sessionBlock: HistorySessionBlock,
	hasMoreHistory: boolean,
};
