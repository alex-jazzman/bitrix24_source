/**
 * @module im/messenger/provider/services/sending/service
 */
jn.define('im/messenger/provider/services/sending/service', (require, exports, module) => {
	const { Type } = require('type');
	const { Uuid } = require('utils/uuid');
	const { clone } = require('utils/object');
	const { PerfPoint } = require('debug/prism');

	const {
		EventType,
		SubTitleIconType,
		ErrorCode,
	} = require('im/messenger/const');
	const { AfterScrollMessagePosition } = require('im/messenger/view/dialog');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { Notification, ToastType } = require('im/messenger/lib/ui/notification');
	const { LoggerManager } = require('im/messenger/lib/logger');
	const { AnalyticsService } = require('im/messenger/provider/services/analytics');
	const { MessageRest } = require('im/messenger/provider/rest');
	const { FileUploadService } = require('im/messenger/provider/services/sending/file');
	const { FilesUploadService } = require('im/messenger/provider/services/sending/files');

	const logger = LoggerManager.getInstance().getLogger('service--sending');

	const UPLOAD_FILES_CHUNK_SIZE = 10;
	const UPLOAD_FILES_LIMIT = 100;

	/**
	 * @implements {Unsubscribable}
	 * @class SendingService
	 */
	class SendingService
	{
		#fileUploadService = null;
		#filesUploadService = null;

		constructor()
		{
			/**
			 * @private
			 * @type {MessengerCoreStore}
			 */
			this.store = serviceLocator.get('core').getStore();
			this.messageRest = MessageRest;
		}

		/**
		 * @param {ForwardTransportParams} params
		 * @return {Promise<ForwardTransportResponse>}
		 */
		sendForwardMessages({ dialogId, forwardIds })
		{
			return this.messageRest.send({ dialogId, forwardIds });
		}

		/**
		 * @deprecated
		 * @return {FileUploadService}
		 */
		get fileUploadService()
		{
			this.#fileUploadService = this.#fileUploadService ?? new FileUploadService();

			return this.#fileUploadService;
		}

		/**
		 * @return {FilesUploadService}
		 */
		get filesUploadService()
		{
			this.#filesUploadService = this.#filesUploadService ?? new FilesUploadService();

			return this.#filesUploadService;
		}

		uploadContactPhoto(dialogId, photoUrl)
		{
			return this.filesUploadService.uploadContactPhoto(dialogId, photoUrl);
		}

		unsubscribeEvents()
		{
			this.filesUploadService.unsubscribeEvents();
		}

		/**
		 * @param {DialogId} dialogId
		 * @param {Array} fileList
		 * @param {string?} text
		 * @param {Object?} params
		 * @param {(string) => Promise<string>} params.prepareFile
		 * @param {string?} params.temporaryMessageId - the id of the message of the files from the Disk
		 * @return {Promise}
		 */
		async sendFiles(dialogId, fileList, text = '', params = {})
		{
			logger.log(`${this.constructor.name}.sendFiles:`, dialogId, fileList, text, params);

			if (!dialogId)
			{
				return new Error(`${this.constructor.name}.sendFiles: dialogId not found`);
			}

			if (fileList.length === 0)
			{
				return new Error(`${this.constructor.name}.sendFiles fileList is empty`);
			}

			if (fileList.length > UPLOAD_FILES_LIMIT)
			{
				// eslint-disable-next-line no-param-reassign
				fileList = fileList.slice(0, UPLOAD_FILES_LIMIT);
				Notification.showToast(ToastType.sendFilesGalleryLimitExceeded);

				AnalyticsService.getInstance().sendToastShownGalleryLimitExceeded({
					dialogId,
					filesCount: fileList.length,
				});
			}

			const deviceFileList = [];
			const diskFileList = [];
			fileList.forEach((file) => {
				if (file.dataAttributes)
				{
					diskFileList.push(file);

					return;
				}

				deviceFileList.push(file);
			});

			if (Type.isArrayFilled(deviceFileList))
			{
				return this.#sendFilesFromDevice(dialogId, deviceFileList, text, params);
			}

			if (Type.isArrayFilled(diskFileList))
			{
				return this.#sendFilesFromDisk(dialogId, diskFileList, text, params);
			}

			return new Error(`${this.constructor.name}.sendFiles: no files to upload`);
		}

		/**
		 * @param {DialogId} dialogId
		 * @param {string} temporaryMessageId
		 * @param {Array<object>} fileList
		 * @param {boolean} [asFile] - "send without compression" of the gallery path, kept on the message
		 * @returns {Promise<*>}
		 */
		async resendMessageWithFiles({ dialogId, temporaryMessageId, fileList, asFile = false })
		{
			logger.log(`${this.constructor.name}.resendMessage`, { dialogId, temporaryMessageId, fileList });

			const failedBatch = this.filesUploadService.takeFailedBatch(temporaryMessageId);
			if (Type.isArrayFilled(failedBatch?.filesByMessageId?.[temporaryMessageId]))
			{
				await this.#resendFromFailedBatch(dialogId, temporaryMessageId, failedBatch);

				return;
			}
			this.filesUploadService.restoreFailedBatch(temporaryMessageId, failedBatch);

			const cancelTasksPromiseList = fileList.map((file) => this.filesUploadService.cancelTask(file.id));

			await Promise.all(cancelTasksPromiseList);

			const firstFile = fileList[0];
			if (Type.isNumber(Number(firstFile.id)))
			{
				await this.#resendFileFromDisk(dialogId, temporaryMessageId, fileList);
			}
			else
			{
				await this.#resendFileFromDevice(dialogId, temporaryMessageId, fileList, asFile);
			}
		}

		/**
		 * Sends every file of the message again from the selection items kept by the failed batch: the models
		 * of the message point at files the rollback has removed. The cleanup of that batch is not awaited.
		 *
		 * @param {DialogId} dialogId
		 * @param {string} temporaryMessageId
		 * @param {FilesUploadBatch} failedBatch
		 * @return {Promise}
		 */
		async #resendFromFailedBatch(dialogId, temporaryMessageId, failedBatch)
		{
			const deviceFileList = [];
			const diskFileList = [];
			failedBatch.filesByMessageId[temporaryMessageId].forEach((file) => {
				if (file.dataAttributes)
				{
					diskFileList.push(file);

					return;
				}

				deviceFileList.push(file);
			});
			const text = failedBatch.messageIds[0] === temporaryMessageId ? failedBatch.text : '';
			/** @type {SendFilesParams} */
			const params = { replyId: failedBatch.replyId, resendMessageId: temporaryMessageId };

			let result = null;
			try
			{
				if (Type.isArrayFilled(deviceFileList))
				{
					if (failedBatch.prepareFile)
					{
						params.prepareFile = failedBatch.prepareFile;
					}

					result = await this.#sendFilesFromDevice(dialogId, deviceFileList, text, params);
				}
				else
				{
					result = await this.#sendFilesFromDisk(dialogId, diskFileList, text, params);
				}
			}
			catch (error)
			{
				// A batch opened by the resend keeps its own snapshot when it fails, and the message shows the error.
				if (this.#keepNewerFailedBatch(temporaryMessageId, failedBatch))
				{
					logger.error(`${this.constructor.name}.resendFromFailedBatch`, error);

					return null;
				}

				throw error;
			}

			if (result instanceof Error)
			{
				this.#keepNewerFailedBatch(temporaryMessageId, failedBatch);
			}

			return result;
		}

		/**
		 * @param {string} temporaryMessageId
		 * @param {FilesUploadBatch} failedBatch
		 * @return {boolean} whether a batch opened by the resend has kept its own snapshot
		 */
		#keepNewerFailedBatch(temporaryMessageId, failedBatch)
		{
			const newerBatch = this.filesUploadService.takeFailedBatch(temporaryMessageId);
			this.filesUploadService.restoreFailedBatch(temporaryMessageId, newerBatch ?? failedBatch);

			return Boolean(newerBatch);
		}

		async retryUploadBatch(temporaryMessageId)
		{
			const batch = this.filesUploadService.takeFailedBatch(temporaryMessageId);
			if (!batch)
			{
				return false;
			}

			// The banner leaves the feed before the new send, not after it: removed afterwards, it
			// disappears from under the scroll animation the new message has already started, and the
			// history jumps. Gone first, the retry moves the feed exactly as an ordinary send does.
			const bannerMessage = this.store.getters['messagesModel/getByTemplateId'](temporaryMessageId);
			await this.#removeUploadLimitBanner(temporaryMessageId);

			let result = null;
			try
			{
				result = await this.sendFiles(
					batch.dialogId,
					batch.deviceFilesSnapshot,
					batch.text,
					{ replyId: batch.replyId },
				);
			}
			catch (error)
			{
				await this.#restoreUploadLimitBanner(temporaryMessageId, batch, bannerMessage);

				throw error;
			}

			if (result instanceof Error)
			{
				await this.#restoreUploadLimitBanner(temporaryMessageId, batch, bannerMessage);

				return false;
			}

			return true;
		}

		/**
		 * @param {string} temporaryMessageId
		 * @return {Promise}
		 */
		async #removeUploadLimitBanner(temporaryMessageId)
		{
			try
			{
				await this.store.dispatch('messagesModel/delete', { id: temporaryMessageId });
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}.retryUploadBatch.deleteBannerMessage`, error);
			}
		}

		/**
		 * Puts the refusal back when the retry never got as far as its own message: the send is the only
		 * thing that can replace the banner, and without one the failed files would leave no trace.
		 *
		 * @param {string} temporaryMessageId
		 * @param {object} batch
		 * @param {object|null} bannerMessage
		 * @return {Promise}
		 */
		async #restoreUploadLimitBanner(temporaryMessageId, batch, bannerMessage)
		{
			this.filesUploadService.restoreFailedBatch(temporaryMessageId, batch);
			if (!bannerMessage)
			{
				return;
			}

			try
			{
				await this.store.dispatch('messagesModel/add', bannerMessage);
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}.retryUploadBatch.restoreBannerMessage`, error);
			}
		}

		/**
		 * @param {string} temporaryMessageId
		 * @param {Array<string>} temporaryFileIds
		 * @param {string} mediaId
		 * @return {Promise}
		 */
		async cancelFileUpload(temporaryMessageId, temporaryFileIds, mediaId)
		{
			logger.log(`${this.constructor.name}.cancelFileUpload:`, temporaryMessageId, temporaryFileIds, mediaId);
			const fileId = mediaId || temporaryFileIds[0];
			await this.#cancelTask(fileId);
			await this.#sendAnalyticsFileUploadCancel(temporaryMessageId, fileId);
			const isUpdateMessage = Boolean(mediaId);
			await this.#processMessage(temporaryMessageId, fileId, isUpdateMessage);
		}

		/**
		 * @desc Send files from device by FileUploadService
		 * @param {DialogId} dialogId
		 * @param {Array<DeviceFile>} deviceFileList
		 * @param {string?} text
		 * @param {Object?} params
		 * @param {(string) => Promise<string>} params.prepareFile
		 * @param {string?} params.resendMessageId the message sent again: one message, no new one in the feed
		 * @return {Promise}
		 */
		async #sendFilesFromDevice(dialogId, deviceFileList, text, params)
		{
			logger.log(`${this.constructor.name}.sendFilesFromDevice:`, dialogId, deviceFileList, text, params);
			const resendMessageId = params?.resendMessageId ?? null;
			const chunkFilesArray = resendMessageId ? [deviceFileList] : this.#getChunkArray(deviceFileList);
			const temporaryMessageIds = resendMessageId ? [resendMessageId] : chunkFilesArray.map(() => Uuid.getV4());
			const filesByMessageId = {};
			temporaryMessageIds.forEach((temporaryMessageId, index) => {
				filesByMessageId[temporaryMessageId] = chunkFilesArray[index];
			});
			const batch = await this.filesUploadService.openBatch({
				dialogId,
				chatId: this.#getDialog(dialogId).chatId,
				messageIds: temporaryMessageIds,
				deviceFilesSnapshot: deviceFileList,
				filesByMessageId,
				prepareFile: params?.prepareFile ?? null,
				text,
				replyId: params?.replyId ?? null,
			});

			try
			{
				if (chunkFilesArray.length > 1)
				{
					return await this.#chunkUploadFiles(
						dialogId,
						chunkFilesArray,
						temporaryMessageIds,
						text,
						params,
						batch,
					);
				}

				return await this.#uploadFiles(
					dialogId,
					deviceFileList,
					text,
					params,
					temporaryMessageIds[0],
					batch,
				);
			}
			catch (error)
			{
				if (await this.filesUploadService.cleanupCancelledBatchFiles(batch))
				{
					return null;
				}

				await this.filesUploadService.failBatch(batch);

				throw error;
			}
		}

		/**
		 * @param {DialogId} dialogId
		 * @param {Array<Array<DeviceFile>>} chunkFilesArray
		 * @param {Array<string>} temporaryMessageIds
		 * @param {string?} text
		 * @param {Object?} params
		 * @param {(string) => Promise<string>} params.prepareFile
		 */
		async #chunkUploadFiles(dialogId, chunkFilesArray, temporaryMessageIds, text, params, batch)
		{
			const [firstChunk, ...otherChunks] = chunkFilesArray;
			await this.#uploadFiles(dialogId, firstChunk, text, params, temporaryMessageIds[0], batch);
			if (await this.#stopCancelledBatch(batch))
			{
				return;
			}

			for (const [index, chunk] of otherChunks.entries())
			{
				// eslint-disable-next-line no-await-in-loop
				if (await this.#stopCancelledBatch(batch))
				{
					return;
				}

				// this rule is disabled according to the clause in the official documentation eslint:
				// 'loops may be used to prevent your code from sending an excessive amount of requests in parallel.'
				// eslint-disable-next-line no-await-in-loop
				await this.#uploadFiles(
					dialogId,
					chunk,
					'',
					params,
					temporaryMessageIds[index + 1],
					batch,
				);
				// eslint-disable-next-line no-await-in-loop
				if (await this.#stopCancelledBatch(batch))
				{
					return;
				}
			}
		}

		/**
		 * @param {DialogId} dialogId
		 * @param {Array<DeviceFile>} deviceFileList
		 * @param {string?} text
		 * @param {Object?} params
		 * @param {(string) => Promise<string>} params.prepareFile
		 * @param {string} temporaryMessageId
		 */
		async #uploadFiles(dialogId, deviceFileList, text, params, temporaryMessageId, batch)
		{
			if (!this.filesUploadService.canContinueBatch(batch))
			{
				return;
			}

			const point = new PerfPoint('IM Reply With Media', 'uploadFiles').start();
			let diskFolderId = 0;
			let prepareFiles = [];
			try
			{
				try
				{
					point.startPoint('Disk Folder Id');
					diskFolderId = await this.filesUploadService.getDiskFolderId(dialogId);
					point.endPoint('Disk Folder Id', { source: diskFolderId > 0 ? 'model' : 'server' });
				}
				catch (error)
				{
					point.endPoint('Disk Folder Id', { source: 'error' });
					if (await this.filesUploadService.cleanupCancelledBatchFiles(batch))
					{
						return;
					}
					logger.error(`${this.constructor.name}.#uploadFiles.getDiskFolderId`, error);

					throw error;
				}

				if (await this.#stopCancelledBatch(batch))
				{
					return;
				}

				prepareFiles = deviceFileList.map((deviceFile) => this.#prepareFileFromDevice({
					dialogId,
					deviceFile,
					diskFolderId,
					temporaryMessageId,
				}));
				this.filesUploadService.registerBatchFiles(batch, prepareFiles);

				const temporaryFileIds = prepareFiles.map((file) => file.temporaryFileId);
				try
				{
					if (await this.#stopCancelledBatch(batch, prepareFiles))
					{
						return;
					}
					point.startPoint('Add Files To Store');
					try
					{
						await this.filesUploadService.addFilesToStore(prepareFiles);
					}
					finally
					{
						point.endPoint('Add Files To Store', { itemsCount: prepareFiles.length });
					}

					if (await this.#stopCancelledBatch(batch, prepareFiles))
					{
						return;
					}

					await this.#sendOrResendMessage(params?.resendMessageId === temporaryMessageId, {
						dialogId,
						temporaryMessageId,
						fileIds: temporaryFileIds,
						text,
						diskFolderId,
						replyId: params?.replyId,
					});
					if (await this.#stopCancelledBatch(batch, prepareFiles))
					{
						return;
					}
				}
				catch (error)
				{
					if (await this.filesUploadService.cleanupCancelledBatchFiles(batch, prepareFiles))
					{
						return;
					}
					await this.filesUploadService.failBatch(batch, { temporaryFileIds });

					throw error;
				}
			}
			finally
			{
				point.end();
			}

			if (diskFolderId)
			{
				await this.#prepareAndStartUploadTasks(temporaryMessageId, prepareFiles, params, batch);
				await this.#stopCancelledBatch(batch, prepareFiles);
			}
			else
			{
				await this.filesUploadService.failBatch(batch);
			}
		}

		/**
		 * @param {string} temporaryMessageId
		 * @param {Array<PreparedUploadFile>} prepareFiles
		 * @param {Object?} params
		 * @param {(string) => Promise<string>} params.prepareFile
		 * return {DeviceFile}
		 */
		async #prepareAndStartUploadTasks(temporaryMessageId, prepareFiles, params, batch)
		{
			if (await this.#stopCancelledBatch(batch, prepareFiles))
			{
				return;
			}

			let prepareFilesToUpload = null;
			try
			{
				prepareFilesToUpload = await this.#prepareFilesForUpload(prepareFiles, params);
			}
			catch (error)
			{
				if (await this.filesUploadService.cleanupCancelledBatchFiles(batch, prepareFiles))
				{
					return;
				}
				await this.filesUploadService.failBatch(batch);
				Notification.showToast(ToastType.errorConvertRoundVideo);

				logger.error(error);

				return;
			}
			this.filesUploadService.registerBatchFiles(batch, prepareFilesToUpload);
			if (await this.#stopCancelledBatch(batch, prepareFilesToUpload))
			{
				return;
			}

			let preparedUploadTasks = null;
			try
			{
				preparedUploadTasks = await this.filesUploadService.prepareTasks(prepareFilesToUpload);
			}
			catch (error)
			{
				if (await this.filesUploadService.cleanupCancelledBatchFiles(batch, prepareFilesToUpload))
				{
					return;
				}

				throw error;
			}

			if (await this.#stopCancelledBatch(batch, prepareFilesToUpload))
			{
				return;
			}

			try
			{
				await this.filesUploadService.startUploadFiles(preparedUploadTasks);
			}
			catch (error)
			{
				if (await this.filesUploadService.cleanupCancelledBatchFiles(batch, prepareFilesToUpload))
				{
					return;
				}

				throw error;
			}

			if (await this.#stopCancelledBatch(batch, prepareFilesToUpload))
			{
				return;
			}

			await this.#restorePreparedFiles(params, batch, prepareFilesToUpload);
		}

		async #restorePreparedFiles(params, batch, prepareFiles)
		{
			if (!params?.prepareFile || await this.#stopCancelledBatch(batch, prepareFiles))
			{
				return;
			}

			await this.filesUploadService.addFilesToStore(prepareFiles);
			await this.#stopCancelledBatch(batch, prepareFiles);
		}

		#prepareFilesForUpload(prepareFiles, params)
		{
			return Promise.all(
				prepareFiles.map(async (data) => {
					const preparedUploadFile = clone(data);
					if (params?.prepareFile)
					{
						preparedUploadFile.deviceFile = await params.prepareFile(preparedUploadFile.deviceFile);
					}

					return preparedUploadFile;
				}),
			);
		}

		async #stopCancelledBatch(batch, files = [])
		{
			if (this.filesUploadService.canContinueBatch(batch))
			{
				return false;
			}

			await this.filesUploadService.cleanupCancelledBatchFiles(batch, files);

			return true;
		}

		/**
		 * @param {string} fileId
		 * @return {boolean|Promise<boolean>}
		 */
		#cancelTask(fileId)
		{
			return this.filesUploadService.cancelTask(fileId);
		}

		/**
		 * @param {string} temporaryMessageId
		 * @param {string} fileId
		 * @return {Promise<boolean>}
		 */
		async #sendAnalyticsFileUploadCancel(temporaryMessageId, fileId)
		{
			return AnalyticsService.getInstance().sendFileUploadCancel({ temporaryMessageId, fileId });
		}

		/**
		 * @param {string} temporaryMessageId
		 * @param {string} fileId
		 * @param {boolean} isUpdateMessage
		 * @return {Promise}
		 */
		#processMessage(temporaryMessageId, fileId, isUpdateMessage)
		{
			if (isUpdateMessage)
			{
				return this.#updateMessage(temporaryMessageId, fileId);
			}

			return this.#deleteMessage(temporaryMessageId, fileId);
		}

		/**
		 * @param {string} temporaryMessageId
		 * @param {Array<string>} temporaryFileIds
		 * @return {Promise}
		 */
		#deleteMessage(temporaryMessageId, temporaryFileIds)
		{
			const dialog = this.#getDialogByTemporaryMessageId(temporaryMessageId);

			return this.store.dispatch('messagesModel/delete', { id: temporaryMessageId })
				.then(() => {
					const recentItem = this.store.getters['recentModel/getById'](dialog?.dialogId);
					if (!recentItem)
					{
						return;
					}

					this.store.dispatch('recentModel/set', [{
						...recentItem,
						uploadingState: null,
					}]);
				})
				.then(() => {
					this.store.dispatch('filesModel/delete', { id: temporaryFileIds[0] });
				})
				.catch((error) => logger.error(error))
			;
		}

		/**
		 * @param {string} temporaryMessageId
		 * @param {Array<string>} mediaId
		 * @return {Promise}
		 */
		#updateMessage(temporaryMessageId, mediaId)
		{
			const messageModel = this.store.getters['messagesModel/getById'](temporaryMessageId);
			const newFiles = messageModel?.files?.filter((fileId) => fileId !== mediaId);

			return this.store.dispatch('messagesModel/update', {
				id: temporaryMessageId,
				fields: {
					files: newFiles,
				},
			})
				.then(() => {
					this.store.dispatch('filesModel/delete', { id: mediaId });
				})
				.catch((error) => logger.error(error));
		}

		/**
		 * @desc Send files from disk
		 * @param {DialogId} dialogId
		 * @param {Array<Object>} diskFileList
		 * @param {string?} text
		 * @param {Object?} params
		 * @param {number} params.replyId
		 * @param {string?} params.resendMessageId the message sent again: one message, no new one in the feed
		 * @param {string?} params.temporaryMessageId - lets the caller recognize the message of this send
		 * @return {Promise}
		 */
		async #sendFilesFromDisk(dialogId, diskFileList, text, params = {})
		{
			logger.log(`${this.constructor.name}.sendFilesFromDisk:`, dialogId, diskFileList, text, params);
			const temporaryMessageId = params.resendMessageId ?? params.temporaryMessageId ?? Uuid.getV4();
			const batch = await this.filesUploadService.openBatch({
				dialogId,
				chatId: this.#getDialog(dialogId).chatId,
				messageIds: [temporaryMessageId],
				deviceFilesSnapshot: diskFileList,
				text,
				replyId: params.replyId ?? null,
			});
			try
			{
				const filesData = Object.values(diskFileList).map((diskFile) => {
					return this.#prepareFileFromDisk({ file: diskFile, dialogId, temporaryMessageId });
				});
				const addFileToModelPromiseCollection = filesData.map(
					(fileData) => this.filesUploadService.addFileToModelFromDisk(fileData),
				);
				await Promise.all(addFileToModelPromiseCollection);

				await this.#sendOrResendMessage(Boolean(params.resendMessageId), {
					temporaryMessageId,
					dialogId,
					fileIds: filesData.map((fileData) => fileData.temporaryFileId),
					text,
					replyId: params.replyId,
				});
				const filesIdsCollection = filesData.map((fileData) => {
					return { realFileIdInt: fileData.realFileIdInt, temporaryFileId: fileData.temporaryFileId };
				});

				const isCommitted = await this.filesUploadService.commitFromDisk(
					filesData[0]?.chatId,
					temporaryMessageId,
					filesIdsCollection,
				);
				if (isCommitted)
				{
					batch.state = 'done';
					await this.filesUploadService.closeBatch({ batchId: batch.id });
				}

				return isCommitted;
			}
			catch (error)
			{
				await this.filesUploadService.failBatch(batch);

				throw error;
			}
		}

		/**
		 * @param {DialogId} dialogId
		 * @param {string} temporaryMessageId
		 * @param {Array<DeviceFile>} deviceFileList
		 * @param {boolean} [asFile]
		 * @return {Promise}
		 */
		async #resendFileFromDevice(dialogId, temporaryMessageId, deviceFileList, asFile = false)
		{
			this.#updateRecentStatusByResend({ dialogId, temporaryMessageId });
			const diskFolderId = await this.filesUploadService.getDiskFolderId(dialogId);

			const prepareFiles = deviceFileList.map((deviceFile) => this.#prepareFileFromDevice({
				dialogId,
				deviceFile,
				diskFolderId,
				temporaryMessageId,
				asFile,
			}));

			const temporaryFileIds = prepareFiles.map((file) => file.deviceFile.id);

			const preparedUploadTasks = await this.filesUploadService.prepareTasks(prepareFiles);
			this.filesUploadService.addFilesToStore(prepareFiles);
			await this.#resendMessage({
				dialogId,
				temporaryMessageId,
				fileIds: temporaryFileIds,
			});

			await this.filesUploadService.startUploadFiles(preparedUploadTasks);
		}

		/**
		 * @param {DialogId} dialogId
		 * @param {string} temporaryMessageId
		 * @param {Array<{ id: string }>} fileList
		 * @return {Promise}
		 */
		async #resendFileFromDisk(dialogId, temporaryMessageId, fileList)
		{
			const filesIdsCollection = fileList.map((file) => {
				return { realFileIdInt: file.id, temporaryFileId: temporaryMessageId };
			});

			const { chatId } = this.#getDialog(dialogId);
			const temporaryFileIds = fileList.map((file) => file.id);

			await this.#resendMessage({
				dialogId,
				temporaryMessageId,
				fileIds: temporaryFileIds,
			});

			this.filesUploadService.commitFromDisk(
				chatId,
				temporaryMessageId,
				filesIdsCollection,
			);
		}

		/**
		 * @param {SendMessageParams} params
		 * @return {Promise}
		 */
		#sendMessage(params)
		{
			const { text = '', fileIds = [], temporaryMessageId, dialogId, diskFolderId, replyId } = params;
			if (!Type.isStringFilled(text) && !Type.isArrayFilled(fileIds))
			{
				return Promise.resolve();
			}

			logger.warn(`${this.constructor.name}: sendMessage`, params);

			const message = this.#prepareMessage({ text, fileIds, temporaryMessageId, dialogId, diskFolderId, replyId });

			return this.#handlePagination(dialogId).then(() => {
				return this.#addMessageToModels(message);
			}).then(() => {
				this.#sendScrollEvent({ dialogId });
			});
		}

		/**
		 * @param {boolean} isResend the message is already in the feed: it gets the new files instead of a new message
		 * @param {SendMessageParams} params
		 * @return {Promise}
		 */
		async #sendOrResendMessage(isResend, params)
		{
			if (!isResend)
			{
				await this.#sendMessage(params);

				return;
			}

			await this.#updateRecentStatusByResend(params);
			await this.#resendMessage(params);
		}

		/**
		 * @param {SendMessageParams} params
		 * @return {Promise}
		 */
		#resendMessage(params)
		{
			const { text = '', fileIds = [], temporaryMessageId, dialogId, diskFolderId } = params;
			if (!Type.isStringFilled(text) && !Type.isArrayFilled(fileIds))
			{
				return Promise.resolve();
			}

			logger.warn(`${this.constructor.name}.resendMessage`, params);

			const messageData = this.store.getters['messagesModel/getByTemplateId'](temporaryMessageId);

			const message = this.#prepareMessage({
				text,
				fileIds,
				temporaryMessageId,
				dialogId,
				diskFolderId,
				previousId: messageData?.previousId,
				replyId: messageData?.params?.replyId,
			});

			return this.store.dispatch('messagesModel/update', {
				id: temporaryMessageId,
				fields: { ...message },
			});
		}

		#prepareFileFromDevice({
			dialogId,
			deviceFile,
			diskFolderId,
			temporaryMessageId = Uuid.getV4(),
			asFile = false,
		})
		{
			return {
				dialogId,
				deviceFile,
				diskFolderId,
				temporaryMessageId,
				temporaryFileId: Uuid.getV4(),
				asFile,
			};
		}

		#prepareFileFromDisk({
			file,
			dialogId,
			temporaryMessageId = Uuid.getV4(),
		})
		{
			const realFileIdInt = file.dataAttributes.ID;
			const temporaryFileId = `${temporaryMessageId}|${realFileIdInt}`;

			return {
				temporaryMessageId,
				temporaryFileId,
				realFileIdInt,
				dialogId,
				file,
				chatId: this.#getDialog(dialogId).chatId,
			};
		}

		/**
		 * @param {PreparedMessage} params
		 * @return {MessagesModelState}
		 */
		#prepareMessage(params)
		{
			let {
				text,
			} = params;

			const {
				fileIds,
				temporaryMessageId,
				dialogId,
				diskFolderId,
				replyId,
			} = params;

			if (Type.isStringFilled(text))
			{
				text = text.trim();
			}

			const previousId = params.previousId
				?? this.store.getters['messagesModel/getLastId'](this.#getDialog(dialogId).chatId)
			;

			const messageParams = {};
			if (fileIds)
			{
				messageParams.FILE_ID = fileIds;
			}

			if (Number.isFinite(replyId) && replyId > 0)
			{
				messageParams.replyId = replyId;
			}

			const temporaryId = temporaryMessageId || Uuid.getV4();
			const chatId = this.#getDialog(dialogId).chatId;
			const fields = {
				templateId: temporaryId,
				chatId,
				dialogId,
				authorId: serviceLocator.get('core').getUserId(),
				text,
				date: new Date(),
				params: messageParams,
				withFile: fileIds.length > 0,
				unread: false,
				sending: true,
				error: false,
				previousId,
			};

			if (diskFolderId === 0)
			{
				Object.assign(fields, { error: true, errorReason: ErrorCode.NO_INTERNET_CONNECTION, loadText: '' });
			}

			return fields;
		}

		async #handlePagination(dialogId)
		{
			if (!this.#getDialog(dialogId).hasNextPage)
			{
				return;
			}

			logger.warn(`${this.constructor.name}.handlePagination: there are unread pages, move to chat end`);

			// TODO: refactor this
			// Unfortunately, there is currently no more correct way to go to the context
			// because context manager works directly with the dialog widget
			/**
			 * @type {ContextManager|null}
			 */
			const contextManager = serviceLocator.get(dialogId)?.locator?.get('context-manager');
			if (contextManager)
			{
				await contextManager.goToBottomMessageContext();
			}
		}

		#addMessageToModels(message)
		{
			return this.store.dispatch('messagesModel/add', message);
		}

		#sendScrollEvent(options = {})
		{
			const { dialogId } = options;

			/** @type {ScrollToBottomEvent} */
			const scrollToBottomEventData = {
				dialogId,
				withAnimation: true,
				force: true,
				position: AfterScrollMessagePosition.bottom,
			};

			BX.postComponentEvent(EventType.dialog.external.scrollToBottom, [scrollToBottomEventData]);
		}

		/**
		 * @param dialogId
		 * @returns {DialoguesModelState|{}}
		 */
		#getDialog(dialogId)
		{
			return this.store.getters['dialoguesModel/getById'](dialogId) || {};
		}

		/**
		 * @param {string} temporaryMessageId
		 * @return {DialoguesModelState | null}
		 */
		#getDialogByTemporaryMessageId(temporaryMessageId)
		{
			const modelMessage = this.store.getters['messagesModel/getByTemplateId'](temporaryMessageId);

			return this.store.getters['dialoguesModel/getByChatId'](modelMessage?.chatId);
		}

		/**
		 * @param {Array<*>} array
		 * @param {number} [chunkSize=UPLOAD_FILES_CHUNK_SIZE]
		 * @return {Array<Array<*>>}
		 */
		#getChunkArray(array, chunkSize = UPLOAD_FILES_CHUNK_SIZE)
		{
			return array.reduce((result, item, index) => {
				const chunkIndex = Math.floor(index / chunkSize);
				if (!result[chunkIndex])
				{
					// eslint-disable-next-line no-param-reassign
					result[chunkIndex] = [];
				}
				result[chunkIndex].push(item);

				return result;
			}, []);
		}

		async #updateRecentStatusByResend({ dialogId, temporaryMessageId })
		{
			const recentItem = this.store.getters['recentModel/getById'](dialogId);
			if (!recentItem)
			{
				return;
			}

			const isUploadingMessage = recentItem.uploadingState?.message?.id === temporaryMessageId;
			const isOwnMessage = recentItem.ownMessage?.id === temporaryMessageId;
			if (!isUploadingMessage && !isOwnMessage)
			{
				return;
			}

			if (isUploadingMessage)
			{
				recentItem.uploadingState.message.subTitleIcon = SubTitleIconType.wait;
			}

			if (isOwnMessage)
			{
				recentItem.ownMessage.subTitleIcon = SubTitleIconType.wait;
			}

			await this.store.dispatch('recentModel/set', [recentItem]);
		}
	}

	module.exports = {
		SendingService,
	};
});
