import { MessengerModel, PayloadData } from '../../base';
import { ScheduledMessageStatus } from '../../../const/types/scheduled-message';

/**
 * Item of the feature exactly as DTO-01 delivers it: field names repeat the contract and the text
 * of an item is `message`.
 */
export type ScheduledMessageModelState = {
	id: number,
	chatId: number,
	authorId: number,
	uuid: string,
	message: string,
	sendAt: string,
	status: ScheduledMessageStatus,
};

/**
 * Composite cursor of `getList`. The client stores it whole and sends it back untouched.
 */
export type ScheduledMessageCursor = {
	sendAt: string,
	scheduledMessageId: number,
};

/**
 * Whether the chat has scheduled messages, kept in memory only. `hasScheduled` is null while nothing
 * is known; the moment and the connection generation are those of sending the check, or of writing the
 * first page of the list.
 */
export type ScheduledMessagePresenceState = {
	hasScheduled: boolean | null,
	checkedAt: number,
	checkedGeneration: number,
	epoch: number,
};

export type ScheduledMessageChatState = ScheduledMessagePresenceState & {
	items: Record<number, ScheduledMessageModelState>,
	cursor: ScheduledMessageCursor | null,
	hasNextPage: boolean,
	isChatLoaded: boolean,
};

export type ScheduledMessageModelCollection = {
	collection: Record<number, ScheduledMessageChatState>,
};

export type ScheduledMessageMessengerModel = MessengerModel<ScheduledMessageModelCollection>;

export type ScheduledMessageModelActions = (
	'scheduledMessageModel/set'
	| 'scheduledMessageModel/setFromPagination'
	| 'scheduledMessageModel/add'
	| 'scheduledMessageModel/update'
	| 'scheduledMessageModel/delete'
	| 'scheduledMessageModel/clearByChatId'
	| 'scheduledMessageModel/setPresence'
	| 'scheduledMessageModel/touchPresence'
	| 'scheduledMessageModel/resetPresence'
);

export type ScheduledMessageModelMutation = (
	'scheduledMessageModel/set'
	| 'scheduledMessageModel/setFromPagination'
	| 'scheduledMessageModel/add'
	| 'scheduledMessageModel/update'
	| 'scheduledMessageModel/delete'
	| 'scheduledMessageModel/clearByChatId'
	| 'scheduledMessageModel/setPresence'
	| 'scheduledMessageModel/touchPresence'
	| 'scheduledMessageModel/resetPresence'
);

/**
 * Answer of the server: written only while the epoch taken at sending is still the epoch of the chat.
 */
export type ScheduledMessageSetPresencePayload = {
	chatId: number,
	epoch: number,
	hasScheduled: boolean,
	checkedAt: number,
	checkedGeneration: number,
};

/**
 * Write that is not an answer of the server: moves the epoch always. A boolean `hasScheduled` is
 * written with `at` and `generation` (now and the current generation by default), null drops the
 * value, an absent one leaves the value as it is.
 */
export type ScheduledMessageTouchPresencePayload = {
	chatId: number,
	hasScheduled?: boolean | null,
	at?: number,
	generation?: number,
};

export interface ScheduledMessageSetPresenceData extends PayloadData
{
	chatId: number,
	hasScheduled: boolean,
	checkedAt: number,
	checkedGeneration: number,
}

export interface ScheduledMessageTouchPresenceData extends PayloadData
{
	chatId: number,
	hasScheduled?: boolean | null,
	checkedAt?: number,
	checkedGeneration?: number,
}

export type ScheduledMessageSetPresenceAction = 'setPresence';
export type ScheduledMessageTouchPresenceAction = 'touchPresence' | 'delete';
export type ScheduledMessageResetPresenceAction = 'resetPresence';

export type ScheduledMessageSetPayload = {
	chatId: number,
	scheduledMessages: Array<Partial<ScheduledMessageModelState>>,
	cursor: ScheduledMessageCursor | null,
};

export type ScheduledMessageAddPayload = {
	scheduledMessage: Partial<ScheduledMessageModelState>,
};

export type ScheduledMessageUpdatePayload = {
	id: number,
	fields: Partial<ScheduledMessageModelState>,
};

export type ScheduledMessageDeletePayload = {
	id: number,
};

export type ScheduledMessageClearPayload = {
	chatId: number,
};

export interface ScheduledMessagePageData extends PayloadData
{
	chatId: number,
	items: Record<number, ScheduledMessageModelState>,
	cursor: ScheduledMessageCursor | null,
	hasNextPage: boolean,
}

/**
 * The first page together with the presence record it writes: the value by the page, the moment
 * and the connection generation of the write.
 */
export interface ScheduledMessageFirstPageData extends ScheduledMessagePageData
{
	hasScheduled: boolean,
	checkedAt: number,
	checkedGeneration: number,
}

export interface ScheduledMessageAddData extends PayloadData
{
	chatId: number,
	item: ScheduledMessageModelState,
}

export interface ScheduledMessageUpdateData extends PayloadData
{
	chatId: number,
	id: number,
	fields: Partial<ScheduledMessageModelState>,
}

export interface ScheduledMessageDeleteData extends PayloadData
{
	chatId: number,
	id: number,
}

export interface ScheduledMessageClearData extends PayloadData
{
	chatId: number,
}

export type ScheduledMessageSetAction = 'set';
export type ScheduledMessageSetFromPaginationAction = 'setFromPagination';
export type ScheduledMessageAddAction = 'add';
export type ScheduledMessageUpdateAction = 'update';
export type ScheduledMessageDeleteAction = 'delete';
export type ScheduledMessageClearAction = 'clearByChatId';
