import { ScheduledMessageModelState } from '../../../model/scheduled-message/src/types';

export type ScheduledMessagesStatusUpdateParams = {
	scheduledMessages: Array<Pick<ScheduledMessageModelState, 'id' | 'chatId' | 'status'>>,
};
