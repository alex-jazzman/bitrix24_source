import { DialogId } from '../../../../../types/common';
import {
	AttachmentPicker,
	AttachmentPickerParams,
	AttachmentPreview,
	AttachmentPreviewParams,
	AttachmentSystemSource,
	ChatDialogAttachmentPreviewHost,
	SystemSourceParams,
} from '../../../../../../../../../../../../mobile/dev/janative/types/dialogs/attachment';

/**
 * Own types of the attachment preview link; the native methods, objects and events come from JaNative.
 */

type AttachPreviewMode = 'send' | 'edit';

/**
 * The context of the paperclip sheet: `full` is the paperclip of the chat,
 * `device` is the paperclip over the preview of a set from the device.
 */
type AttachSheetContext = 'full' | 'device';

/**
 * The outcome of a preview session: the `completed` payload with the mode the session was opened in.
 * `items` are the native file objects of `dialogs` (and, in `edit`, the message attachments) as is.
 */
type PreviewResult = {
	mode: AttachPreviewMode,
	reason: 'send' | 'dismiss',
	items: Array<Record<string, any>>,
	text: string,
	asFile: boolean,
	compositionChanged: boolean,
};

/**
 * Background of the current `chat.dialog`; without `background` the default one for `dialogType` applies.
 */
type AttachPreviewChatContext = {
	dialogType: string,
	background?: {
		bottomColor: string,
		gradientColors: Array<string>,
		angle?: number,
	},
};

type AttachPreviewNativeApi = {
	openAttachmentPicker(params: AttachmentPickerParams): AttachmentPicker,
	openSystemSource(params: SystemSourceParams): AttachmentSystemSource,
	openAttachmentPreview(params: AttachmentPreviewParams): AttachmentPreview,
};

/**
 * Where the three methods are looked up: `chatDialog` is `view.ui` of the open chat,
 * `dialogs` defaults to the global.
 */
type AttachPreviewNativeHost = {
	chatDialog: ChatDialogAttachmentPreviewHost | null,
	dialogs?: {
		openAttachmentPicker?: AttachPreviewNativeApi['openAttachmentPicker'],
		openSystemSource?: AttachPreviewNativeApi['openSystemSource'],
	} | null,
};

type AttachPreviewLinkOptions = {
	dialogId: DialogId,
	nativeApi: AttachPreviewNativeApi,
	getText: () => string,
	chatContext: AttachPreviewChatContext,
	/**
	 * `full` comes alone after a picker closed empty; `device` comes with the handler of the choice made
	 * in the sheet raised over the live preview.
	 */
	onAttachRequested: (context: AttachSheetContext, onItemSelected?: (itemId: string) => void) => void,
};

export {
	AttachPreviewMode,
	AttachSheetContext,
	PreviewResult,
	AttachPreviewChatContext,
	AttachPreviewNativeApi,
	AttachPreviewNativeHost,
	AttachPreviewLinkOptions,
};
