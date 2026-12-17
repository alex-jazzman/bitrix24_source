import { Loc } from 'main.core';
import { type Balloon } from 'ui.notification';

import { ErrorCode, type SystemFolderCodeItem } from 'im.v2.const';
import { FolderManager } from 'im.v2.lib.folder';
import { type RunActionError } from 'im.v2.lib.rest';

import { showNotification } from '../utils/notification.js';

// `ui.notification` draws the action itself, so the locator of the way back is an option of the action
// and not markup of ours: a balloon stands outside the tree of whoever asked for it.
const HIDE_UNDO_TEST_ID = 'im-folder-hide-undo';

// One name for every notice of a hide, the one offering a way back and the one promising nothing
// alike: `ui.notification` keeps a single balloon per name and rewrites it, text and actions
// together, so the next hide replaces the notice of the previous one instead of standing beside it.
// Two of them read the same word for word and neither names its folder, and a balloon carrying a
// way back lives at least twenty seconds - long enough for the second hide to land next to it.
const HIDE_NOTIFICATION_ID = 'im-folder-hide';

export const FolderNotifier = {
	handleCompositionError(error: RunActionError): void
	{
		const NotificationTextByErrorCode = {
			[ErrorCode.folder.chatNotEligible]: Loc.getMessage('IM_NOTIFIER_FOLDER_CHAT_NOT_ELIGIBLE_ERROR'),
			default: Loc.getMessage('IM_NOTIFIER_DEFAULT_ERROR'),
		};

		const notificationText = NotificationTextByErrorCode[error.code] ?? NotificationTextByErrorCode.default;
		showNotification(notificationText);
	},

	// The ways out of the three refusals differ, so they are told apart. An unknown code keeps the
	// general phrase.
	handleSaveListError(error: ?RunActionError): void
	{
		const NotificationTextByErrorCode = {
			[ErrorCode.folder.sortStaleScreen]: Loc.getMessage('IM_NOTIFIER_FOLDER_LIST_STALE_SCREEN_ERROR'),
			[ErrorCode.folder.hideNotAllowed]: Loc.getMessage('IM_NOTIFIER_FOLDER_HIDE_NOT_ALLOWED_ERROR'),
			[ErrorCode.folder.sortInvalid]: Loc.getMessage('IM_NOTIFIER_FOLDER_LIST_SAVE_ERROR'),
			default: Loc.getMessage('IM_NOTIFIER_DEFAULT_ERROR'),
		};

		const notificationText = NotificationTextByErrorCode[error?.code] ?? NotificationTextByErrorCode.default;
		showNotification(notificationText);
	},

	// Every refusal of the composition save reads the same for the user: the server tells apart a
	// missing, a foreign and a non-composite folder, but none of that is his to fix.
	onSourcesSaveError(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_FOLDER_SOURCES_SAVE_ERROR'));
	},

	// A refused read leaves the screen with an empty card, which reads as a folder without sources -
	// the notification is the only thing telling the two apart.
	onSourcesLoadError(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_FOLDER_SOURCES_LOAD_ERROR'));
	},

	onReadAllError(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_FOLDER_READ_ALL_ERROR'));
	},

	onFolderLimitError(maxFolders: number): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_FOLDER_LIMIT_ERROR', {
			'#LIMIT#': maxFolders,
		}));
	},

	onChatLimitError(maxChats: number): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_FOLDER_CHAT_LIMIT_ERROR', {
			'#LIMIT#': maxChats,
		}));
	},

	onAddChatComplete(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_FOLDER_CHAT_ADD_COMPLETE'));
	},

	// The promise follows a property of the folder and not the change this hide made: a folder whose
	// chats were in "All" already reads the very same phrase.
	onHideComplete(folderCode: ?SystemFolderCodeItem, onUndo: (event: Event, balloon: Balloon) => void): void
	{
		if (!FolderManager.hasOwnSourceInAll(folderCode))
		{
			showNotification(Loc.getMessage('IM_NOTIFIER_FOLDER_HIDE_COMPLETE'), {
				id: HIDE_NOTIFICATION_ID,
				// The rewrite of a balloon drops what the previous hide offered, so a notice that has
				// no way back of its own says so instead of leaving the one standing there.
				actions: [],
			});

			return;
		}

		showNotification(Loc.getMessage('IM_NOTIFIER_FOLDER_HIDE_COMPLETE_CHATS_IN_ALL'), {
			id: HIDE_NOTIFICATION_ID,
			actions: [{
				title: Loc.getMessage('IM_NOTIFIER_FOLDER_HIDE_UNDO'),
				testId: HIDE_UNDO_TEST_ID,
				events: { click: onUndo },
			}],
		});
	},

	onShowComplete(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_FOLDER_SHOW_COMPLETE'));
	},
};
