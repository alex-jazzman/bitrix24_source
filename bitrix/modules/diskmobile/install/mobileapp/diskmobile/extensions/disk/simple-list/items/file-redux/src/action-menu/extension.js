/**
 * @module disk/simple-list/items/file-redux/action-menu
 */
jn.define('disk/simple-list/items/file-redux/action-menu', (require, exports, module) => {
	const { Loc } = require('loc');
	const { confirmDestructiveAction, Alert } = require('alert');
	const { Icon } = require('assets/icons');
	const { UIMenu } = require('layout/ui/menu');
	const { Filesystem, utils } = require('native/filesystem');
	const { withCurrentDomain } = require('utils/url');
	const { isEmpty } = require('utils/object');
	const { showErrorToast } = require('toast');
	const { requireLazy } = require('require-lazy');

	const { FolderCode } = require('disk/enum');
	const { RenameDialog } = require('disk/dialogs/rename');
	const { ExternalLinkDialog } = require('disk/dialogs/external-link');
	const { removeObject } = require('disk/remove');
	const { moveObject } = require('disk/move');
	const { copyObject } = require('disk/copy');
	const { openFolder } = require('disk/opener/folder');

	const { selectById } = require('disk/statemanager/redux/slices/files/selector');
	const { selectDestinationPickerEnabled } = require('disk/statemanager/redux/slices/settings');

	const store = require('statemanager/redux/store');

	const { fetchObjectWithRights } = require('disk/rights');

	const Sections = {
		EDIT: 'edit',
		REMOVE: 'remove',
		SHARING: 'sharing',
	};

	/**
	 * @typedef {Object} Order
	 * @property {'ASC' | 'DESC'} NAME
	 * @property {'ASC' | 'DESC'} CREATE_TIME
	 * @property {'ASC' | 'DESC'} UPDATE_TIME
	 * @property {'ASC' | 'DESC'} SIZE
	 * @property {'ASC' | 'DESC'} ID
	 */

	/**
	 * @class ActionMenu
	 * @param {number} objectId
	 * @param {Order} order
	 * @param {FolderScreenContext} context
	 * @param {number|null} relativeFolderId
	 * @param {object} parentWidget
	 */
	class ActionMenu
	{
		constructor(objectId, order, context, relativeFolderId, parentWidget)
		{
			this.objectId = objectId;
			this.order = order;
			this.context = context;
			this.relativeFolderId = relativeFolderId;
			this.parentWidget = parentWidget;
			this.object = selectById(store.getState(), objectId);
			if (!this.context.storageId)
			{
				this.context.storageId = this.object.storageId;
			}
		}

		/**
		 * @type {FileRights|FolderRights}
		 */
		get rights()
		{
			if (this.isUnifiedLinkMode)
			{
				return this.context?.rights ?? {};
			}

			return this.object?.rights ?? {};
		}

		/**
		 * @type {boolean}
		 */
		get isUnifiedLinkMode()
		{
			return Boolean(this.context?.uniqueCode);
		}

		/**
		 * @type {string|null}
		 */
		get unifiedLinkOperationCode()
		{
			return this.isUnifiedLinkMode ? (this.object?.uniqueCode ?? null) : null;
		}

		/**
		 * @type {boolean}
		 */
		get isUnifiedLinkWritable()
		{
			return !this.isUnifiedLinkMode || this.rights.canAdd === true;
		}

		/**
		 * @type {boolean}
		 */
		get isObjectAddressable()
		{
			return !this.isUnifiedLinkMode || Boolean(this.unifiedLinkOperationCode);
		}

		/**
		 * A link code in the context always leads to the released path: the picker belongs to the portal
		 * option, and the option is asked about only once the row turned out not to be a unified link.
		 *
		 * @type {boolean}
		 */
		get isDestinationPickerMode()
		{
			return !this.isUnifiedLinkMode && selectDestinationPickerEnabled(store.getState());
		}

		/**
		 * The source gate of the move item: there is no separate right to move an object, the source has to be
		 * removable. Copying in the picker mode does not ask for it: the server wants only the source to be
		 * readable and the destination to accept new objects.
		 *
		 * @type {boolean}
		 */
		get canChangeObjectPlace()
		{
			return Boolean(this.rights.canMarkDeleted) && this.isObjectAddressable;
		}

		get actions()
		{
			const actions = [];
			if (this.object?.links?.download)
			{
				actions.push(
					{
						id: 'share',
						title: Loc.getMessage('M_DISK_FILE_ACTIONS_SHARE'),
						sectionCode: Sections.SHARING,
						iconName: Icon.SHARE,
						onItemSelected: () => {
							dialogs.showLoadingIndicator();
							Filesystem.downloadFile(withCurrentDomain(this.object.links.download))
								.then((localUrl) => {
									dialogs.showSharingDialog({
										uri: localUrl,
									});
									dialogs.hideLoadingIndicator();
								}).catch(e => {
									console.error(e);
									Alert.alert(
										Loc.getMessage('M_DISK_FILE_ACTIONS_SHARE_ERROR_TITLE'),
										Loc.getMessage('M_DISK_FILE_ACTIONS_SHARE_ERROR_DESCRIPTION'),
									);
									dialogs.hideLoadingIndicator();
								});
						},
						sort: 100,
					},
					{
						id: 'download',
						title: Loc.getMessage('M_DISK_FILE_ACTIONS_DOWNLOAD'),
						sectionCode: Sections.SHARING,
						iconName: Icon.DOWNLOAD,
						onItemSelected: () => {
							dialogs.showLoadingIndicator();
							Filesystem.downloadFile(withCurrentDomain(this.object.links.download))
								.then((localUrl) => {
									dialogs.hideLoadingIndicator();
									utils.saveFile(localUrl)
										.catch(() => dialogs.showSharingDialog({ uri: localUrl }));
								})
								.catch((e) => {
									console.error(e);
									Alert.alert(
										Loc.getMessage('M_DISK_FILE_ACTIONS_DOWNLOAD_ERROR_TITLE'),
										Loc.getMessage('M_DISK_FILE_ACTIONS_DOWNLOAD_ERROR_DESCRIPTION'),
									);
									dialogs.hideLoadingIndicator();
								});
						},
						sort: 150,
					},
				);
			}

			if (this.rights.canRename && this.isObjectAddressable)
			{
				actions.push(
					{
						id: 'rename',
						title: Loc.getMessage('M_DISK_FILE_ACTIONS_RENAME'),
						sectionCode: Sections.EDIT,
						iconName: Icon.EDIT,
						onItemSelected: () => {
							RenameDialog.open({
								objectId: this.objectId,
								uniqueCode: this.unifiedLinkOperationCode,
							});
						},
					},
				);
			}

			if (this.canChangeObjectPlace)
			{
				actions.push(
					{
						id: 'move',
						title: Loc.getMessage('M_DISK_FILE_ACTIONS_MOVE'),
						sectionCode: Sections.SHARING,
						iconName: Icon.FOLDER_SUCCESS,
						onItemSelected: () => {
							if (this.isDestinationPickerMode)
							{
								void this.pickDestination('move');

								return;
							}

							void moveObject(this.objectId, this.order, this.context, this.parentWidget);
						},
						sort: 300,
					},
				);
			}

			if (!this.isUnifiedLinkMode)
			{
				actions.push({
					id: 'shareLink',
					title: Loc.getMessage('M_DISK_FILE_ACTIONS_SHARE_LINK'),
					sectionCode: Sections.SHARING,
					iconName: Icon.LINK,
					onItemSelected: () => {
						ExternalLinkDialog.open({
							objectId: this.objectId,
							onSave: () => {},
						}, this.parentWidget);
					},
					sort: 350,
				});
			}

			const isCopyAllowed = this.isDestinationPickerMode
				? this.isObjectAddressable
				: this.isObjectAddressable && this.isUnifiedLinkWritable;

			if (this.object.id === this.object.realObjectId && isCopyAllowed)
			{
				actions.push(
					{
						id: 'copy',
						title: Loc.getMessage(
							this.isDestinationPickerMode ? 'M_DISK_FILE_ACTIONS_MOVE_COPY' : 'M_DISK_FILE_ACTIONS_COPY',
						),
						sectionCode: Sections.SHARING,
						iconName: Icon.COPY,
						onItemSelected: () => {
							if (this.isDestinationPickerMode)
							{
								void this.pickDestination('copy');

								return;
							}

							void copyObject(this.objectId, this.order, this.context, this.parentWidget);
						},
						sort: 400,
					},
				);
			}

			if (
				this.object.parentId
				&& this.relativeFolderId !== this.object.parentId
				&& !this.isUnifiedLinkMode
			)
			{
				actions.push(
					{
						id: 'show_in_folder',
						title: Loc.getMessage('M_DISK_FILE_ACTIONS_SHOW_IN_FOLDER'),
						sectionCode: Sections.SHARING,
						iconName: Icon.FOLDER,
						onItemSelected: () => {
							void openFolder(this.object.parentId, this.context, this.parentWidget, this.object.id);
						},
						sort: 500,
					},
				);
			}

			if (
				this.rights.canMarkDeleted
				&& this.object.code !== FolderCode.FOR_UPLOADED_FILES
				&& this.isObjectAddressable
			)
			{
				actions.push(
					{
						id: 'remove',
						title: Loc.getMessage('M_DISK_FILE_ACTIONS_REMOVE'),
						sectionCode: Sections.REMOVE,
						iconName: Icon.TRASHCAN,
						isDestructive: true,
						onItemSelected: () => {
							confirmDestructiveAction({
								title: this.object.isFolder
									? Loc.getMessage('M_DISK_FILE_ACTIONS_REMOVE_FOLDER_CONFIRM_TITLE')
									: Loc.getMessage('M_DISK_FILE_ACTIONS_REMOVE_FILE_CONFIRM_TITLE'),
								description: this.object.isFolder
									? Loc.getMessage('M_DISK_FILE_ACTIONS_REMOVE_FOLDER_CONFIRM_DESCRIPTION')
									: Loc.getMessage('M_DISK_FILE_ACTIONS_REMOVE_FILE_CONFIRM_DESCRIPTION'),
								destructionText: Loc.getMessage('M_DISK_FILE_ACTIONS_REMOVE_CONFIRM_ACCEPT'),
								onDestruct: () => {
									removeObject(this.objectId, {
										relativeFolderId: this.relativeFolderId,
										parentWidget: this.parentWidget,
										uniqueCode: this.unifiedLinkOperationCode,
									});
								},
							});
						},
					},
				);
			}

			return actions;
		}

		// discuss: {
		// 	id: 'discuss',
		// 	title: Loc.getMessage('M_DISK_FILE_ACTIONS_SEND_TO_CHAT'),
		// 	sectionCode: Sections.SHARING,
		// 	iconName: Icon.CHATS,
		// 	onItemSelected: () => {},
		// 	sort: 200,
		// },

		/**
		 * @param {DestinationOperation} operation
		 * @return {Promise<void>}
		 */
		async pickDestination(operation)
		{
			// requireLazy resolves to undefined instead of rejecting when the extension fails to load
			const { openDestinationPicker } = await requireLazy('disk:destination-picker', false) ?? {};
			if (!openDestinationPicker)
			{
				showErrorToast({}, this.parentWidget);

				return;
			}

			openDestinationPicker({
				objectId: this.objectId,
				operation,
				order: this.order,
				context: this.context,
				parentWidget: this.parentWidget,
			});
		}

		async show(target)
		{
			if (isEmpty(this.rights) && !this.isUnifiedLinkMode)
			{
				this.object = await fetchObjectWithRights(this.objectId);
			}

			this.menu = new UIMenu(this.actions);
			this.menu.show({ target });
		}
	}
	module.exports = { ActionMenu };
});
