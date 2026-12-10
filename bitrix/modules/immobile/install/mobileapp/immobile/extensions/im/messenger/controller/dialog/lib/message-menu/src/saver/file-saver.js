/**
 * @module im/messenger/controller/dialog/lib/message-menu/src/saver/file-saver
 */
jn.define('im/messenger/controller/dialog/lib/message-menu/src/saver/file-saver', (require, exports, module) => {
	const { Loc } = require('im/messenger/loc');
	const { Type } = require('type');
	const { PerfPoint } = require('debug/prism');
	const { fileSaver: fileSaverUtility } = require('utils/file');
	const { Alert, ButtonType } = require('alert');
	const { MobileFeature } = require('im/messenger/lib/feature');
	const { FileDownloadType, Analytics, ErrorType } = require('im/messenger/const');
	const { AnalyticsService } = require('im/messenger/provider/services/analytics');
	const { getRestErrorCode } = require('im/messenger/provider/services/disk');
	const { ServerDownloadMenu } = require('im/messenger/controller/file-download-menu');
	const { BaseSaver } = require('im/messenger/controller/dialog/lib/message-menu/src/saver/base-saver');
	const { showDownloadRestrictedToast } = require(
		'im/messenger/controller/dialog/lib/message-menu/src/saver/save-toast',
	);

	/**
	 * @class FileSaver
	 */
	class FileSaver extends BaseSaver
	{
		/**
		 * A set the download policy emptied saves nothing and says nothing, the same way the menu of a
		 * message already stops such an action before it starts. The caller of a file block counts the
		 * files of the block and not the ones the policy left, so the last word on an empty set is here.
		 */
		async save()
		{
			if (this.getFiles().length === 0)
			{
				return;
			}

			const messageId = String(this.messageHelper.messageId);
			const canDownloadByMessage = this.canDownloadFilesByMessage();
			const downloadMethod = canDownloadByMessage
				? this.multipleFilesDownload
				: this.fallbackMultipleFilesDownload;

			// The point starts after the guard: an action stopped before it began has no sample to give.
			const point = new PerfPoint('IM Save File To Device', `message ${messageId}`).start();

			try
			{
				point.startPoint('Download Permission');
				const isAllowed = await this.#isDownloadAllowed();
				point.endPoint('Download Permission', { isAllowed });
				if (!isAllowed)
				{
					return;
				}

				point.startPoint('Fetch Files');
				const localPaths = await downloadMethod(messageId);
				point.endPoint('Fetch Files', {
					source: canDownloadByMessage ? 'message batch' : 'url list',
					itemsCount: localPaths?.length ?? 0,
				});

				if (!localPaths)
				{
					return;
				}

				// The measurement stops with the handover and does not cover the save below: that save
				// waits for the person in the system dialog of the platform, and a cancelled dialog
				// never answers at all, so a point carried into it would stay open for the life of the
				// context and the stages that did finish would have no closed sample to show.
				point.end();

				await this.saveFiles(localPaths);
			}
			catch (error)
			{
				// A throw leaves the phase it came from open, and `endPoint` of a phase already
				// closed does nothing, so the two keys together close whichever one was running.
				point.endPoint('Download Permission', { status: 'error' });
				point.endPoint('Fetch Files', { status: 'error' });

				this.downloadFailure(Analytics.DownloadErrorStatus.toDevice);
				this.logger.error('MessageMenu.saveFiles.catch:', error);
			}
			finally
			{
				point.end();
			}
		}

		/**
		 * The native batch warms the cache and gives the iOS download menu, but it is scoped to the
		 * files of the message itself: block files are out of its list, and the download link of a
		 * single block must not pull the files of the whole message. A set narrowed by the download
		 * policy is out too - the batch takes the message whole and cannot leave a file behind.
		 * All three cases go the URL list path instead, at the cost of the native download UI.
		 *
		 * @protected
		 * @returns {boolean}
		 */
		canDownloadFilesByMessage()
		{
			if (
				this.hasExplicitFileScope()
				|| this.messageHelper.getBlockFiles().length > 0
				|| this.hasRestrictedFiles()
			)
			{
				return false;
			}

			return MobileFeature.isMultipleFilesDownloadSupported()
				&& this.messageHelper.isGallery
				&& !this.messageHelper.isMediaGallery;
		}

		/**
		 * A lone video note leaves the device only with the permission of the server: the feature of
		 * the portal is a snapshot of the load, and at the moment of the tap it says exactly what it
		 * said when the menu was built, so the policy is asked of `im.v2.File.download`. Every other
		 * set of files is downloaded as before and asks the server nothing.
		 *
		 * @returns {Promise<boolean>}
		 */
		async #isDownloadAllowed()
		{
			const videoNote = this.#getSingleVideoNote();
			if (!videoNote)
			{
				return true;
			}

			const isPermitted = await this.#requestDownloadPermission(videoNote.id);

			// The permission answers for the policy and not for the model behind it, so the address
			// the native downloader is given is checked on its own: an empty one never reaches it.
			if (!isPermitted || !Type.isStringFilled(videoNote.urlDownload))
			{
				showDownloadRestrictedToast({ parentWidget: this.parentWidget });

				return false;
			}

			return true;
		}

		/**
		 * Whether the server allows the export of the file. An answer naming no address is read as a
		 * refusal too: the address is what the policy empties. A request that failed is not a refusal
		 * and goes up to the caller, which reports it as a download failure.
		 *
		 * @param {FileId} fileId
		 * @returns {Promise<boolean>}
		 */
		async #requestDownloadPermission(fileId)
		{
			try
			{
				const downloadUrl = await this.dialogLocator.get('disk-service').getDownloadUrl(fileId);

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
		 * @returns {FilesModelState|null} the file of a set that holds a single video note
		 */
		#getSingleVideoNote()
		{
			const files = this.getFiles();

			return files.length === 1 && files[0].isVideoNote ? files[0] : null;
		}

		/**
		 * @private
		 * @param {MessageId} messageId
		 * @returns {Promise<String[]|null>}
		 */
		multipleFilesDownload = async (messageId) => {
			const isAllContentCache = await this.view.isAllContentCache(messageId);

			if (!isAllContentCache)
			{
				const downloadFiles = () => this.view.downloadFilesForMessage(messageId);

				if (Application.getPlatform() === 'ios')
				{
					void ServerDownloadMenu.open({
						onDownload: downloadFiles,
					});

					return null;
				}

				await downloadFiles();
			}

			return this.view.getLocalPathListForMessage(messageId);
		};

		/**
		 * @private
		 * @returns {Promise<String[]|null>}
		 */
		fallbackMultipleFilesDownload = async () => {
			const downloadResult = await fileSaverUtility().downloadFileToLocalCache(
				this.getFiles().map((file) => file.urlDownload),
			);
			const isSuccessDownloaded = downloadResult.every((result) => result.status === 'fulfilled');

			if (isSuccessDownloaded)
			{
				return downloadResult.map((result) => result.value);
			}

			this.downloadFailure(Analytics.DownloadErrorStatus.multipleFiles);

			return null;
		};

		async saveFiles(filePaths)
		{
			const isMediaFileSet = this.isMediaFileSet();

			try
			{
				const saver = this.getDeviceSaver(isMediaFileSet);

				await saver(filePaths);
				this.showSuccessSaveToast();
				this.sendAnalytics();
			}
			catch (error)
			{
				const isAuthorizationDenied = (saveError) => String(saveError)?.includes('Authorization denied');

				const isPermissionDeniedError = Type.isArray(error)
					? error.find(({ reason }) => isAuthorizationDenied(reason))
					: isAuthorizationDenied(error);

				if (isPermissionDeniedError)
				{
					this.#showSettings();
				}
				else if (isMediaFileSet)
				{
					this.downloadFailure(Analytics.DownloadErrorStatus.toGallery);
				}
				else
				{
					// The set that stays out of the gallery has no error status of its own, and the one
					// of the gallery would name a place its files never reached, so the failure is
					// shown to the person and sent nowhere.
					this.showSaveFailureToast();
				}

				this.logger.error('MessageMenu.saveFiles.catch:', error);
			}
		}

		/**
		 * The save the set of files is given to. The utility builds a new instance on every call and
		 * keeps both saves on it, so the choice between them lives here and nowhere else.
		 *
		 * @protected
		 * @param {boolean} isMediaFileSet
		 * @returns {function(Array<string>): Promise}
		 */
		getDeviceSaver(isMediaFileSet)
		{
			return isMediaFileSet
				? fileSaverUtility().saveToMediaLibrary
				: fileSaverUtility().saveToStorage;
		}

		getType()
		{
			return FileDownloadType.device;
		}

		sendAnalytics()
		{
			AnalyticsService.getInstance().sendDownloadToDevice(this.getAnalyticsParams());
		}

		#showSettings = () => {
			Alert.confirm(
				null,
				Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_MESSAGE_MENU_DOWNLOAD_TO_GALLERY_FAILURE'),
				[
					{
						type: ButtonType.DEFAULT,
						text: Loc.getMessage(
							'IMMOBILE_MESSENGER_DIALOG_MESSAGE_MENU_DOWNLOAD_TO_GALLERY_FAILURE_NO',
						),
					},
					{
						type: ButtonType.DEFAULT,
						text: Loc.getMessage(
							'IMMOBILE_MESSENGER_DIALOG_MESSAGE_MENU_DOWNLOAD_TO_GALLERY_FAILURE_SETTINGS',
						),
						onPress: () => {
							Application.openSettings();
						},
					},
				],
			);
		};
	}

	module.exports = {
		/**
		 * @param {BaseSaver} props
		 * @returns {FileSaver}
		 */
		fileSaver: (props) => new FileSaver(props),
	};
});
