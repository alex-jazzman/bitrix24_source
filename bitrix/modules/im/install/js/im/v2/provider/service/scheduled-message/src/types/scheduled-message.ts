export type ScheduledMessageDto = {
	id: number;
	chatId: number;
	authorId: number;
	uuid: string;
	message: string;
	sendAt: string;
	status: 'scheduled' | 'failed';
};

export type ScheduledMessageCursor = {
	sendAt: string;
	scheduledMessageId: string;
};

export type ScheduledMessageDraft = {
	chatId: number;
	uuid: string;
	message: string;
	sendAt: number;
};
