/**
 * @module im/messenger/controller/folder/lib/actions
 */
jn.define('im/messenger/controller/folder/lib/actions', (require, exports, module) => {
	const { Type } = require('type');
	const { confirmDestructiveAction } = require('alert');
	const { isOnline } = require('device/connection');
	const { Loc } = require('im/messenger/loc');
	const { getMaxPersonalFolders, getMaxChatsPerFolder, NavigationTabId } = require('im/messenger/const');
	const { getLogger } = require('im/messenger/lib/logger');
	const { Notification, ToastType } = require('im/messenger/lib/ui/notification');
	const {
		FolderComposition,
		hasOwnSourceInAll,
	} = require('im/messenger/controller/recent/service/lib/folder-composition');
	const { FolderService } = require('im/messenger/provider/services/folder');

	const logger = getLogger('folder--actions');

	const FolderErrorCode = Object.freeze({
		limitExceeded: 'FOLDER_LIMIT_EXCEEDED',
		chatsLimitExceeded: 'FOLDER_CHATS_LIMIT_EXCEEDED',
		chatNotEligible: 'FOLDER_CHAT_NOT_ELIGIBLE',
		operationNotSupported: 'FOLDER_OPERATION_NOT_SUPPORTED',
		// The set of the visible folders the save was built against is not the one on the server
		// any more: the screen is stale and its edits cannot be applied to a list nobody sees.
		listStaleScreen: 'FOLDER_SORT_STALE_SCREEN',
		hideNotAllowed: 'FOLDER_HIDE_NOT_ALLOWED',
	});

	const ErrorMessageMap = Object.freeze({
		[FolderErrorCode.limitExceeded]: 'IMMOBILE_MESSENGER_FOLDER_ERROR_LIMIT',
		[FolderErrorCode.chatsLimitExceeded]: 'IMMOBILE_MESSENGER_FOLDER_ERROR_CHATS_LIMIT',
		[FolderErrorCode.chatNotEligible]: 'IMMOBILE_MESSENGER_FOLDER_ERROR_CHAT_NOT_ELIGIBLE',
		[FolderErrorCode.operationNotSupported]: 'IMMOBILE_MESSENGER_FOLDER_ERROR_OPERATION_NOT_SUPPORTED',
		[FolderErrorCode.listStaleScreen]: 'IMMOBILE_MESSENGER_FOLDER_ERROR_LIST_STALE_SCREEN',
		[FolderErrorCode.hideNotAllowed]: 'IMMOBILE_MESSENGER_FOLDER_ERROR_HIDE_NOT_ALLOWED',
	});

	// The server error carries its code alone, so the number of the phrase comes from the same limits
	// snapshot the input cutoff reads.
	const ErrorReplacementsMap = Object.freeze({
		[FolderErrorCode.limitExceeded]: () => ({ '#LIMIT#': getMaxPersonalFolders() }),
		[FolderErrorCode.chatsLimitExceeded]: () => ({ '#LIMIT#': getMaxChatsPerFolder() }),
	});

	const getErrors = (error) => {
		if (Type.isArray(error))
		{
			return error;
		}

		if (Type.isArray(error?.errors))
		{
			return error.errors;
		}

		return [error].filter(Boolean);
	};

	const getErrorCode = (error) => {
		const errors = getErrors(error);
		const firstError = errors.find((item) => Type.isStringFilled(item?.code));

		return firstError?.code ?? null;
	};

	// updateFolder throws Array<{ method, error }>; unwrap inner error before mapping.
	const normalizeError = (error) => {
		if (Type.isArray(error) && error[0]?.error && !Type.isStringFilled(error[0]?.code))
		{
			return error[0].error;
		}

		return error;
	};

	// The refusal of a stale screen is answered by the screen itself, so the code is read out of the
	// error shape here and not a second time there.
	const getFolderErrorCode = (error) => getErrorCode(normalizeError(error));

	const showFolderActionErrorToast = (error, layoutWidget) => {
		const errorCode = getFolderErrorCode(error);
		const messageId = ErrorMessageMap[errorCode] ?? 'IMMOBILE_MESSENGER_FOLDER_ERROR_GENERIC';
		const replacements = ErrorReplacementsMap[errorCode]?.() ?? {};
		Notification.showErrorToast({ message: Loc.getMessage(messageId, replacements) }, layoutWidget);
	};

	// For a refusal with no code to map, and for the undo of a hide: the readings of the folder list
	// screen speak of a list the person reading a toast never opened.
	const showFolderGenericErrorToast = (layoutWidget) => showFolderActionErrorToast(null, layoutWidget);

	// The composition routes name the operation instead of the code: FOLDER_OPERATION_NOT_SUPPORTED is
	// shared by the whole folder domain and says nothing of which of the two failed. Same split as on the web.
	const showSourcesLoadErrorToast = (layoutWidget) => Notification.showErrorToast(
		{ message: Loc.getMessage('IMMOBILE_MESSENGER_FOLDER_ERROR_SOURCES_LOAD') },
		layoutWidget,
	);

	const showSourcesUpdateErrorToast = (layoutWidget) => Notification.showErrorToast(
		{ message: Loc.getMessage('IMMOBILE_MESSENGER_FOLDER_ERROR_SOURCES_UPDATE') },
		layoutWidget,
	);

	/**
	 * @param {{ folderId: number, title: string, chatIds?: number[], layoutWidget?: object }} options
	 */
	const updateFolder = async ({ folderId, title, chatIds, layoutWidget }) => {
		try
		{
			return await FolderService.updateFolder({ folderId, title, chatIds });
		}
		catch (error)
		{
			logger.error('updateFolder.error', error);
			showFolderActionErrorToast(error, layoutWidget);
			throw error;
		}
	};

	/**
	 * @param {{ title: string, chatIds?: number[], layoutWidget?: object }} options
	 */
	const createFolder = async ({ title, chatIds, layoutWidget }) => {
		try
		{
			return await FolderService.createFolder({ title, chatIds });
		}
		catch (error)
		{
			logger.error('createFolder.error', error);
			showFolderActionErrorToast(error, layoutWidget);
			throw error;
		}
	};

	/**
	 * Shows confirm-dialog. Resolves true on successful deletion, false on user cancel,
	 * rejects on REST error (toast already shown).
	 * @param {{ folderId: number, layoutWidget?: object }} options
	 * @return {Promise<boolean>}
	 */
	const deleteFolder = ({ folderId, layoutWidget }) => new Promise((resolve, reject) => {
		confirmDestructiveAction({
			title: Loc.getMessage('IMMOBILE_MESSENGER_FOLDER_DELETE_CONFIRM_TITLE'),
			description: Loc.getMessage('IMMOBILE_MESSENGER_FOLDER_DELETE_CONFIRM_DESCRIPTION'),
			destructionText: Loc.getMessage('IMMOBILE_MESSENGER_FOLDER_DELETE_CONFIRM_DESTRUCTION'),
			cancelText: Loc.getMessage('IMMOBILE_MESSENGER_FOLDER_DELETE_CONFIRM_CANCEL'),
			onDestruct: async () => {
				try
				{
					await FolderService.deleteFolder({ folderId });
					resolve(true);
				}
				catch (error)
				{
					logger.error('deleteFolder.error', error);
					showFolderActionErrorToast(error, layoutWidget);
					reject(error);
				}
			},
			onCancel: () => resolve(false),
		});
	});

	// The return is read off the answer and not off the set that was sent: the server may have left
	// the edit undone - the folder was deleted from another device - and then there is nothing to
	// confirm.
	const hasRestoredFolders = (folders, foldersToShow) => {
		const requestedIds = new Set(foldersToShow);

		return folders.some((folder) => requestedIds.has(folder.id) && folder.hiddenByUser === false);
	};

	// One message answers the whole save, whatever it cost: a save that brought folders back says so,
	// any other one is confirmed in general terms. The text of the return rides in `params`, which the
	// toast mixes in over its own phrase - the same way the error texts get there.
	const showSaveListSuccessToast = (hasRestored, layoutWidget) => {
		const params = hasRestored
			? { message: Loc.getMessage('IMMOBILE_MESSENGER_FOLDER_SHOW_COMPLETE') }
			: {};

		Notification.showToast(ToastType.folderSorted, layoutWidget, params);
	};

	/**
	 * Saves the folder list screen: the order of the navigation, the folders coming back to it and
	 * the folders leaving it. The barrier of the network stands here as it does in hideFolder(), so
	 * the screen knows nothing of the network. Resolves false when the barrier stopped the save.
	 *
	 * @param {{
	 *   folderIds: number[],
	 *   foldersToShow?: number[],
	 *   foldersToHide?: number[],
	 *   layoutWidget?: object,
	 * }} options
	 * @return {Promise<boolean>}
	 */
	const saveFolderList = async ({ folderIds, foldersToShow = [], foldersToHide = [], layoutWidget }) => {
		if (!isOnline())
		{
			Notification.showOfflineToast({}, layoutWidget);

			return false;
		}

		try
		{
			const folders = await FolderService.saveFolderList({ folderIds, foldersToShow, foldersToHide });
			showSaveListSuccessToast(hasRestoredFolders(folders, foldersToShow), layoutWidget);

			return true;
		}
		catch (error)
		{
			logger.error('saveFolderList.error', error);
			showFolderActionErrorToast(error, layoutWidget);
			throw error;
		}
	};

	/**
	 * The folder of the general list, the one object that carries the composition of that list.
	 *
	 * @return {?FolderModelState}
	 */
	const getAllFolder = () => FolderComposition.getFolderByTabId(NavigationTabId.all);

	/**
	 * @return {string[]} the source codes the general list carries now
	 */
	const getAllSourceCodes = () => getAllFolder()?.sourceFolders ?? [];

	/**
	 * Hides one folder from the navigation. The barrier of the network stands here and not in the
	 * menu: the screen save goes through a wrapper of its own, and a rule written twice is a rule
	 * that drifts apart.
	 *
	 * @param {{ folderId: number, layoutWidget?: object }} options
	 * @return {Promise<?string[]>} the sources this hide switched on in the general list, as the
	 *   server counted them, or null when the barrier stopped the action - the caller then has
	 *   nothing to confirm
	 */
	const hideFolder = async ({ folderId, layoutWidget }) => {
		if (!isOnline())
		{
			Notification.showOfflineToast({}, layoutWidget);

			return null;
		}

		try
		{
			// Counted by the server, not by comparing the composition before and after: a stored one
			// lagging behind a late pull event would make the way back switch off somebody else's source.
			const { returnedSourceCodes } = await FolderService.hideFolder({ folderId });

			return returnedSourceCodes;
		}
		catch (error)
		{
			logger.error('hideFolder.error', error);
			showFolderActionErrorToast(error, layoutWidget);
			throw error;
		}
	};

	/**
	 * Brings one folder back into the navigation. The barrier of the network stands here, next to the
	 * one of the hide and for the same reason: a rule written twice is a rule that drifts apart.
	 *
	 * @param {{ folderId: number, layoutWidget?: object }} options
	 * @return {Promise<boolean>} false when the barrier stopped the action - the caller then has
	 *   nothing to follow it with
	 */
	const showFolder = async ({ folderId, layoutWidget }) => {
		if (!isOnline())
		{
			Notification.showOfflineToast({}, layoutWidget);

			return false;
		}

		try
		{
			await FolderService.showFolder({ folderId });

			return true;
		}
		catch (error)
		{
			logger.error('showFolder.error', error);
			showFolderGenericErrorToast(layoutWidget);
			throw error;
		}
	};

	/**
	 * Switches the notification rule of one folder. The barrier of the network stands here, next to
	 * the one of the hide and for the same reason: two menus call this and a rule written twice is a
	 * rule that drifts apart. Resolves false when the barrier stopped the action.
	 *
	 * @param {{ folderId: number, isMuted: boolean, layoutWidget?: object }} options
	 * @return {Promise<boolean>}
	 */
	const setFolderMute = async ({ folderId, isMuted, layoutWidget }) => {
		if (!isOnline())
		{
			Notification.showOfflineToast({}, layoutWidget);

			return false;
		}

		try
		{
			await FolderService.setMuted({ folderId, isMuted });

			return true;
		}
		catch (error)
		{
			logger.error('setFolderMute.error', error);
			showFolderActionErrorToast(error, layoutWidget);
			throw error;
		}
	};

	/**
	 * Re-reads the folder snapshot after the server refused by the access invariant: the canHide the
	 * screen was built against is out of date. Best effort over a refusal the caller has already
	 * reported - a re-read that fails shows no second toast and reaches nobody.
	 *
	 * @return {Promise<void>}
	 */
	const reloadFolderList = async () => {
		try
		{
			await FolderService.reloadList();
		}
		catch (error)
		{
			logger.error('reloadFolderList.error', error);
		}
	};

	/**
	 * @param {{ chatId: number, folderIds: number[], layoutWidget?: object }} options
	 */
	const setChatFolders = async ({ chatId, folderIds, layoutWidget }) => {
		try
		{
			return await FolderService.setChatFolders({ chatId, folderIds });
		}
		catch (error)
		{
			logger.error('setChatFolders.error', error);
			showFolderActionErrorToast(error, layoutWidget);
			throw error;
		}
	};

	/**
	 * @param {{ folderId: number, layoutWidget?: object }} options
	 * @return {Promise<{sources: Array, folders: Array}>}
	 */
	const getFolderSources = async ({ folderId, layoutWidget }) => {
		try
		{
			return await FolderService.getSources({ folderId });
		}
		catch (error)
		{
			logger.error('getFolderSources.error', error);
			showSourcesLoadErrorToast(layoutWidget);
			throw error;
		}
	};

	/**
	 * Saves the composition of the general list. The barrier of the network stands here, next to the
	 * one of the hide and for the same reason: two callers write this composition - the setup screen
	 * and the way back of a hide - and a rule written twice is a rule that drifts apart.
	 *
	 * @param {{ folderId: number, sourceCodes: string[], layoutWidget?: object }} options
	 * @return {Promise<?string[]>} the composition the server saved, or null when the barrier stopped
	 *   the action - nothing was written and the caller has nothing to confirm
	 */
	const updateFolderSources = async ({ folderId, sourceCodes, layoutWidget }) => {
		if (!isOnline())
		{
			Notification.showOfflineToast({}, layoutWidget);

			return null;
		}

		try
		{
			return await FolderService.updateSources({ folderId, sourceCodes });
		}
		catch (error)
		{
			logger.error('updateFolderSources.error', error);
			showSourcesUpdateErrorToast(layoutWidget);
			throw error;
		}
	};

	const showUpdateSuccessToast = (layoutWidget) => Notification.showToast(ToastType.folderUpdated, layoutWidget);
	const showCreateSuccessToast = (layoutWidget) => Notification.showToast(ToastType.folderCreated, layoutWidget);
	const showDeleteSuccessToast = (layoutWidget) => Notification.showToast(ToastType.folderDeleted, layoutWidget);
	const showSetChatFoldersSuccessToast = (layoutWidget) => Notification.showToast(ToastType.folderSetChat, layoutWidget);

	/**
	 * The way back of a hide: the folder returns to the navigation and the chats it brought into the
	 * general list leave again.
	 *
	 * The two steps go in this order and no other: while the folder stays hidden the server keeps
	 * the source of its section in the composition, so switching it off any earlier writes nothing.
	 *
	 * @param {{ folderId: number, returnedSourceCodes: ?string[], layoutWidget?: object }} options
	 * @return {Promise<void>}
	 */
	const undoHide = async ({ folderId, returnedSourceCodes, layoutWidget }) => {
		// A first step the barrier stopped wrote nothing: the folder stays hidden, the server keeps the
		// source of its section in the composition, and the second step would only refuse a second time.
		const shown = await showFolder({ folderId, layoutWidget });
		if (!shown)
		{
			return;
		}

		if (!Type.isArrayFilled(returnedSourceCodes))
		{
			return;
		}

		const allFolder = getAllFolder();
		if (!allFolder)
		{
			return;
		}

		// Read again and never taken from before the hide: a set from back then would overwrite
		// whatever the person or another device switched meanwhile.
		const remainingSources = getAllSourceCodes().filter((code) => !returnedSourceCodes.includes(code));

		await updateFolderSources({ folderId: allFolder.id, sourceCodes: remainingSources, layoutWidget });
	};

	/**
	 * The promise of the chats follows a property of the folder and not the change this hide made: a
	 * folder whose chats were in the general list already reads the very same phrase. The way back
	 * rides with that promise alone - the other message says nothing about the general list.
	 *
	 * @param {?FolderModelState} folder
	 * @param {?string[]} [returnedSourceCodes] the sources the hide switched on, as hideFolder() got
	 *   them from the server
	 * @param {object} [layoutWidget]
	 */
	const showHideSuccessToast = (folder, returnedSourceCodes, layoutWidget) => {
		if (!hasOwnSourceInAll(folder))
		{
			Notification.showToast(ToastType.folderHidden, layoutWidget);

			return;
		}

		Notification.showToast(ToastType.folderHiddenChatsInAll, layoutWidget, {
			onButtonTap: () => undoHide({ folderId: folder.id, returnedSourceCodes, layoutWidget }).catch(() => {}),
		});
	};

	module.exports = {
		updateFolder,
		createFolder,
		deleteFolder,
		saveFolderList,
		setChatFolders,
		hideFolder,
		showFolder,
		setFolderMute,
		reloadFolderList,
		getFolderSources,
		updateFolderSources,
		showFolderGenericErrorToast,
		showUpdateSuccessToast,
		showCreateSuccessToast,
		showDeleteSuccessToast,
		showSetChatFoldersSuccessToast,
		showHideSuccessToast,
		FolderErrorCode,
		getFolderErrorCode,
	};
});
