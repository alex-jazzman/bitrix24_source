import { Loc, Text } from 'main.core';

import { ErrorCode } from 'im.v2.const';
import { getUploadErrorMessage } from 'im.v2.lib.sticker';

import { showNotification } from '../utils/notification';

import type { RunActionError } from 'im.v2.lib.rest';

const UPLOAD_ERROR_NOTIFICATION_ID = 'im-sticker-upload-error';

const getLimitMessage = (errorCode: string): string | null => {
	if (errorCode === ErrorCode.sticker.maxStickers)
	{
		return Loc.getMessage('IM_NOTIFIER_MESSAGE_STICKERS_LIMIT_ERROR');
	}

	if (errorCode === ErrorCode.sticker.maxPacks)
	{
		return Loc.getMessage('IM_NOTIFIER_MESSAGE_STICKER_PACK_LIMIT_ERROR');
	}

	return null;
};

export const StickerNotifier = {
	handleLimits(error: RunActionError)
	{
		const message = getLimitMessage(error.code);
		if (message)
		{
			showNotification(message);
		}
	},

	/**
	 * A file refused while it is being uploaded comes with a reason of its own. Several files
	 * refused for the same reason share a notification: its identifier keeps them from stacking.
	 *
	 * The reason is the only text here that is not a phrase of ours - it comes from the uploader -
	 * and the notification draws what it is given as markup, so it is encoded on the way in.
	 */
	onUploadError(message: string): void
	{
		showNotification(Text.encode(message), { id: `${UPLOAD_ERROR_NOTIFICATION_ID}:${message}` });
	},

	/**
	 * The server refuses uploaded files one by one, so a single answer can carry several
	 * reasons at once; every reason is shown once, no matter how many files it hit. A refusal
	 * this side cannot name (a lost connection, an unforeseen answer) is still told about.
	 */
	onUploadErrors(errors: RunActionError[]): void
	{
		const messages = new Set();

		errors.forEach(({ code }: RunActionError) => {
			const message = getLimitMessage(code) ?? getUploadErrorMessage(code);
			if (message)
			{
				messages.add(message);
			}
		});

		if (messages.size === 0 && errors.length > 0)
		{
			messages.add(Loc.getMessage('IM_NOTIFIER_DEFAULT_ERROR'));
		}

		messages.forEach((message: string) => showNotification(message));
	},

	onLinkPackComplete(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_MESSAGE_STICKER_PACK_LINK_COMPLETE'));
	},

	onLinkPackError(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_MESSAGE_STICKER_PACK_LINK_ERROR'));
	},

	onCreatePackComplete(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_MESSAGE_STICKER_PACK_CREATE_COMPLETE'));
	},

	onUpdatePackComplete(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_MESSAGE_STICKER_PACK_UPDATE_COMPLETE'));
	},

	onRemovePackComplete(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_MESSAGE_STICKER_PACK_REMOVE_COMPLETE'));
	},
};
