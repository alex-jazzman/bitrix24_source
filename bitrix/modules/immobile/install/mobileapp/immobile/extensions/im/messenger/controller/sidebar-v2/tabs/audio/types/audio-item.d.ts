import { DialogId, MessageId } from '../../../../../types/common';
import { IAudioPlayerController } from './sidebar-audio-player';

/** `id`, `chatId` and `authorId` are the fields of the record of the tab the row passes on to its menu. */
type AudioItemProps = {
	fileId: string | number,
	messageId: MessageId,
	dialogId: DialogId,
	id: number,
	chatId: number,
	authorId: number,
	stage: string,
	/** The row passes the player on to its time indicator, which follows the playback itself. */
	audioController: IAudioPlayerController,
	currentTime?: number,
	duration?: number,
	onClick: (fileId: string | number) => void,
	widgetNavigator: { backToChatMessage: (messageId: number) => Promise<unknown> }
}

export { AudioItemProps };
