import { ChatType, type ChatTypeItem } from './chat';

export const ScheduledMessageStatus = Object.freeze({
	scheduled: 'scheduled',
	failed: 'failed',
});

export type ScheduledMessageStatusItem = $Values<typeof ScheduledMessageStatus>;

export const ScheduledMessageField = Object.freeze({
	chatId: 'chatId',
	uuid: 'uuid',
	message: 'message',
	sendAt: 'sendAt',
});

// the two task entries are one product type in two server generations: `tasks` is the legacy entity
// chat of a task, `taskComments` is the chat a task opens today, so dropping either one takes the
// feature out of task chats on a portal of that generation
export const ScheduledMessageChatTypes: ChatTypeItem[] = Object.freeze([
	ChatType.user,
	ChatType.chat,
	ChatType.sonetGroup,
	ChatType.tasks,
	ChatType.taskComments,
	ChatType.collab,
	ChatType.channel,
	ChatType.openChannel,
	ChatType.generalChannel,
]);
