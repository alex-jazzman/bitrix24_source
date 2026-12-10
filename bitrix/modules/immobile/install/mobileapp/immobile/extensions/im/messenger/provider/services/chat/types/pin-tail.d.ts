import { SyncRawMessage, SyncRawPin } from '../../sync/types/sync-list-result';
import { RawFile, RawUser } from '../../../pull/base/types/common';

/**
 * The shape of the reading. Only the shared set is paged: a personal one always arrives whole,
 * because its ceiling of twenty marks per chat is lower than the fifty records of the block of a chat
 * load, so the server never raises the flag of a next page over it.
 */
declare type PinTailReader = {
	restMethod: string,
	recordsKey: 'pins',
	modelName: string,
};

declare type PinTailReadParams = {
	chatId: number,
	dialogId: string,
	lastMessageId: number | null,
};

declare type PinTailPage = {
	pins?: Array<SyncRawPin>,
	additionalMessages?: Array<SyncRawMessage>,
	users?: Array<RawUser>,
	files?: Array<RawFile>,
	hasNextPage?: boolean,
};
