import { ChatId, DialogId, MessageId } from '../../../../../types/common';
import { MessengerCoreStore } from '../../../../../core/types/store';
import { ReturnAudioData } from './native-audio-player';

/** Options of the dialog opened when the listener returns to the playing audio. */
type ReturnToAudioOpenDialogOptions = {
	dialogId: DialogId,
	actionsAfterOpen: Array<{ type: string } & ReturnToAudioMessageOptions>
}

/** Where the message the listener returns to has to end up on the screen. */
type ReturnToAudioMessageOptions = {
	messageId: MessageId,
	targetMessagePosition: string
}

/**
 * The part of a live dialog the return path relies on: the code addresses its screen in
 * the navigation chain, and an instance that is still opening has none yet.
 */
type ReturnToAudioDialog = {
	dialogCode?: string,
	goToMessage: (options: ReturnToAudioMessageOptions) => Promise<unknown>
}

type ReturnToAudioMessageParams = {
	audioData: ReturnAudioData,
	openDialog: (options: ReturnToAudioOpenDialogOptions) => void
}

type PrepareAudioNameParams = {
	fileName: string,
	messageId: MessageId,
	store: MessengerCoreStore
}

type CreateChatReturnDataParams = {
	dialogId: DialogId,
	messageId: MessageId,
	fileId: string | number
}

/**
 * Comments play through the player of their parent chat, so the id is resolved
 * from the dialog kind rather than from the chat id alone.
 */
type AudioPlayerIdParams = {
	chatId: ChatId,
	isComment?: boolean,
	parentChatId?: ChatId | null
}

export {
	AudioPlayerIdParams,
	CreateChatReturnDataParams,
	PrepareAudioNameParams,
	ReturnToAudioDialog,
	ReturnToAudioMessageOptions,
	ReturnToAudioMessageParams,
	ReturnToAudioOpenDialogOptions,
};
