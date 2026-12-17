/**
 * @module im/messenger/controller/sidebar-v2/utils/file
 */
jn.define('im/messenger/controller/sidebar-v2/utils/file', (require, exports, module) => {
	const { Filesystem, utils } = require('native/filesystem');

	const { Type } = require('type');
	const { PerfPoint } = require('debug/prism');
	const { Loc } = require('im/messenger/loc');
	const { NotifyManager } = require('notify-manager');
	const { showToast, showErrorToast } = require('toast');
	const { withCurrentDomain } = require('utils/url');
	const { Icon } = require('assets/icons');

	const { ErrorType, RestMethod } = require('im/messenger/const');
	const { DiskService, getRestErrorCode } = require('im/messenger/provider/services/disk');
	const { showDeleteFileAlert } = require('im/messenger/lib/ui/alert');
	const { showGalleryAccessAlert } = require('im/messenger/controller/dialog/lib/message-menu');
	const {
		SidebarFileDeleteService,
	} = require('im/messenger/controller/sidebar-v2/services/file-delete-service');

	const { getLogger } = require('im/messenger/lib/logger');
	const logger = getLogger('SidebarV2--utils-file');

	/**
	 * The refusal of the download policy, one phrase for either path: the person is told that the
	 * portal does not allow the export of a video note, and not that the action has failed.
	 */
	function showDownloadRestrictedToast()
	{
		showErrorToast({
			icon: Icon.CROSS,
			message: Loc.getMessage('IMMOBILE_SIDEBAR_V2_FILE_ACTION_MENU_DOWNLOAD_VIDEO_NOTE_RESTRICTED'),
		});
	}

	function showDownloadToDeviceFailureToast()
	{
		showErrorToast({
			icon: Icon.CROSS,
			message: Loc.getMessage('IMMOBILE_SIDEBAR_V2_FILE_ACTION_MENU_DOWNLOAD_TO_DEVICE_ERROR'),
		});
	}

	/**
	 * The same words the menu of a message says after the same save: one action told about in two
	 * places must not read as two different ones.
	 */
	function showDownloadToDeviceSuccessToast()
	{
		showToast({
			icon: Icon.DOWNLOAD,
			message: Loc.getMessage('IMMOBILE_SIDEBAR_V2_FILE_ACTION_MENU_DOWNLOAD_TO_DEVICE_SUCCESS'),
		});
	}

	/**
	 * A video note goes to the gallery of the device, with the words the menu of a message says after
	 * the same save.
	 */
	function showVideoToGallerySuccessToast()
	{
		showToast({
			icon: Icon.IMAGE,
			message: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_MESSAGE_MENU_DOWNLOAD_VIDEO_TO_DEVICE_SUCCESS'),
		});
	}

	/**
	 * Whether the server allows the export of the file. A request that failed is not a refusal and
	 * goes up to the caller, which reports it as a download failure.
	 *
	 * @param {string|number} fileId
	 * @returns {Promise<boolean>}
	 */
	async function requestDownloadPermission(fileId)
	{
		try
		{
			const downloadUrl = await new DiskService().getDownloadUrl(fileId);

			return Type.isStringFilled(downloadUrl);
		}
		catch (error)
		{
			if (getRestErrorCode(error) === ErrorType.file.videoNoteDownloadRestricted)
			{
				return false;
			}

			throw error;
		}
	}

	/**
	 * @param {{ fileId: string|number, fileUrl: string, isVideoNote: boolean }} params
	 * @returns {Promise<boolean>}
	 */
	async function isDownloadAllowed({ fileId, fileUrl, isVideoNote })
	{
		if (!isVideoNote)
		{
			return true;
		}

		const isPermitted = await requestDownloadPermission(fileId);

		// The permission answers for the policy and not for the address behind it, so the address the
		// native downloader is given is checked on its own: an empty one never reaches it.
		if (!isPermitted || !Type.isStringFilled(fileUrl))
		{
			showDownloadRestrictedToast();

			return false;
		}

		return true;
	}

	/**
	 * Two stages the person sees as one: the file is fetched from the portal, then handed to the
	 * platform to be put where the person chooses. They are kept apart here because only the first one
	 * runs under the loading indicator, and an indicator already hidden must not be asked for its
	 * error state a second time.
	 *
	 * A video note is put into the gallery of the device and every other file into its file storage.
	 *
	 * @param {string} fileUrl
	 * @param {boolean} isVideoNote
	 * @param {PerfPoint} point the measurement the caller opened at the tap
	 * @returns {Promise<void>}
	 */
	async function saveFileToDevice(fileUrl, isVideoNote, point)
	{
		const fileDownloadUrl = withCurrentDomain(fileUrl);

		let localPath;

		NotifyManager.showLoadingIndicator();
		try
		{
			point.startPoint('Fetch File');
			localPath = await Filesystem.downloadFile(fileDownloadUrl);
			point.endPoint('Fetch File', { status: 'ok' });
		}
		catch (error)
		{
			point.endPoint('Fetch File', { status: 'error' });
			NotifyManager.hideLoadingIndicator(false, 'error');
			logger.error('saveFileToDevice: download:', error);
			showDownloadToDeviceFailureToast();

			return;
		}

		NotifyManager.hideLoadingIndicatorWithoutFallback();

		// The measurement stops with the handover and does not cover the stage below: that stage waits
		// for the person in the system dialog of the platform, and a cancelled dialog never answers at
		// all, so a point carried into it would stay open for the life of the context and the stages
		// that did finish would have no closed sample to show.
		point.end();

		try
		{
			// The native save answers only after the person has answered the system dialog of the
			// platform, so the toast follows that answer and not the handover of the file: a "saved"
			// shown before the person agreed to save would be worse than the silence there was here.
			// A cancelled dialog leaves the answer unspoken altogether, and then nothing is said to the
			// person either - which is what a cancelled action deserves.
			await (isVideoNote ? utils.saveToLibrary(localPath) : utils.saveFile(localPath));
		}
		catch (error)
		{
			logger.error('saveFileToDevice: save:', error);
			if (isVideoNote && String(error).includes('Authorization denied'))
			{
				showGalleryAccessAlert();
			}
			else
			{
				showDownloadToDeviceFailureToast();
			}

			return;
		}

		if (isVideoNote)
		{
			showVideoToGallerySuccessToast();
		}
		else
		{
			showDownloadToDeviceSuccessToast();
		}
	}

	/**
	 * A video note leaves the chat only with the permission of the server: the option of the portal is
	 * a snapshot taken when the menu was built, so the policy is asked again at the moment of the tap.
	 * Every other file is downloaded as before and asks the server nothing.
	 *
	 * @param {{ fileId: string|number, fileUrl: string, isVideoNote: boolean }} params
	 */
	async function downloadFileToDevice({ fileId, fileUrl, isVideoNote })
	{
		// The badge the menu of a message uses for the same save: one action reached from two places
		// must read as one, and the label says which place it was reached from. The point is opened by
		// the caller of the two functions and closed by it as well, except at the handover to the
		// platform, which only the second function knows about.
		const point = new PerfPoint('IM Save File To Device', `sidebar file ${fileId}`).start();

		try
		{
			point.startPoint('Download Permission');
			const isAllowed = await isDownloadAllowed({ fileId, fileUrl, isVideoNote });
			point.endPoint('Download Permission', { isAllowed });
			if (!isAllowed)
			{
				// The refusal is the end of the action, and the `finally` that closes the point sits
				// on the call below, which this branch never reaches.
				point.end();

				return;
			}
		}
		catch (error)
		{
			point.endPoint('Download Permission', { status: 'error' });
			point.end();

			logger.error('downloadFileToDevice: download permission request failed', error);
			showDownloadToDeviceFailureToast();

			return;
		}

		try
		{
			await saveFileToDevice(fileUrl, isVideoNote, point);
		}
		finally
		{
			point.end();
		}
	}

	function downloadFileToDisk(fileId)
	{
		const queryParams = {
			file_id: fileId,
		};

		BX.rest.callMethod(
			RestMethod.imDiskFileSave,
			queryParams,
		).then(() => {
			showToast({
				icon: Icon.CHECK,
				message: Loc.getMessage('IMMOBILE_SIDEBAR_V2_FILE_ACTION_MENU_DOWNLOAD_TO_DISK_SUCCESS'),
			});
		}).catch((error) => {
			logger.error('disk save error: ', error);

			// The refusal of the policy is named to the person: the portal does not allow the export,
			// and that must not look like a save that failed on its way.
			if (getRestErrorCode(error) === ErrorType.file.videoNoteDownloadRestricted)
			{
				showDownloadRestrictedToast();

				return;
			}

			showErrorToast({
				icon: Icon.CROSS,
				message: Loc.getMessage('IMMOBILE_SIDEBAR_V2_FILE_ACTION_MENU_DOWNLOAD_TO_DISK_ERROR'),
			});
		})
		;
	}

	/**
	 * Removal of a file is final and asks before it happens, the way every destructive action of the
	 * messenger asks. The list is corrected by the service and only after the server has agreed, so a
	 * refusal leaves the tab as it was and is named to the person by the toast.
	 *
	 * @param {object} params
	 * @param {number} params.chatId
	 * @param {number} params.sidebarFileId id of the record of the tab
	 * @param {number|string} params.fileId id of the file behind that record
	 */
	function deleteFile({ chatId, sidebarFileId, fileId })
	{
		showDeleteFileAlert({
			deleteCallback: async () => {
				try
				{
					await new SidebarFileDeleteService().delete({ chatId, sidebarFileId, fileId });
				}
				catch (error)
				{
					logger.error('deleteFile:', error);

					showErrorToast({
						icon: Icon.CROSS,
						message: Loc.getMessage('IMMOBILE_SIDEBAR_V2_FILE_ACTION_MENU_DELETE_ERROR'),
					});
				}
			},
		});
	}

	module.exports = {
		downloadFileToDevice,
		downloadFileToDisk,
		deleteFile,
	};
});
