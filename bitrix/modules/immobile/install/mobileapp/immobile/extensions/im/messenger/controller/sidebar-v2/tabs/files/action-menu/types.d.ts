import { DialogId, MessageId } from '../../../../../types/common';

/** `id`, `chatId` and `authorId` come from the record of the tab, and only removal reads them. */
type FileActionMenuParams = {
	fileId: string | number,
	dialogId: DialogId,
	messageId: MessageId,
	widgetNavigator: { backToChatMessage: (messageId: number) => Promise<unknown> },
	id?: number,
	chatId?: number,
	authorId?: number,
	testId?: string
}

export { FileActionMenuParams };
