import { type ScheduledMessageStatusItem } from 'im.v2.const';

export type RawScheduledMessage = {
	id: number,
	chatId: number,
	authorId: number,
	uuid: string,
	message: string,
	sendAt: string,
	status: ScheduledMessageStatusItem,
};

export type ScheduledMessageCreateParams = {
	scheduledMessage: RawScheduledMessage,
};

export type ScheduledMessageUpdateParams = {
	scheduledMessage: RawScheduledMessage,
};

export type ScheduledMessageDeleteParams = {
	scheduledMessageId: number,
};

export type ScheduledMessageStatusUpdate = {
	id: number,
	chatId: number,
	status: ScheduledMessageStatusItem,
};

export type ScheduledMessagesStatusUpdateParams = {
	scheduledMessages: ScheduledMessageStatusUpdate[],
};
