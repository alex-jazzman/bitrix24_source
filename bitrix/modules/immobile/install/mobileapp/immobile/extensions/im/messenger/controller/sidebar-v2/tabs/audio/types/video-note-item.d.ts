import { DialogId, MessageId } from '../../../../../types/common';

/** `id`, `chatId` and `authorId` are the fields of the record of the tab the row passes on to its menu. */
type VideoNoteItemProps = {
	fileId: string | number,
	messageId: MessageId,
	dialogId: DialogId,
	id: number,
	chatId: number,
	authorId: number,
	widgetNavigator: { backToChatMessage: (messageId: number) => Promise<unknown> }
}

export { VideoNoteItemProps };
