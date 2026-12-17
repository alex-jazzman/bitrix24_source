/**
 * @module im/messenger/controller/sidebar-v2/tabs/files/action-menu
 */
jn.define('im/messenger/controller/sidebar-v2/tabs/files/action-menu', (require, exports, module) => {
	const { UIMenu } = require('layout/ui/menu');
	const { Feature } = require('im/messenger/lib/feature');
	const { DialogHelper } = require('im/messenger/lib/helper');
	const { Loc } = require('im/messenger/controller/sidebar-v2/loc');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { SidebarPermissionManager } = require('im/messenger/controller/sidebar-v2/controller/base');
	const {
		onOpenMessageInChat,
		onDownloadFileToDevice,
		onDownloadFileToDisk,
		onDeleteFile,
	} = require('im/messenger/controller/sidebar-v2/user-actions/menu');

	class FileActionMenu
	{
		#props;

		/**
		 * @param {FileActionMenuParams} props
		 */
		constructor(props)
		{
			this.#props = props;
			this.dialogHelper = DialogHelper.createByDialogId(props.dialogId);
			this.permissionManager = new SidebarPermissionManager({
				dialogId: props.dialogId,
				dialogHelper: this.dialogHelper,
			});
		}

		/**
		 * @returns {string}
		 */
		getTestId()
		{
			const { testId = 'sidebar-tab-file-item' } = this.#props;

			return `${testId}-action-menu`;
		}

		/**
		 * @returns {Array<SidebarMenuActionItem>}
		 */
		getActions()
		{
			const openInDialogTitle = this.dialogHelper?.isChannel
				? Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_ACTION_OPEN_IN_CHANNEL')
				: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_ACTION_OPEN_IN_CHAT');

			const { fileId, chatId, id: sidebarFileId } = this.#props;
			const fileModel = this.#getFileModel();
			const testId = this.getTestId();

			const isVideoNote = Boolean(fileModel?.isVideoNote);
			const isDownloadRestricted = isVideoNote && !Feature.isVideoNoteDownloadAvailable;
			const targetFileId = fileModel?.id ?? fileId;

			const items = [
				isDownloadRestricted ? null : onDownloadFileToDevice({
					testId,
					isVideoNote,
					fileId: targetFileId,
					fileUrl: fileModel?.urlDownload,
				}),
				isDownloadRestricted ? null : onDownloadFileToDisk({ testId, fileId: targetFileId }),
				onOpenMessageInChat({
					testId,
					openInDialogTitle,
					onClick: this.gotoMessage,
				}),
				// removal answers to the authorship of the file (in a copilot chat also to the right to delete
				// own messages) and not to the download policy: it stays in the menu of a video note the portal
				// forbids to export
				this.#canDeleteFile() ? onDeleteFile({
					testId,
					chatId,
					sidebarFileId,
					fileId: targetFileId,
				}) : null,
			];

			return items.filter(Boolean);
		}

		/**
		 * The author of the file may remove it, the same rule the sidebar of the web keeps; a copilot chat also
		 * asks for the right to delete own messages. A record that names no author or no collection key
		 * belongs to nobody the menu can compare with.
		 *
		 * @returns {boolean}
		 */
		#canDeleteFile()
		{
			const { authorId, chatId, id: sidebarFileId } = this.#props;

			if (!authorId || !chatId || !sidebarFileId)
			{
				return false;
			}

			return Number(authorId) === Number(serviceLocator.get('core').getUserId())
				&& this.permissionManager.canDeleteOwnSidebarItem();
		}

		gotoMessage = () => {
			const { messageId, widgetNavigator } = this.#props;

			void widgetNavigator.backToChatMessage(Number(messageId));
		};

		show(target)
		{
			new UIMenu(this.getActions()).show({ target });
		}

		/**
		 * @returns {FilesModelState}
		 */
		#getFileModel()
		{
			const { fileId } = this.#props;

			return serviceLocator.get('core').getStore().getters['filesModel/getById'](fileId);
		}
	}

	module.exports = {
		fileActionMenu: (props) => new FileActionMenu(props),
	};
});
