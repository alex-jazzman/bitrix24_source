/**
 * @module im/messenger/controller/sidebar-v2/user-actions/menu
 */
jn.define('im/messenger/controller/sidebar-v2/user-actions/menu', (require, exports, module) => {
	const { Loc } = require('im/messenger/controller/sidebar-v2/loc');
	const { Icon } = require('assets/icons');

	const {
		deleteFile,
		downloadFileToDevice,
		downloadFileToDisk,
	} = require('im/messenger/controller/sidebar-v2/utils/file');
	const { SidebarActionType } = require('im/messenger/const');
	const { createTestIdGenerator } = require('utils/test');

	const Sections = {
		COMMON: 'common',
	};

	/**
	 * The download target comes in as data: these are plain factories, not methods,
	 * so there is no instance to read the file from. A video note is named the way the menu
	 * of a message names it.
	 *
	 * @param {DownloadToDeviceActionParams} params
	 * @returns {SidebarMenuActionItem}
	 */
	const onDownloadFileToDevice = ({ testId, fileId, fileUrl, isVideoNote }) => ({
		id: SidebarActionType.downloadFileToDevice,
		testId: createTestIdGenerator({ prefix: testId })(SidebarActionType.downloadFileToDevice),
		title: Loc.getMessage(
			isVideoNote
				? 'IMMOBILE_MESSENGER_DIALOG_MESSAGE_MENU_DOWNLOAD_TO_DEVICE'
				: 'IMMOBILE_SIDEBAR_V2_FILE_ACTION_MENU_DOWNLOAD_TO_DEVICE',
		),
		iconName: Icon.DOWNLOAD,
		onItemSelected: () => {
			void downloadFileToDevice({ fileId, fileUrl, isVideoNote });
		},
		section: Sections.COMMON,
		sort: 100,
	});

	/**
	 * @param {DownloadToDiskActionParams} params
	 * @returns {SidebarMenuActionItem}
	 */
	const onDownloadFileToDisk = ({ testId, fileId }) => ({
		id: SidebarActionType.downloadFileToDisk,
		testId: createTestIdGenerator({ prefix: testId })(SidebarActionType.downloadFileToDisk),
		title: Loc.getMessage('IMMOBILE_SIDEBAR_V2_FILE_ACTION_MENU_DOWNLOAD_TO_DISK'),
		iconName: Icon.FOLDER_24,
		onItemSelected: () => downloadFileToDisk(fileId),
		section: Sections.COMMON,
		sort: 200,
	});

	/**
	 * @param {OpenMessageActionParams} params
	 * @returns {SidebarMenuActionItem}
	 */
	const onOpenMessageInChat = ({ testId, openInDialogTitle, onClick }) => ({
		id: SidebarActionType.openMessageInChat,
		testId: createTestIdGenerator({ prefix: testId })(SidebarActionType.openMessageInChat),
		title: openInDialogTitle,
		iconName: Icon.ARROW_TO_THE_RIGHT,
		onItemSelected: onClick,
		section: Sections.COMMON,
		sort: 300,
	});

	/**
	 * Last of the menu, as a destructive action should be.
	 *
	 * @param {DeleteFileActionParams} params
	 * @returns {SidebarMenuActionItem}
	 */
	const onDeleteFile = ({ testId, chatId, sidebarFileId, fileId }) => ({
		id: SidebarActionType.deleteFile,
		testId: createTestIdGenerator({ prefix: testId })(SidebarActionType.deleteFile),
		title: Loc.getMessage('IMMOBILE_SIDEBAR_V2_FILE_ACTION_MENU_DELETE'),
		iconName: Icon.TRASHCAN,
		onItemSelected: () => deleteFile({ chatId, sidebarFileId, fileId }),
		section: Sections.COMMON,
		sort: 400,
	});

	module.exports = {
		onDownloadFileToDevice,
		onDownloadFileToDisk,
		onOpenMessageInChat,
		onDeleteFile,
	};
});
