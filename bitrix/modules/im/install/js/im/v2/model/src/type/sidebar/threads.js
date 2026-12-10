export type SidebarThreadItem = {
	chatId: number,
	dialogId: string,
	parentMessageId: number,
	messageCount: number,
	replyCount: number,
	lastMessageDate: Date,
	lastUserIds: number[],
	isUserSubscribed: boolean,
};
