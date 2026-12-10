/**
 * Wire shapes of the messenger's public REST (`im.v2.Chat.add`, `im.v2.Application.config`) as far as
 * the compact chat creation reads them.
 */

/**
 * The group chat that was created: its messenger dialog id (`chat<chatId>`) and its chat id.
 */
export type CreatedChat = {
	dialogId: string,
	chatId: number,
};

export type AddChatFields = {
	title: string,
	users: number[],
};

export type AddChatRequest = {
	fields: AddChatFields & { type: 'CHAT' },
};

export type ApplicationConfigRequest = {
	deviceType: 'browser',
};

export type MessengerServiceErrorReason = 'accessDenied' | 'failed' | 'unknownOutcome';
