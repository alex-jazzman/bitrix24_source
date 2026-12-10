import { type RawSession } from 'imopenlines.v2.provider.service';

import {
	type RawChat,
	type RawCollabInfo,
	type RawCommentInfo,
	type RawCopilot,
	type RawFile,
	type RawMessage,
	type RawMessagesAutoDeleteConfig,
	type RawPersonalPin,
	type RawPin,
	type RawReaction,
	type RawShortUser,
	type RawTariffRestrictions,
	type RawUser,
} from 'im.v2.provider.service.types';

export type ChatLoadRestResult = {
	additionalMessages: RawMessage[],
	chat: RawChat,
	parentChat: ?RawChat,
	commentInfo: RawCommentInfo[],
	collabInfo?: RawCollabInfo,
	files: RawFile[],
	session?: RawSession,
	hasNextPage: boolean,
	hasPrevPage: boolean,
	messages?: RawMessage[],
	pins: RawPin[],
	// Additive keys of the personal pin contract: a server older than the client sends none of them.
	personalPins?: RawPersonalPin[],
	pinsHasNextPage?: boolean,
	personalPinsHasNextPage?: boolean,
	reactions: RawReaction[],
	users: RawUser[],
	usersShort: RawShortUser[],
	copilot: RawCopilot,
	tariffRestrictions: RawTariffRestrictions,
	messagesAutoDeleteConfigs: RawMessagesAutoDeleteConfig[],
	stickers?: RawSticker[]
};

// A probing load answers its caller and nobody else: the refusal it gets is not the user's failure but
// the answer to a question about an address, and the open the probe stands beside reports the same
// refusal itself (Router.openChatLink). The loading flag is left untouched for the same reason - a
// probe never raises it, so clearing it would clear the flag of whoever did.
export type LoadChatOptions = {
	silent?: boolean,
};

export type CommentInfoRestResult = {
	commentInfo: RawCommentInfo[],
	usersShort: RawShortUser[],
};

export type RawSticker = {
	id: number,
	packId: number,
	packType: string,
	type: string,
	uri: string,
	width: number,
	height: number,
}
