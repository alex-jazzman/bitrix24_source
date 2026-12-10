import { Dom, Loc } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';

import { ErrorCode } from 'im.v2.const';

import { showNotification } from '../utils/notification';

import type { Balloon } from 'ui.notification';
import type { UploaderError } from 'ui.uploader.core';

const DISK_SAVE_TEST_ID = 'im-notifier-file-disk-save-complete';
const DOWNLOAD_RESTRICTED_TEST_ID = 'im-notifier-file-video-note-download-restricted';

const markBalloon = (balloon: ?Balloon, testId: string): void => {
	if (!balloon)
	{
		return;
	}

	Dom.attr(balloon.getContainer(), 'data-testid', testId);
};

export const FileNotifier = {
	onDiskSaveComplete(isSingleFile = true): void
	{
		const text = isSingleFile
			? Loc.getMessage('IM_NOTIFIER_FILE_DISK_SAVE_COMPLETE')
			: Loc.getMessage('IM_NOTIFIER_FILES_DISK_SAVE_COMPLETE');

		markBalloon(showNotification(text), DISK_SAVE_TEST_ID);
	},

	onCopyComplete(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_FILE_COPY_COMPLETE'));
	},

	// The menu is closed and the focus is back on its button by the time the server refuses, so the
	// refusal has to reach both channels: the balloon and the screen reader, which the balloon never
	// reaches - it is no live region. Nothing here touches the focus: the user has moved on.
	onVideoNoteDownloadRestricted(): void
	{
		const text = Loc.getMessage('IM_NOTIFIER_FILE_VIDEO_NOTE_DOWNLOAD_RESTRICTED_ERROR');

		markBalloon(showNotification(text), DOWNLOAD_RESTRICTED_TEST_ID);
		LiveAnnouncer.announce(text, 'assertive');
	},

	handleUploadError(error: UploaderError): void
	{
		if (error.getCode() === ErrorCode.file.maxFileSize)
		{
			showNotification(`${error.getMessage()}<br>${error.getDescription()}`);
		}
	},
	showValidationError(text: string): void
	{
		if (!text)
		{
			return;
		}

		showNotification(text);
	},
};
