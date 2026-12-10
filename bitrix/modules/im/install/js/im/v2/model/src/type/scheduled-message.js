import type { ScheduledMessageStatusItem } from 'im.v2.const';

export type ScheduledMessage = {
	id: number,
	chatId: number,
	authorId: number,
	uuid: string,
	message: string,
	sendAt: Date,
	status: ScheduledMessageStatusItem,
};
