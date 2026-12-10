/* eslint-disable */
type ScheduledMessageDraft = {
	chatId: number;
	uuid: string;
	message: string;
	sendAt: number;
};

type ScheduledMessageDto = {
	id: number;
	chatId: number;
	authorId: number;
	uuid: string;
	message: string;
	sendAt: string;
	status: 'scheduled' | 'failed';
};

type ScheduledMessageCursor = {
	sendAt: string;
	scheduledMessageId: string;
};

declare namespace BX.Messenger.v2.Service {
	class ScheduledMessageService {
		create(draft: ScheduledMessageDraft): Promise<ScheduledMessageDto>;
		refreshPresence(chatId: number): Promise<void>;
		refreshPresenceAfterRemoval(chatId: number): Promise<void>;
		loadFirstPage(chatId: number): Promise<void>;
		loadNextPage(chatId: number): Promise<void>;
		hasNextPage(chatId: number): boolean;
		sendNow(chatId: number, id: number): Promise<number>;
		updateText(chatId: number, id: number, message: string): Promise<ScheduledMessageDto>;
		reschedule(chatId: number, id: number, sendAt: number): Promise<ScheduledMessageDto>;
		delete(chatId: number, id: number): Promise<void>;
	}

	class ScheduledMessageError extends Error {
		code: string;
		constructor(code: string);
	}
}
