import { Loc, Text, Type } from 'main.core';

import { ChatNotifier } from './functions/chat';
import { CopilotNotifier } from './functions/copilot';
import { MessageNotifier } from './functions/message';
import { CollabNotifier } from './functions/collab';
import { FileNotifier } from './functions/file';
import { InviteNotifier } from './functions/invite';
import { ConferenceNotifier } from './functions/conference';
import { StickerNotifier } from './functions/sticker';
import { SupportNotifier } from './functions/support';
import { SpeechNotifier } from './functions/speech';
import { CallNotifier } from './functions/call';
import { RecentNotifier } from './functions/recent';
import { NotificationNotifier } from './functions/notification';
import { SharedLinkNotifier } from './functions/shared-link';
import { FolderNotifier } from './functions/folder';
import { ScheduledMessageNotifier } from './functions/scheduled-message';
import { ForwardNotifier } from './functions/forward';

import { showNotification } from './utils/notification';

// The reader of a rest refusal, offered next to the notifier itself: a caller that picks between two
// texts by the code of the error needs the very same reading the notifier does inside.
export { extractRestErrorCode } from './utils/error';
export type { RestError } from './utils/error';

export const Notifier = {
	chat: ChatNotifier,
	message: MessageNotifier,
	collab: CollabNotifier,
	file: FileNotifier,
	invite: InviteNotifier,
	conference: ConferenceNotifier,
	support: SupportNotifier,
	speech: SpeechNotifier,
	call: CallNotifier,
	recent: RecentNotifier,
	sharedLink: SharedLinkNotifier,
	notification: NotificationNotifier,
	sticker: StickerNotifier,
	folder: FolderNotifier,
	scheduledMessage: ScheduledMessageNotifier,
	forward: ForwardNotifier,
	copilot: CopilotNotifier,

	onCopyTextComplete(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_TEXT_COPY_COMPLETE'));
	},

	onCopyLinkComplete(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_LINK_COPY_COMPLETE'));
	},

	onDefaultError(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_DEFAULT_ERROR'));
	},

	/**
	 * The phrase belongs to aiassistant and arrives already translated, so it is not localized here.
	 * It is foreign text and the balloon renders its content as markup, hence the encoding.
	 */
	onCopilotRegenerateError(text: string): void
	{
		if (!Type.isStringFilled(text))
		{
			this.onDefaultError();

			return;
		}

		showNotification(Text.encode(text));
	},

	onCopyLinkError(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_LINK_COPY_ERROR'));
	},

	onUpdateLinkComplete(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_LINK_UPDATE_COMPLETE'));
	},
};
