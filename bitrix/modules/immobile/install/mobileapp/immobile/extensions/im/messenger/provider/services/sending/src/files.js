/**
 * @module im/messenger/provider/services/sending/files
 */
jn.define('im/messenger/provider/services/sending/files', (require, exports, module) => {
	const { Type } = require('type');
	const { isEmpty } = require('utils/object');
	const { Uuid } = require('utils/uuid');
	const { getExtension } = require('utils/file');
	const { Filesystem, Reader } = require('native/filesystem');
	const { Loc } = require('im/messenger/loc');

	const { PerfPoint } = require('debug/prism');
	const {
		FileStatus,
		FileType,
		FileImageType,
		RestMethod,
		ErrorCode,
		isNoSpaceErrorCode,
		isManualSendError,
		MessageComponent,
		SubTitleIconType,
	} = require('im/messenger/const');
	const { formatFileSize } = require('im/messenger/lib/helper');
	const { LoggerManager } = require('im/messenger/lib/logger');
	const logger = LoggerManager.getInstance().getLogger('service--sending');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { getFileTypeByExtension } = require('im/messenger/lib/helper');
	const { MessengerParams } = require('im/messenger/lib/params');
	const {
		UploadManager,
		UploaderManagerEvent,
	} = require('im/messenger/provider/services/sending/upload-manager');
	const terminalUploadTombstoneTtl = 3 * 60 * 60 * 1000;
	const terminalUploadCleanupRetryBaseDelay = 30 * 1000;
	const terminalUploadCleanupRetryMaxDelay = 15 * 60 * 1000;
	const terminalUploadCleanupRetrySafetyMargin = 5 * 60 * 1000;

	const ProgressStage = {
		processing: 'processing',
		upload: 'upload',
	};
	const PROCESSING_PROGRESS_PHRASE = 'IMMOBILE_MESSENGER_PROVIDER_SERVICES_SENDING_VIDEO_PROCESSING_PROGRESS';
	const PROGRESS_UPDATE_INTERVAL = 100;

	class ProgressUpdateLimiter
	{
		constructor(callback, timeout, context)
		{
			this.callback = callback;
			this.timeout = timeout;
			this.context = context;
			this.entries = new Map();
		}

		push(key, ...args)
		{
			const entry = this.entries.get(key);
			if (entry)
			{
				entry.pendingArgs = args;

				return;
			}

			const newEntry = { pendingArgs: null, timer: null };
			this.entries.set(key, newEntry);
			this.#invoke(key, newEntry, args);
		}

		clear(key)
		{
			const entry = this.entries.get(key);
			if (!entry)
			{
				return;
			}

			clearTimeout(entry.timer);
			this.entries.delete(key);
		}

		clearAll()
		{
			for (const key of this.entries.keys())
			{
				this.clear(key);
			}
		}

		#invoke(key, entry, args)
		{
			entry.pendingArgs = null;
			this.callback.apply(this.context, args);

			if (this.entries.get(key) !== entry)
			{
				return;
			}

			entry.timer = setTimeout(() => this.#flush(key, entry), this.timeout);
		}

		#flush(key, entry)
		{
			if (this.entries.get(key) !== entry)
			{
				return;
			}

			if (entry.pendingArgs === null)
			{
				this.entries.delete(key);

				return;
			}

			this.#invoke(key, entry, entry.pendingArgs);
		}
	}

	/**
	 * @desc The outcome of the commit of one message: the point where the files of the message are
	 * accepted by the server, or refused by it. The upload events above tell about a single file and
	 * say nothing about the message, so a caller that counts published messages listens here.
	 */
	const FilesUploadServiceEvent = Object.freeze({
		commitDone: 'commitDone',
		commitError: 'commitError',
	});

	/**
	 * @class FilesUploadService
	 */
	class FilesUploadService
	{
		#isRequestingDiskFolderId = false;
		/** @typedef {DiskFolderIdRequestPromiseCollection} */
		#diskFolderIdRequestPromiseCollection = {};
		#batch = null;
		#liveBatches = new Map();
		#failedBatchesByMessageId = new Map();
		#terminalUploadTombstones = new Map();
		#terminalUploadTombstoneTimers = new Map();

		constructor()
		{
			this.isActive = true;
			this.eventEmitter = new JNEventEmitter();
			/** @type {MessengerCoreStore} */
			this.store = serviceLocator.get('core').getStore();
			/** @type {UploadRegistry} */
			this.uploadRegistry = {};
			/** @type {Array<PreparedTasks>} */
			this.tasks = [];
			/**  @type {AsyncGenerator} */
			this.uploadGenerator = this.getUploadGenerator();
			this.progressUpdateLimiter = new ProgressUpdateLimiter(
				this.applyProgress,
				PROGRESS_UPDATE_INTERVAL,
				this,
			);

			this.bindMethods();
			this.uploadManager = new UploadManager(MessengerParams.getComponentCode());
			this.subscribeEvents();
		}

		bindMethods()
		{
			this.fileUploadStartHandler = this.fileUploadStartHandler.bind(this);
			this.fileProcessingProgressHandler = this.fileProcessingProgressHandler.bind(this);
			this.fileUploadProgressHandler = this.fileUploadProgressHandler.bind(this);
			this.fileUploadDoneHandler = this.fileUploadDoneHandler.bind(this);
			this.fileUploadErrorHandler = this.fileUploadErrorHandler.bind(this);
		}

		/**
		 * @param {string} eventName
		 * @param {function} eventHandler
		 * @return {FilesUploadService}
		 */
		on(eventName, eventHandler)
		{
			this.eventEmitter.on(eventName, eventHandler);

			return this;
		}

		/**
		 * @param {string} eventName
		 * @param {function} eventHandler
		 * @return {FilesUploadService}
		 */
		off(eventName, eventHandler)
		{
			this.eventEmitter.off(eventName, eventHandler);

			return this;
		}

		subscribeEvents()
		{
			this.uploadManager.on(UploaderManagerEvent.start, this.fileUploadStartHandler);
			this.uploadManager.on(UploaderManagerEvent.processingProgress, this.fileProcessingProgressHandler);
			this.uploadManager.on(UploaderManagerEvent.progress, this.fileUploadProgressHandler);
			this.uploadManager.on(UploaderManagerEvent.done, this.fileUploadDoneHandler);
			this.uploadManager.on(UploaderManagerEvent.error, this.fileUploadErrorHandler);
		}

		unsubscribeEvents()
		{
			this.isActive = false;
			this.progressUpdateLimiter.clearAll();
			this.uploadManager.off(UploaderManagerEvent.start, this.fileUploadStartHandler);
			this.uploadManager.off(UploaderManagerEvent.processingProgress, this.fileProcessingProgressHandler);
			this.uploadManager.off(UploaderManagerEvent.progress, this.fileUploadProgressHandler);
			this.uploadManager.off(UploaderManagerEvent.done, this.fileUploadDoneHandler);
			this.uploadManager.off(UploaderManagerEvent.error, this.fileUploadErrorHandler);
			this.uploadManager.client.destroy();
			this.#terminalUploadTombstoneTimers.forEach((timeoutId) => clearTimeout(timeoutId));
			this.#terminalUploadTombstoneTimers.clear();
			this.#terminalUploadTombstones.clear();
		}

		/**
		 * @param {OpenBatchParams} options
		 * @return {Promise<FilesUploadBatch>}
		 */
		async openBatch(options)
		{
			await this.closeBatch();

			const filesByMessageId = options.filesByMessageId ?? {
				[options.messageIds[0]]: options.deviceFilesSnapshot,
			};
			/** @type {FilesUploadBatch} */
			const batch = {
				id: Uuid.getV4(),
				dialogId: options.dialogId,
				chatId: options.chatId,
				messageIds: [...options.messageIds],
				settledMessageIds: new Set(),
				deviceFilesSnapshot: [...options.deviceFilesSnapshot],
				// A resend reads these items, not the models: the rollback and the upload change the models.
				filesByMessageId: Object.fromEntries(
					Object.entries(filesByMessageId).map(([messageId, files]) => [
						messageId,
						files.map((file) => ({ ...file })),
					]),
				),
				prepareFile: options.prepareFile ?? null,
				sourceFileIds: new Set(options.deviceFilesSnapshot.map((file) => String(file.id))),
				temporaryFileIds: new Set(),
				uploadFilesByTemporaryId: new Map(),
				startedUploadFileIds: new Set(),
				rollbackFileIds: new Set(),
				pendingTerminalFileIds: new Set(),
				settledTerminalFileIds: new Set(),
				text: options.text,
				replyId: options.replyId,
				state: 'uploading',
				errorCode: null,
				infoHelperCode: null,
			};
			this.#batch = batch;
			this.#liveBatches.set(batch.id, batch);

			return batch;
		}

		getBatch()
		{
			return this.#batch;
		}

		canContinueBatch(batch)
		{
			return this.#liveBatches.get(batch?.id) === batch && batch.state === 'uploading';
		}

		registerBatchFiles(batch, files)
		{
			if (!batch || !Array.isArray(files))
			{
				return;
			}

			files.forEach((file) => {
				if (file?.deviceFile?.id !== undefined)
				{
					batch.sourceFileIds.add(String(file.deviceFile.id));
				}

				if (file?.temporaryFileId !== undefined)
				{
					const temporaryFileId = String(file.temporaryFileId);
					batch.temporaryFileIds.add(temporaryFileId);
					batch.uploadFilesByTemporaryId.set(temporaryFileId, {
						temporaryFileId,
						temporaryMessageId: file.temporaryMessageId,
						diskFolderId: file.diskFolderId,
					});
				}
			});
		}

		async cleanupCancelledBatchFiles(batch, files = [])
		{
			if (!batch?.isCancelled)
			{
				return false;
			}

			this.registerBatchFiles(batch, files);
			if (batch.failurePromise)
			{
				await batch.failurePromise;
			}
			await this.#drainCancelledBatch(batch);

			return true;
		}

		takeFailedBatch(temporaryMessageId)
		{
			const batch = this.#failedBatchesByMessageId.get(temporaryMessageId) ?? null;
			if (batch)
			{
				this.#failedBatchesByMessageId.delete(temporaryMessageId);
			}

			return batch;
		}

		restoreFailedBatch(temporaryMessageId, batch)
		{
			if (temporaryMessageId && batch)
			{
				this.#failedBatchesByMessageId.set(temporaryMessageId, batch);
			}
		}

		/**
		 * @param {{ batchId?: string, publishSettledMessages?: boolean, markFailed?: boolean }} options
		 */
		async closeBatch({
			batchId = this.#batch?.id,
			publishSettledMessages = false,
			markFailed = false,
		} = {})
		{
			const batch = this.#liveBatches.get(batchId);
			if (
				!batch
				|| (batch.isDetached && ['uploading', 'committing'].includes(batch.state) && !markFailed)
			)
			{
				return null;
			}

			if (markFailed)
			{
				return this.failBatch(batch);
			}

			if (this.#batch?.id === batch.id)
			{
				this.#batch = null;
			}

			if (['uploading', 'committing'].includes(batch.state))
			{
				batch.isDetached = true;
				if (publishSettledMessages)
				{
					await this.#commitBatch(batch);
				}

				return batch;
			}

			this.#liveBatches.delete(batch.id);
			if (batch.state !== 'failed')
			{
				batch.state = 'done';
			}

			return batch;
		}

		async failBatch(batch, error = {})
		{
			const currentBatch = this.#liveBatches.get(batch?.id);
			if (!currentBatch || currentBatch.state === 'done')
			{
				return null;
			}

			if (currentBatch.failurePromise)
			{
				await currentBatch.failurePromise;

				return currentBatch;
			}

			currentBatch.state = 'failed';
			currentBatch.errorCode = error.code ?? currentBatch.errorCode;
			currentBatch.infoHelperCode = error.infoHelperCode ?? currentBatch.infoHelperCode;
			this.#rememberTerminalBatch(currentBatch);
			this.#scheduleTerminalBatchSettlement(currentBatch);
			const temporaryFileIds = new Set(
				Array.isArray(error.temporaryFileIds) ? error.temporaryFileIds : [],
			);
			this.#getBatchRegistryData(currentBatch).forEach((registerData) => {
				temporaryFileIds.add(registerData.temporaryFileId);
			});
			currentBatch.failurePromise = this.#finalizeFailedBatch(currentBatch, [...temporaryFileIds]);
			await currentBatch.failurePromise;

			return currentBatch;
		}

		/**
		 * @param {FileId} fileId
		 */
		fileUploadStartHandler(fileId)
		{
			if (!this.#canHandleProgress(fileId))
			{
				return;
			}

			this.progressUpdateLimiter.clear(fileId);
			this.#updateUploadRegistryData(fileId, { uploadStarted: true });
		}

		/**
		 * @param {FileId} fileId
		 * @param {object} data
		 */
		fileProcessingProgressHandler(fileId, data)
		{
			if (
				!this.#canHandleProgress(fileId)
				|| this.uploadRegistry[fileId].uploadStarted === true
				|| !this.#isValidProcessingProgress(data)
			)
			{
				return;
			}

			this.progressUpdateLimiter.push(fileId, ProgressStage.processing, fileId, { percent: data.percent });
		}

		/**
		 * @param {FileId} fileId
		 * @param {object} data
		 */
		fileUploadProgressHandler(fileId, data)
		{
			if (!this.#canHandleProgress(fileId))
			{
				return;
			}

			this.#updateUploadRegistryData(fileId, { status: FileStatus.progress });
			this.progressUpdateLimiter.push(fileId, ProgressStage.upload, fileId, data);
		}

		/**
		 * @param {string} stage
		 * @param {FileId} fileId
		 * @param {object} data
		 * @return {Promise<void>}
		 */
		async applyProgress(stage, fileId, data)
		{
			if (!this.#canHandleProgress(fileId))
			{
				return;
			}

			if (stage === ProgressStage.processing)
			{
				if (this.uploadRegistry[fileId].uploadStarted === true || !this.#isValidProcessingProgress(data))
				{
					return;
				}

				await this.#notifyVideoProcessingProgress(fileId, data.percent);

				return;
			}

			if (stage === ProgressStage.upload)
			{
				await this.onFileUploadProgress(fileId, data);
			}
		}

		/**
		 * @param {FileId} fileId
		 * @param {object} data
		 * @return {Promise}
		 */
		async onFileUploadProgress(fileId, data)
		{
			logger.log(`${this.constructor.name}.onFileUploadProgress:`, fileId, data);
			if (!this.#canHandleProgress(fileId))
			{
				return;
			}
			const params = data.file.params;
			const textCurrent = formatFileSize(data.byteSent);
			const textTotal = formatFileSize(data.byteTotal);
			const textProgress = `${textCurrent} / ${textTotal}`;

			await this.#updateFileProgress(
				fileId,
				data.percent,
				data.byteSent,
				data.byteTotal,
				FileStatus.progress,
			);
			if (!this.#canHandleProgress(fileId))
			{
				return;
			}

			await this.#updateLoadTextProgressToModel(params.temporaryMessageId, textProgress, fileId);
			if (!this.#canHandleProgress(fileId))
			{
				return;
			}

			this.#updateUploadRegistryData(fileId, { status: FileStatus.progress });
		}

		/**
		 * @param {number} fileId
		 * @param {object} data
		 * @return {Promise}
		 */
		async fileUploadDoneHandler(fileId, data)
		{
			logger.log(`${this.constructor.name}.fileUploadDoneHandler:`, fileId);
			const params = data?.file?.params ?? {};
			const file = data?.result?.data?.file;
			const realFileIdInt = file?.customData?.fileId;
			const cleanupToken = Type.isString(file?.customData?.cleanupToken)
				? file.customData.cleanupToken
				: null
			;
			const temporaryMessageId = params?.temporaryMessageId;
			const uploadRegistryData = this.uploadRegistry[fileId];
			const batch = this.#getBatchByMessageId(temporaryMessageId);
			if (batch && batch.state !== 'uploading' && !this.#terminalUploadTombstones.has(String(fileId)))
			{
				this.#rememberTerminalBatch(batch);
			}

			if (this.#terminalUploadTombstones.has(String(fileId)))
			{
				await this.#rollbackLateUpload(fileId, realFileIdInt, cleanupToken);

				return;
			}

			if (!uploadRegistryData)
			{
				return;
			}

			this.progressUpdateLimiter.clear(fileId);
			const size = file.size;

			this.#updateUploadRegistryData(fileId, {
				status: FileStatus.wait,
				realFileIdInt,
				cleanupToken,
			});
			const registerDataArray = this.#getRegisterDataByMessageId(temporaryMessageId);

			await this.#updateFileProgress(fileId, 100, size, size, FileStatus.wait);
			await this.#updateWithIdFileModel(fileId, { id: realFileIdInt });

			if (registerDataArray.length > 1)
			{
				await this.#updateMessageModel(temporaryMessageId, { uploadFileId: '' });
			}
			else
			{
				await this.#updateDoneProgressToModel(temporaryMessageId);
			}

			if (batch && batch.state !== 'uploading')
			{
				return;
			}

			await this.#uploadPreview({
				fileId: realFileIdInt,
				fileName: uploadRegistryData.deviceFile.name,
				previewLocalUrl: uploadRegistryData.deviceFile.previewUrl,
			});

			const isAllFilesWait = registerDataArray.every((registerData) => registerData.status === FileStatus.wait);
			if (isAllFilesWait)
			{
				if (batch)
				{
					batch.settledMessageIds.add(temporaryMessageId);
					await this.#commitBatch(batch);
				}
				else
				{
					await this.#commitFromUploadRegister(temporaryMessageId);
				}
			}

			await this.#startNextTask();
		}

		/**
		 * @param {FileId} fileId
		 * @param {object} data
		 * @return {Promise}
		 */
		async fileUploadErrorHandler(fileId, data)
		{
			logger.log(`${this.constructor.name}.fileUploadErrorHandler:`, fileId);
			if (!this.#isCurrentUploadManagerEvent(fileId))
			{
				this.#settleTerminalUpload(fileId);

				return;
			}
			const uploadRegistryData = this.uploadRegistry[fileId];
			const uploadParams = data?.file?.params ?? uploadRegistryData;
			const batch = this.#getBatchByMessageId(uploadParams?.temporaryMessageId);
			if (batch && batch.state !== 'uploading')
			{
				return;
			}

			this.progressUpdateLimiter.clear(fileId);
			const error = data?.error?.errors?.[0];

			this.#updateUploadRegistryData(fileId, { status: FileStatus.error });
			if (batch)
			{
				batch.startedUploadFileIds.delete(String(fileId));
				this.#settleTerminalUpload(fileId);
				await this.failBatch(batch, {
					code: error?.code ?? null,
					infoHelperCode: error?.customData?.infoHelperCode ?? null,
				});

				return;
			}

			await this.#updateFileProgress(fileId, 0, 0, 0, FileStatus.error);
			await this.#updateMessageModel(
				uploadParams.temporaryMessageId,
				{ error: true, errorReason: ErrorCode.INTERNAL_SERVER_ERROR, loadText: '' },
			);
			await this.#updateRecentStatusByError(uploadParams);

			await this.#startNextTask();
		}

		/**
		 * @param {Array<PreparedUploadFile>} files
		 * @return {Promise<Array<PreparedTasks>>}
		 */
		async prepareTasks(files)
		{
			const tasksWithFile = await this.createTasks(files);

			return tasksWithFile.map((taskWithFile) => taskWithFile.task);
		}

		/**
		 * @desc Start upload files generator
		 * @param {Array<PreparedTasks>} tasks
		 * @void
		 */
		async startUploadFiles(tasks)
		{
			logger.log(`${this.constructor.name}.startUploadFiles.tasks:`, tasks, this.tasks);
			const isEmptyTasks = this.tasks.length === 0;
			this.tasks.push(...tasks);
			this.uploadGenerator = this.getUploadGenerator();

			if (isEmptyTasks)
			{
				await this.#startNextTask();
			}
		}

		/**
		 * @param {Array<PreparedUploadFile>} files
		 * @return {Promise<Array<PreparedTasks|Promise>>}
		 */
		async createTasks(files)
		{
			const createTasksPromises = [];
			for (const file of files)
			{
				this.#addFileToUploadRegistry(file.temporaryFileId, file);
				createTasksPromises.push(this.uploadManager.getFileDataAndTask(file));
			}

			return Promise.all(createTasksPromises);
		}

		async uploadContactPhoto(dialogId, photoUrl)
		{
			const temporaryId = Uuid.getV4();
			const diskFolderId = await this.getDiskFolderId(dialogId);
			const { task } = await this.uploadManager.getFileDataAndTask({
				dialogId,
				temporaryMessageId: temporaryId,
				temporaryFileId: temporaryId,
				diskFolderId,
				deviceFile: {
					id: temporaryId,
					url: photoUrl,
					previewUrl: photoUrl,
					width: 0,
					height: 0,
				},
			});

			return new Promise((resolve, reject) => {
				const done = (fileId, data) => {
					if (fileId !== temporaryId)
					{
						return;
					}
					cleanup();
					resolve(data.result.data?.file?.customData?.fileId ?? null);
				};
				const failed = (fileId, error) => {
					if (fileId !== temporaryId)
					{
						return;
					}
					cleanup();
					reject(error);
				};
				const cleanup = () => {
					this.uploadManager.off(UploaderManagerEvent.done, done);
					this.uploadManager.off(UploaderManagerEvent.error, failed);
				};

				this.uploadManager.on(UploaderManagerEvent.done, done);
				this.uploadManager.on(UploaderManagerEvent.error, failed);
				this.uploadManager.client.addTask(task);
			});
		}

		/**
		 * @param {Array<PreparedUploadFile>} files
		 * @return {Promise<Array>}
		 */
		async addFilesToStore(files)
		{
			const filesData = await Promise.all(
				files.map((file) => this.uploadManager.getFileDataAndTask(file)),
			);

			return Promise.all(
				filesData.map((fileData, index) => this.#addFileToModelByTask(fileData, files[index].asFile === true)),
			);
		}

		/**
		 * @param {FileId} fileId
		 * @param {PreparedUploadFile} fileToUpload
		 */
		#addFileToUploadRegistry(fileId, fileToUpload)
		{
			this.uploadRegistry[fileId] = {
				chatId: this.getChatIdByDialogId(fileToUpload.dialogId),
				...fileToUpload,
				taskId: fileToUpload.temporaryFileId,
				status: FileStatus.upload,
				realFileIdInt: 0,
				cleanupToken: null,
			};
		}

		/**
		 * @param {FileId} fileId
		 * @param {object} fields
		 */
		#updateUploadRegistryData(fileId, fields)
		{
			this.uploadRegistry[fileId] = {
				...this.uploadRegistry[fileId],
				...fields,
			};
		}

		/**
		 * @param {object} taskWithFile
		 * @param {boolean} [asFile]
		 */
		async #addFileToModelByTask(taskWithFile, asFile = false)
		{
			const { taskId, file } = taskWithFile.fileData;
			const { params, controllerOptions } = taskWithFile.task;

			const fileType = this.#getDeviceFileType(file.extension.toLowerCase(), asFile);
			const previewData = {};
			let urlShow = null;
			if (fileType === FileType.image)
			{
				previewData.image = {
					width: file.width,
					height: file.height,
				};
				urlShow = file.extension.toLowerCase() === FileImageType.gif ? file.url : file.previewUrl;
			}

			if (fileType === FileType.video)
			{
				previewData.image = {
					width: file.previewWidth,
					height: file.previewHeight,
				};
				urlShow = file.url;
			}

			const dialog = this.getDialog(params.dialogId);
			const status = controllerOptions.folderId === 0 ? FileStatus.error : FileStatus.upload;
			const fields = {
				id: taskId,
				templateId: taskId,
				dialogId: dialog?.dialogId,
				chatId: dialog?.chatId,
				authorId: serviceLocator.get('core').getUserId(),
				name: file.name,
				type: fileType,
				extension: file.extension,
				size: file.size,
				status,
				progress: 0,
				authorName: this.getCurrentUser()?.name,
				urlPreview: file.previewUrl,
				urlShow,
				localUrl: file.path,
				isTranscribable: Boolean(params.isTranscribable),
				isVoiceNote: Boolean(params.isVoiceNote),
				isVideoNote: Boolean(params.isVideoNote),
				...previewData,
			};

			return this.#setFileModel(fields);
		}

		/**
		 * @desc The commit with `as_file` makes the server keep a photo or a video as a plain file, and the
		 * message is drawn by the type of its files. The optimistic file takes the type the server is going
		 * to return, otherwise the message shows up as a gallery and turns into a list of files after the commit.
		 * @param {string} extension
		 * @param {boolean} asFile
		 * @return {string}
		 */
		#getDeviceFileType(extension, asFile)
		{
			const fileType = getFileTypeByExtension(extension);
			if (asFile && (fileType === FileType.image || fileType === FileType.video))
			{
				return FileType.file;
			}

			return fileType;
		}

		/**
		 * @param {object} fileData
		 */
		addFileToModelFromDisk(fileData)
		{
			const extension = getExtension(fileData.file.name);
			const image = {
				width: fileData.file?.previewWidth ?? 0,
				height: fileData.file?.previewHeight ?? 0,
			};

			const fields = {
				id: fileData.realFileIdInt,
				templateId: fileData.temporaryFileId,
				chatId: fileData.chatId,
				dialogId: fileData.dialogId,
				authorId: serviceLocator.get('core').getUserId(),
				name: fileData.file.name,
				type: getFileTypeByExtension(extension),
				extension,
				status: FileStatus.upload,
				progress: 0,
				authorName: this.getCurrentUser()?.name,
				urlShow: fileData.file.url,
				urlPreview: fileData.file.url,
				image,
				isVideoNote: Boolean(fileData.isVideoNote),
			};

			return this.#setFileModel(fields);
		}

		/**
		 * @desc Init async generate upload files
		 * @return {AsyncGenerator}
		 */
		async* getUploadGenerator()
		{
			for (const task of this.tasks)
			{
				this.tasks = this.tasks.filter(
					(addedTask) => addedTask.taskId !== task.taskId,
				);

				if (this.uploadRegistry[task.taskId])
				{
					const registerData = this.uploadRegistry[task.taskId];
					const batch = this.#getBatchByMessageId(registerData.temporaryMessageId);
					batch?.startedUploadFileIds.add(String(task.taskId));
					this.uploadManager.client.addTask(task);
				}
				else
				{
					this.#startNextTask()
						.catch(
							(error) => logger.error(`${this.constructor.name}.getUploadGenerator.startNextTask catch:`, error),
						);
				}

				yield task;
			}
		}

		/**
		 * @desc do yield in uploadGenerator - new iterate by process task
		 * @return {Promise}
		 */
		async #startNextTask()
		{
			await this.uploadGenerator.next()
				.catch((error) => logger.error(`${this.constructor.name}.startNextTask catch:`, error));
		}

		/**
		 * @desc This is a rare operation that will only happen the first time you send files after creating a chat.
		 * In other scenarios, diskFolderId is supplied from the server or local storage.
		 * @param {DialogId} dialogId
		 * @return Promise<DiskFolderId>
		 */
		getDiskFolderId(dialogId)
		{
			const diskIdFromModel = this.#getDiskFolderIdFromModel(dialogId);

			if (diskIdFromModel > 0)
			{
				return Promise.resolve(diskIdFromModel);
			}

			if (this.#isRequestingDiskFolderId)
			{
				return this.#diskFolderIdRequestPromiseCollection[dialogId];
			}

			this.#diskFolderIdRequestPromiseCollection[dialogId] = this.#requestDiskFolderId(dialogId);

			return this.#diskFolderIdRequestPromiseCollection[dialogId];
		}

		/**
		 * @param {DialogId} dialogId
		 */
		#getDiskFolderIdFromModel(dialogId)
		{
			return this.getDialog(dialogId).diskFolderId || 0;
		}

		/**
		 * @param {DialogId} dialogId
		 * @return Promise<DiskFolderId>
		 */
		#requestDiskFolderId(dialogId)
		{
			return new Promise((resolve, reject) => {
				this.isRequestingDiskFolderId = true;

				const options = {
					chat_id: this.getChatIdByDialogId(dialogId),
				};
				BX.rest.callMethod(RestMethod.imDiskFolderGet, options)
					.then(async (response) => {
						const diskFolderId = response.data().ID;
						await this.store.dispatch('dialoguesModel/update', {
							dialogId,
							fields: {
								diskFolderId,
							},
						});

						this.isRequestingDiskFolderId = false;

						resolve(diskFolderId);
					})
					.catch((error) => {
						this.isRequestingDiskFolderId = false;

						reject(error);
					})
				;
			});
		}

		/**
		 * @param {string} temporaryMessageId
		 * @void
		 */
		#commitFromUploadRegister(temporaryMessageId)
		{
			const registerDataArray = this.#getRegisterDataByMessageId(temporaryMessageId);
			if (registerDataArray.length === 0)
			{
				return Promise.resolve(false);
			}

			const filesIdsCollection = registerDataArray.map((data) => {
				return { realFileIdInt: data.realFileIdInt, temporaryFileId: data.temporaryFileId };
			});

			const chatId = registerDataArray[0].chatId;
			// the flag travels on the element of the set, so one message carries one value of it
			const asFile = registerDataArray[0].asFile === true;

			return this.#commitFiles(chatId, temporaryMessageId, filesIdsCollection, { asFile });
		}

		/**
		 * @param {number} chatId
		 * @param {string} temporaryMessageId
		 * @param {FilesIdsCollection} filesIdsCollection
		 * @return {Promise<boolean>}
		 */
		commitFromDisk(chatId, temporaryMessageId, filesIdsCollection)
		{
			return this.#commitFiles(chatId, temporaryMessageId, filesIdsCollection, { fromDisk: true });
		}

		/**
		 * @param {number} chatId
		 * @param {string} temporaryMessageId
		 * @param {FilesIdsCollection} filesIdsCollection
		 * @param {{ fromDisk?: boolean, asFile?: boolean }} [options]
		 * @return {Promise<boolean>}
		 */
		#commitFiles(chatId, temporaryMessageId, filesIdsCollection, options = {})
		{
			const { fromDisk = false, asFile = false } = options;
			const messageModel = this.store.getters['messagesModel/getByTemplateId'](temporaryMessageId);
			const params = {
				chat_id: chatId,
				template_id: temporaryMessageId,
				// Y - attach as a file, without the media preview: that is what "send without compression"
				// means on the server. N - attach as media, with the preview.
				as_file: asFile ? 'Y' : 'N',
				file_params: {},
				message: messageModel?.text ?? '',
			};

			// Include reply_id if the local message model carries a replyId (set by #prepareMessage).
			// Only sent when the value is a valid positive integer (DTO-LOCAL-01 / API-01).
			const replyId = messageModel?.params?.replyId;
			if (Number.isFinite(replyId) && replyId > 0)
			{
				params.reply_id = replyId;
			}

			const realFileIdsInt = filesIdsCollection.map((fileId) => {
				const fileParams = this.#prepareFileParams(fileId.temporaryFileId);

				if (Type.isObject(fileParams))
				{
					params.file_params[fileId.realFileIdInt] = fileParams;
				}

				return fileId.realFileIdInt;
			});

			const fileIdParams = {};
			if (fromDisk)
			{
				fileIdParams.disk_id = realFileIdsInt;
			}
			else
			{
				fileIdParams.upload_id = realFileIdsInt;
			}

			const point = new PerfPoint('IM Reply With Media', 'commitFiles').start();

			return BX.rest.callMethod(RestMethod.imDiskFileCommit, {
				...params,
				...fileIdParams,
			})
				.then(async (res) => {
					logger.log(`${this.constructor.name}.commitFile is done`, res);
					point.end();

					if (!fromDisk)
					{
						filesIdsCollection.forEach((fileIds) => {
							delete this.uploadRegistry[fileIds.temporaryFileId];
						});
					}

					await this.#updateMessageModel(
						temporaryMessageId,
						{ sending: false, files: realFileIdsInt, loadText: '', uploadFileId: '' },
					);

					await this.#updateRecentUploadingState(chatId, temporaryMessageId);

					this.eventEmitter.emit(FilesUploadServiceEvent.commitDone, [temporaryMessageId]);

					return true;
				})
				.catch(async (error) => {
					logger.error(`${this.constructor.name}.commitFiles: error`, error);
					point.end();
					const commitError = this.#getCommitError(error);
					const batch = this.#getBatchByMessageId(temporaryMessageId);
					if (batch)
					{
						await this.failBatch(batch, commitError);

						return false;
					}

					await this.#updateMessageModel(temporaryMessageId, {
						error: true,
						// only a code the client knows how to get out of: anything else would leave the
						// message sending forever, with neither a manual retry nor an automatic one
						errorReason: isManualSendError(commitError.code)
							? commitError.code
							: ErrorCode.INTERNAL_SERVER_ERROR,
						loadText: '',
					});

					this.eventEmitter.emit(FilesUploadServiceEvent.commitError, [temporaryMessageId]);

					return false;
				});
		}

		async #commitBatch(batch)
		{
			const currentBatch = batch;
			if (
				this.#liveBatches.get(currentBatch.id) !== currentBatch
				|| currentBatch.state !== 'uploading'
				|| currentBatch.messageIds.length !== currentBatch.settledMessageIds.size
			)
			{
				return;
			}

			currentBatch.state = 'committing';
			for (const temporaryMessageId of currentBatch.messageIds)
			{
				// eslint-disable-next-line no-await-in-loop
				const isCommitted = await this.#commitFromUploadRegister(temporaryMessageId);
				if (!isCommitted)
				{
					if (this.#liveBatches.get(currentBatch.id) === currentBatch)
					{
						// eslint-disable-next-line no-await-in-loop
						await this.failBatch(currentBatch);
					}

					return;
				}
			}

			currentBatch.state = 'done';
			await this.closeBatch({ batchId: currentBatch.id, publishSettledMessages: false });
		}

		#getCommitError(error)
		{
			const restError = Type.isFunction(error?.error) ? error.error()?.ex : null;
			const customData = Type.isFunction(error?.getCustomData)
				? error.getCustomData()
				: (restError ?? error?.customData)
			;

			return {
				code: Type.isFunction(error?.getCode)
					? error.getCode()
					: (restError?.error ?? error?.code ?? null),
				infoHelperCode: customData?.infoHelperCode ?? null,
			};
		}

		/**
		 * @param {string} temporaryMessageId
		 */
		#getBatchByMessageId(temporaryMessageId)
		{
			for (const batch of this.#liveBatches.values())
			{
				if (batch.messageIds.includes(temporaryMessageId))
				{
					return batch;
				}
			}

			return null;
		}

		async #showUploadLimitBanner(batch, temporaryFileIds)
		{
			// A portion the server did publish is a real message now: turning it into the banner would
			// take it out of the feed and send its files a second time on a retry. Only `sending === false`
			// proves a publication: an id the store does not answer for still needs the banner, and unlike
			// #showBatchError this method writes the carrier from scratch instead of marking what is there.
			const unpublishedMessageIds = batch.messageIds.filter((messageId) => {
				const message = this.store.getters['messagesModel/getByTemplateId'](messageId);

				return message?.sending !== false;
			});
			if (unpublishedMessageIds.length === 0)
			{
				await this.#showBatchError(batch, temporaryFileIds);

				return;
			}

			const [bannerMessageId, ...draftMessageIds] = unpublishedMessageIds;
			const batchTemporaryFileIds = this.#collectBatchTemporaryFileIds(batch, temporaryFileIds);
			await Promise.all(
				batchTemporaryFileIds.map((temporaryFileId) => this.#deleteFileModel(temporaryFileId)),
			);
			await Promise.all(
				draftMessageIds.map((messageId) => this.store.dispatch('messagesModel/delete', { id: messageId })),
			);
			await this.#updateMessageModel(bannerMessageId, {
				sending: true,
				error: true,
				errorReason: ErrorCode.DISK_QUOTA_EXCEEDED,
				loadText: '',
				params: {
					FILE_ID: [],
					componentId: MessageComponent.uploadLimitError,
					COMPONENT_PARAMS: {
						infoHelperCode: Type.isString(batch.infoHelperCode) ? batch.infoHelperCode : null,
					},
				},
			});
			await this.#updateBatchRecentStatusByError(batch, bannerMessageId);
		}

		async #showBatchError(batch, additionalTemporaryFileIds = [])
		{
			const orphanTemporaryFileIds = new Set(additionalTemporaryFileIds);
			for (const messageId of batch.messageIds)
			{
				const message = this.store.getters['messagesModel/getByTemplateId'](messageId);
				if (!message || message.sending === false)
				{
					continue;
				}

				// eslint-disable-next-line no-await-in-loop
				await this.#updateMessageModel(messageId, {
					sending: true,
					error: true,
					errorReason: (message.errorReason ?? 0) === 0
						? ErrorCode.INTERNAL_SERVER_ERROR
						: message.errorReason,
					loadText: '',
					uploadFileId: '',
				});
				for (const temporaryFileId of message.params?.FILE_ID ?? [])
				{
					orphanTemporaryFileIds.delete(temporaryFileId);
					// eslint-disable-next-line no-await-in-loop
					await this.#updateFileModelStatus(temporaryFileId, FileStatus.error);
				}
			}
			await Promise.all(
				[...orphanTemporaryFileIds]
					.map((temporaryFileId) => this.#deleteFileModel(temporaryFileId)),
			);

			await this.#updateBatchRecentStatusByError(batch);
		}

		async #finalizeFailedBatch(batch, temporaryFileIds)
		{
			await this.#rollbackAndCloseBatch(batch);
			if (isNoSpaceErrorCode(batch.errorCode))
			{
				this.#failedBatchesByMessageId.set(batch.messageIds[0], batch);
				await this.#showUploadLimitBanner(batch, temporaryFileIds);

				return;
			}

			batch.messageIds.forEach((messageId) => {
				const message = this.store.getters['messagesModel/getByTemplateId'](messageId);
				if (message && message.sending !== false)
				{
					this.#failedBatchesByMessageId.set(messageId, batch);
				}
			});
			await this.#showBatchError(batch, temporaryFileIds);
		}

		#collectBatchTemporaryFileIds(batch, additionalTemporaryFileIds = [])
		{
			const temporaryFileIds = new Set([
				...batch.temporaryFileIds,
				...additionalTemporaryFileIds,
			]);
			for (const messageId of batch.messageIds)
			{
				const message = this.store.getters['messagesModel/getByTemplateId'](messageId);
				for (const temporaryFileId of message?.params?.FILE_ID ?? [])
				{
					temporaryFileIds.add(temporaryFileId);
				}
			}

			return [...temporaryFileIds];
		}

		#getFileModelId(temporaryFileId)
		{
			return this.store.getters['filesModel/getById'](temporaryFileId)?.id ?? temporaryFileId;
		}

		#updateFileModelStatus(temporaryFileId, status)
		{
			return this.#updateFileProgress(this.#getFileModelId(temporaryFileId), 0, 0, 0, status);
		}

		#deleteFileModel(temporaryFileId)
		{
			return this.store.dispatch('filesModel/delete', { id: this.#getFileModelId(temporaryFileId) });
		}

		async #cancelBatch(batch)
		{
			const currentBatch = batch;
			currentBatch.state = 'failed';
			currentBatch.isCancelled = true;
			this.#rememberTerminalBatch(currentBatch);
			this.#scheduleTerminalBatchSettlement(currentBatch);
			if (currentBatch.failurePromise)
			{
				await currentBatch.failurePromise;
				await this.#drainCancelledBatch(currentBatch);

				return;
			}

			const temporaryFileIds = this.#getBatchRegistryData(currentBatch)
				.map((registerData) => registerData.temporaryFileId)
			;
			currentBatch.failurePromise = this.#finalizeCancelledBatch(currentBatch, temporaryFileIds);
			await currentBatch.failurePromise;
		}

		async #finalizeCancelledBatch(batch, temporaryFileIds)
		{
			temporaryFileIds.forEach((temporaryFileId) => batch.temporaryFileIds.add(String(temporaryFileId)));
			await this.#rollbackAndCloseBatch(batch);
			await this.#drainCancelledBatch(batch);
		}

		async #drainCancelledBatch(batch)
		{
			const registerDataArray = this.#getBatchRegistryData(batch);
			const taskIds = new Set();
			registerDataArray.forEach((registerData) => {
				if (registerData.status !== FileStatus.done)
				{
					taskIds.add(registerData.taskId);
					this.uploadManager.cancelTask(registerData.taskId);
				}
				batch.temporaryFileIds.add(String(registerData.temporaryFileId));
				delete this.uploadRegistry[registerData.temporaryFileId];
			});
			this.tasks = this.tasks.filter((task) => !taskIds.has(task.taskId));
			this.#startBatchCleanup(batch, registerDataArray);

			const allTemporaryFileIds = this.#collectBatchTemporaryFileIds(batch);
			await Promise.all(
				allTemporaryFileIds.map((temporaryFileId) => this.#deleteFileModel(temporaryFileId)),
			);
			await Promise.all(
				batch.messageIds.map((messageId) => this.store.dispatch('messagesModel/delete', { id: messageId })),
			);

			const recentItem = this.store.getters['recentModel/getById'](batch.dialogId);
			if (batch.messageIds.includes(recentItem?.uploadingState?.message?.id))
			{
				await this.store.dispatch('recentModel/set', [{
					...recentItem,
					uploadingState: null,
				}]);
			}
		}

		/**
		 * @return {Array<UploadRegistryData>}
		 */
		#getBatchRegistryData(batch)
		{
			return Object.values(this.uploadRegistry).filter((registerData) => {
				return batch.messageIds.includes(registerData.temporaryMessageId);
			});
		}

		async #rollbackAndCloseBatch(batch)
		{
			const currentBatch = batch;
			const registerDataArray = this.#getBatchRegistryData(currentBatch);
			const registryDeviceFiles = registerDataArray
				.map((registerData) => registerData.deviceFile)
				.filter(Boolean)
			;
			currentBatch.deviceFilesSnapshot = registryDeviceFiles.length === currentBatch.deviceFilesSnapshot.length
				? registryDeviceFiles
				: [...currentBatch.deviceFilesSnapshot]
			;

			const taskIds = new Set();
			registerDataArray.forEach((registerData) => {
				if (registerData.status !== FileStatus.done)
				{
					taskIds.add(registerData.taskId);
					this.uploadManager.cancelTask(registerData.taskId);
				}
				delete this.uploadRegistry[registerData.temporaryFileId];
			});
			this.tasks = this.tasks.filter((task) => !taskIds.has(task.taskId));

			this.#startBatchCleanup(currentBatch, registerDataArray);
			await this.closeBatch({ batchId: currentBatch.id, publishSettledMessages: false });
			if (this.tasks.length > 0)
			{
				await this.#startNextTask();
			}
		}

		/**
		 * Removes the uploaded files of a closed batch in the background: the error, the next task of the chat
		 * and the removal of the models do not wait for it, and it has no deadline. A failure goes to the deferred
		 * cleanup with retries and never reaches the interface.
		 *
		 * @param {FilesUploadBatch} batch
		 * @param {Array<UploadRegistryData>} registerDataArray
		 */
		#startBatchCleanup(batch, registerDataArray)
		{
			const currentBatch = batch;
			// Only the data taken at close time: the models may be removed or changed before the cleanup ends.
			const rollbackData = registerDataArray.map((registerData) => ({
				temporaryFileId: registerData.temporaryFileId,
				realFileIdInt: registerData.realFileIdInt,
				diskFolderId: registerData.diskFolderId,
				cleanupToken: registerData.cleanupToken,
			}));
			const cleanupPromise = this.#rollbackBatchFiles(rollbackData, currentBatch.rollbackFileIds)
				.catch(() => false)
				.then((rolledBack) => {
					if (!rolledBack)
					{
						this.#scheduleTerminalBatchSettlement(currentBatch, true);
					}
				})
				.catch((error) => logger.error(`${this.constructor.name}.startBatchCleanup`, error))
			;
			currentBatch.cleanupPromise = Promise.all([currentBatch.cleanupPromise, cleanupPromise])
				.then(() => {})
			;
		}

		/**
		 * @param {Array<UploadRegistryData>} registerDataArray
		 * @return {Promise<boolean>}
		 */
		async #rollbackBatchFiles(registerDataArray, rollbackFileIds = null)
		{
			const rollbackEntries = registerDataArray
				.map((registerData) => ({
					registerData,
					fileId: Number(registerData.realFileIdInt),
				}))
				.filter(({ fileId }) => (
					Number.isInteger(fileId)
					&& fileId > 0
					&& !rollbackFileIds?.has(fileId)
				))
			;
			if (rollbackEntries.length === 0)
			{
				return true;
			}

			const folderId = rollbackEntries
				.find(({ registerData }) => registerData.diskFolderId > 0)
				?.registerData.diskFolderId
			;
			if (!folderId)
			{
				return false;
			}
			const fileIds = rollbackEntries.map(({ fileId }) => `n${fileId}`);
			const cleanupTokens = {};
			rollbackEntries.forEach(({ registerData, fileId }) => {
				if (Type.isString(registerData.cleanupToken))
				{
					cleanupTokens[`n${fileId}`] = registerData.cleanupToken;
				}
			});

			let response = null;
			try
			{
				response = await BX.ajax.runAction('ui.fileuploader.remove', {
					data: {
						fileIds,
						controllerOptions: JSON.stringify({ folderId, cleanupTokens }),
					},
					getParameters: {
						controller: 'disk.uf.integration.diskUploaderController',
					},
				});
			}
			catch
			{
				logger.error(`${this.constructor.name}.rollbackBatchFiles: request failed`);

				return false;
			}

			const successfulIds = new Set(
				(response?.data?.files ?? [])
					.filter((result) => result?.success === true)
					.map((result) => String(result.id)),
			);
			rollbackEntries.forEach(({ registerData, fileId }) => {
				if (successfulIds.has(`n${fileId}`))
				{
					rollbackFileIds?.add(fileId);
					this.#settleTerminalUpload(registerData.temporaryFileId);
				}
			});
			const fullyRolledBack = fileIds.every((fileId) => successfulIds.has(fileId));
			if (!fullyRolledBack)
			{
				logger.error(`${this.constructor.name}.rollbackBatchFiles: cleanup was not confirmed`);
			}

			return fullyRolledBack;
		}

		#rememberTerminalBatch(batch)
		{
			this.#getBatchRegistryData(batch).forEach((registerData) => {
				const temporaryFileId = String(registerData.temporaryFileId);
				if (
					registerData.status !== FileStatus.upload
					|| Number(registerData.realFileIdInt) > 0
				)
				{
					batch.startedUploadFileIds.add(temporaryFileId);
				}
				batch.uploadFilesByTemporaryId.set(String(registerData.temporaryFileId), {
					temporaryFileId,
					temporaryMessageId: registerData.temporaryMessageId,
					diskFolderId: registerData.diskFolderId,
					realFileIdInt: registerData.realFileIdInt,
					cleanupToken: registerData.cleanupToken,
				});
			});
			batch.uploadFilesByTemporaryId.forEach((uploadFile) => {
				if (
					!batch.startedUploadFileIds.has(uploadFile.temporaryFileId)
					|| batch.settledTerminalFileIds.has(uploadFile.temporaryFileId)
				)
				{
					return;
				}

				batch.pendingTerminalFileIds.add(uploadFile.temporaryFileId);
				const remembered = this.#terminalUploadTombstones.get(uploadFile.temporaryFileId);
				this.#terminalUploadTombstones.set(uploadFile.temporaryFileId, {
					...uploadFile,
					realFileIdInt: uploadFile.realFileIdInt ?? null,
					cleanupToken: uploadFile.cleanupToken ?? null,
					rollbackFileIds: batch.rollbackFileIds,
					pendingTerminalFileIds: batch.pendingTerminalFileIds,
					settledTerminalFileIds: batch.settledTerminalFileIds,
					expiresAt: remembered?.expiresAt ?? Date.now() + terminalUploadTombstoneTtl,
					cleanupRetryAttempt: remembered?.cleanupRetryAttempt ?? 0,
				});
			});
		}

		#scheduleTerminalBatchSettlement(batch, retryCleanup = false)
		{
			batch.pendingTerminalFileIds.forEach((temporaryFileId) => {
				const existingTimeoutId = this.#terminalUploadTombstoneTimers.get(temporaryFileId);
				if (existingTimeoutId !== undefined && !retryCleanup)
				{
					return;
				}

				if (existingTimeoutId !== undefined)
				{
					clearTimeout(existingTimeoutId);
					this.#terminalUploadTombstoneTimers.delete(temporaryFileId);
				}

				const tombstone = this.#terminalUploadTombstones.get(temporaryFileId);
				if (!tombstone)
				{
					return;
				}
				const now = Date.now();
				const cleanupDeadline = tombstone.expiresAt - terminalUploadCleanupRetrySafetyMargin;
				if (retryCleanup && now >= cleanupDeadline)
				{
					this.#settleTerminalUpload(temporaryFileId);

					return;
				}
				const retryDelay = Math.min(
					terminalUploadCleanupRetryBaseDelay * (2 ** tombstone.cleanupRetryAttempt),
					terminalUploadCleanupRetryMaxDelay,
					Math.max(0, cleanupDeadline - now),
				);
				const delay = retryCleanup
					? retryDelay
					: Math.max(0, tombstone.expiresAt - now)
				;
				if (retryCleanup)
				{
					tombstone.cleanupRetryAttempt++;
				}

				const timeoutId = setTimeout(() => {
					this.#terminalUploadTombstoneTimers.delete(temporaryFileId);
					const currentTombstone = this.#terminalUploadTombstones.get(temporaryFileId);
					if (!currentTombstone || Date.now() >= currentTombstone.expiresAt)
					{
						this.#settleTerminalUpload(temporaryFileId);

						return;
					}

					if (
						Number(currentTombstone.realFileIdInt) > 0
						&& !currentTombstone.rollbackFileIds.has(Number(currentTombstone.realFileIdInt))
					)
					{
						void this.#rollbackLateUpload(
							temporaryFileId,
							currentTombstone.realFileIdInt,
							currentTombstone.cleanupToken,
						);

						return;
					}

					this.#settleTerminalUpload(temporaryFileId);
				}, delay);
				this.#terminalUploadTombstoneTimers.set(temporaryFileId, timeoutId);
			});
		}

		async #rollbackLateUpload(temporaryFileId, realFileIdInt, cleanupToken)
		{
			const normalizedTemporaryFileId = String(temporaryFileId);
			const tombstone = this.#terminalUploadTombstones.get(normalizedTemporaryFileId);
			if (!tombstone)
			{
				return;
			}

			tombstone.realFileIdInt = realFileIdInt;
			tombstone.cleanupToken = cleanupToken;
			const rolledBack = await this.#rollbackBatchFiles([{
				...tombstone,
				realFileIdInt,
				cleanupToken,
			}], tombstone.rollbackFileIds);
			if (!rolledBack && !this.#terminalUploadTombstoneTimers.has(normalizedTemporaryFileId))
			{
				this.#scheduleTerminalBatchSettlement({
					pendingTerminalFileIds: new Set([normalizedTemporaryFileId]),
				}, true);
			}
		}

		#settleTerminalUpload(temporaryFileId)
		{
			const normalizedTemporaryFileId = String(temporaryFileId);
			const tombstone = this.#terminalUploadTombstones.get(normalizedTemporaryFileId);
			const timeoutId = this.#terminalUploadTombstoneTimers.get(normalizedTemporaryFileId);
			if (timeoutId !== undefined)
			{
				clearTimeout(timeoutId);
				this.#terminalUploadTombstoneTimers.delete(normalizedTemporaryFileId);
			}
			tombstone?.pendingTerminalFileIds.delete(normalizedTemporaryFileId);
			tombstone?.settledTerminalFileIds.add(normalizedTemporaryFileId);
			this.#terminalUploadTombstones.delete(normalizedTemporaryFileId);
		}

		/**
		 * @param {string} temporaryMessageId
		 * @return {Array<UploadRegistryData>}
		 */
		#getRegisterDataByMessageId(temporaryMessageId)
		{
			const register = { ...this.uploadRegistry };
			const registerDataArray = [];
			Object.values(register).forEach((regData) => {
				if (regData.temporaryMessageId === temporaryMessageId)
				{
					registerDataArray.push(regData);
				}
			});

			return registerDataArray;
		}

		/**
		 * @param {number} id
		 * @param {number} progress
		 * @param {number} byteSent
		 * @param {number} byteTotal
		 * @param {string} status
		 * @return {Promise}
		 */
		#updateFileProgress(id, progress, byteSent, byteTotal, status)
		{
			const fields = {
				progress,
				id,
				uploadData: {
					byteSent,
					byteTotal,
				},
				status,
			};

			return this.#updateWithIdFileModel(id, fields);
		}

		/**
		 * @desc Update progress text to message model
		 * @param {string} messageId
		 * @param {string} textProgress
		 * @param {string} uploadFileId
		 * @return Promise
		 */
		#updateLoadTextProgressToModel(messageId, textProgress, uploadFileId)
		{
			return this.store.dispatch('messagesModel/updateLoadTextProgress', {
				id: messageId,
				loadText: textProgress,
				uploadFileId,
			});
		}

		/**
		 * @param {FileId} fileId
		 * @param {number} percent
		 * @return {Promise}
		 */
		#notifyVideoProcessingProgress(fileId, percent)
		{
			const text = Loc.getMessage(PROCESSING_PROGRESS_PHRASE, { '#PERCENT#': percent });

			return this.store.dispatch('messagesModel/notifyVideoProcessingProgress', {
				id: this.uploadRegistry[fileId].temporaryMessageId,
				text,
				uploadFileId: fileId,
			});
		}

		async #updateDoneProgressToModel(messageId)
		{
			const messagesModel = this.store.getters['messagesModel/getByTemplateId'](messageId);

			return this.store.dispatch('messagesModel/updateLoadTextProgress', {
				id: messageId,
				loadText: messagesModel?.loadText,
				uploadFileId: '',
			});
		}

		/**
		 * @param {FileId} fileId
		 * @return {boolean}
		 */
		#canHandleProgress(fileId)
		{
			if (!this.#isCurrentUploadManagerEvent(fileId))
			{
				return false;
			}

			return ![FileStatus.wait, FileStatus.done, FileStatus.error].includes(
				this.uploadRegistry[fileId].status,
			);
		}

		/**
		 * @param {object} data
		 * @return {boolean}
		 */
		#isValidProcessingProgress(data)
		{
			return Type.isObject(data)
				&& Type.isInteger(data.percent)
				&& data.percent >= 0
				&& data.percent <= 100;
		}

		/**
		 * @desc Update a message model
		 * @param {string} messageId
		 * @param {object} fields
		 * @return Promise
		 */
		#updateMessageModel(messageId, fields)
		{
			return this.store.dispatch('messagesModel/update', {
				id: messageId,
				fields,
			});
		}

		/**
		 * @desc Update recent uploadingState by temporaryMessageId
		 * @param {number} chatId
		 * @param {string} temporaryMessageId
		 */
		async #updateRecentUploadingState(chatId, temporaryMessageId)
		{
			const dialogModel = this.store.getters['dialoguesModel/getByChatId'](chatId);
			const recentItem = this.store.getters['recentModel/getById'](dialogModel?.dialogId);
			if (!recentItem)
			{
				return;
			}

			let shouldUpdate = false;
			if (recentItem.uploadingState?.message?.id === temporaryMessageId)
			{
				recentItem.uploadingState.message.subTitleIcon = '';
				shouldUpdate = true;
			}

			if (recentItem.ownMessage?.id === temporaryMessageId)
			{
				recentItem.ownMessage.subTitleIcon = '';
				shouldUpdate = true;
			}

			if (!shouldUpdate)
			{
				return;
			}

			await this.store.dispatch('recentModel/set', [{ ...recentItem }]);

			logger.info(`${this.constructor.name}.updateRecentUploadingState element:`, recentItem);
		}

		async #updateRecentStatusByError({ dialogId, temporaryMessageId })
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
				recentItem.uploadingState.message.subTitleIcon = SubTitleIconType.error;
			}

			if (isOwnMessage)
			{
				recentItem.ownMessage.subTitleIcon = SubTitleIconType.error;
			}

			await this.store.dispatch('recentModel/set', [recentItem]);
		}

		async #updateBatchRecentStatusByError(batch, replacementMessageId = null)
		{
			const recentItem = this.store.getters['recentModel/getById'](batch.dialogId);
			const recentMessageId = recentItem?.uploadingState?.message?.id;
			if (!batch.messageIds.includes(recentMessageId))
			{
				return;
			}

			await this.store.dispatch('recentModel/set', [{
				...recentItem,
				uploadingState: {
					...recentItem.uploadingState,
					message: {
						...recentItem.uploadingState.message,
						id: replacementMessageId ?? recentMessageId,
						subTitleIcon: SubTitleIconType.error,
					},
				},
			}]);
		}

		/**
		 * @desc set file model
		 * @param {object} fields
		 * @return Promise
		 */
		#setFileModel(fields)
		{
			return this.store.dispatch('filesModel/set', fields);
		}

		/**
		 * @desc update file model with id
		 * @param {string} id
		 * @param {object} fields
		 * @return {Promise}
		 */
		#updateWithIdFileModel(id, fields)
		{
			return this.store.dispatch('filesModel/updateWithId', { id, fields });
		}

		/**
		 * @param {DialogId} dialogId
		 * @return {DialoguesModelState|{}}
		 */
		getDialog(dialogId)
		{
			return this.store.getters['dialoguesModel/getById'](dialogId) || {};
		}

		/**
		 * @param {DialogId} dialogId
		 * @return {number}
		 */
		getChatIdByDialogId(dialogId)
		{
			return this.getDialog(dialogId).chatId || 0;
		}

		/**
		 * @return {UsersModelState}
		 */
		getCurrentUser()
		{
			const userId = serviceLocator.get('core').getUserId();

			return this.store.getters['usersModel/getById'](userId);
		}

		/**
		 * @param {string} fileId
		 * @return {boolean}
		 */
		#isCurrentUploadManagerEvent(fileId)
		{
			return this.isActive && Boolean(this.uploadRegistry[fileId]);
		}

		/**
		 * @param {string} temporaryFileId
		 * @return {Promise<boolean>}
		 */
		async cancelTask(temporaryFileId)
		{
			const batchByFileId = this.#getBatchByFileId(temporaryFileId);
			if (batchByFileId)
			{
				logger.warn(`${this.constructor.name}.cancelTask`, temporaryFileId);
				await this.#cancelBatch(batchByFileId);

				return true;
			}

			const uploadRegistryData = this.uploadRegistry[temporaryFileId]
				?? Object.values(this.uploadRegistry).find((registerData) => {
					return Number(registerData.realFileIdInt) === Number(temporaryFileId);
				})
			;
			if (uploadRegistryData)
			{
				const batch = this.#getBatchByMessageId(uploadRegistryData.temporaryMessageId);
				if (batch)
				{
					logger.warn(`${this.constructor.name}.cancelTask`, temporaryFileId);
					await this.#cancelBatch(batch);

					return true;
				}

				this.uploadManager.cancelTask(uploadRegistryData.taskId);
				this.progressUpdateLimiter.clear(uploadRegistryData.temporaryFileId);
				delete this.uploadRegistry[uploadRegistryData.temporaryFileId];
				this.tasks = this.tasks.filter(
					(addedTask) => addedTask.taskId !== uploadRegistryData.taskId,
				);
				logger.warn(`${this.constructor.name}.cancelTask`, temporaryFileId);

				if (
					uploadRegistryData.status === FileStatus.progress
					|| uploadRegistryData.uploadStarted === true
				)
				{
					await this.#startNextTask();

					// this check is needed if the canceled task was the last uploaded file
					// and the "Done" event will not be received and, accordingly, there will be no commit
					const registerDataArray = this.#getRegisterDataByMessageId(uploadRegistryData.temporaryMessageId);
					if (registerDataArray.length === 0)
					{
						return true;
					}

					const isAllFilesWait = registerDataArray.every((registerData) => registerData.status === FileStatus.wait);
					if (isAllFilesWait)
					{
						this.#commitFromUploadRegister(uploadRegistryData.temporaryMessageId);
					}
				}

				return true;
			}

			return false;
		}

		#getBatchByFileId(fileId)
		{
			const normalizedFileId = String(fileId);

			return [...this.#liveBatches.values()].find((batch) => (
				batch.sourceFileIds.has(normalizedFileId)
				|| batch.temporaryFileIds.has(normalizedFileId)
			)) ?? null;
		}

		/**
		 * @param {string} ileId
		 * @param {string} fileName
		 * @param {string} previewLocalUrl
		 * @return {Promise}
		 */
		async #uploadPreview({ fileId, fileName, previewLocalUrl })
		{
			if (!previewLocalUrl)
			{
				logger.error(`${this.constructor.name}.uploadPreview: previewLocalUrl is empty`);

				return Promise.resolve();
			}

			const previewName = `preview_${fileName}.jpg`;
			const previewData = await this.getPreviewByLocalUrl(previewLocalUrl);
			const boundary = `immobileFormBoundary${Uuid.getV4()}`;
			const config = {
				headers: {
					'Content-Type': `multipart/form-data; boundary=${boundary}`,
				},
				data: `--${boundary}\r\n`
					+ `Content-Disposition: form-data; name="id"\r\n\r\n${fileId}\r\n`
					+ `--${boundary}\r\n`
					+ `Content-Disposition: form-data; name="previewFile"; filename="${previewName}"\r\n`
					+ `Content-Type: image/jpeg\r\n\r\n${previewData}\r\n\r\n`
					+ `--${boundary}--`,
				binary: true,
				prepareData: false,
			};

			return BX.ajax.runAction(RestMethod.imDiskFilePreviewUpload, config).catch((error) => {
				logger.error(`${this.constructor.name}.uploadPreview: upload request error`, error, config);
			});
		}

		/**
		 * @param {string} localUrl
		 * @return {Promise<string>}
		 */
		async getPreviewByLocalUrl(localUrl)
		{
			const file = await Filesystem.getFile(localUrl);

			return new Promise((resolve, reject) => {
				const reader = new Reader();
				reader.on('loadEnd', (event) => {
					const previewFile = event.result;
					resolve(previewFile);
				});

				reader.on('error', () => {
					reject(new Error(`${this.constructor.name}.uploadPreview.getPreviewByLocalUrl: file read error`));
				});

				reader.readAsBinaryString(file);
			});
		}

		/**
		 * @param {string} temporaryFileId
		 * @returns {boolean}
		 */
		#isFileTranscribable(temporaryFileId)
		{
			if (!Type.isStringFilled(temporaryFileId))
			{
				return false;
			}

			const filesModel = this.store.getters['filesModel/getById'](temporaryFileId);

			return Boolean(filesModel?.isTranscribable);
		}

		/**
		 * @param {string} temporaryFileId
		 * @returns {boolean}
		 */
		#isVoiceNote(temporaryFileId)
		{
			if (!Type.isStringFilled(temporaryFileId))
			{
				return false;
			}

			const filesModel = this.store.getters['filesModel/getById'](temporaryFileId);

			return Boolean(filesModel?.isVoiceNote);
		}

		/**
		 * @param {string} temporaryFileId
		 * @returns {boolean}
		 */
		#isVideoNote(temporaryFileId)
		{
			if (!Type.isStringFilled(temporaryFileId))
			{
				return false;
			}

			const filesModel = this.store.getters['filesModel/getById'](temporaryFileId);

			return Boolean(filesModel?.isVideoNote);
		}

		/**
		 * @param {string} temporaryFileId
		 * @returns {FileParams | null}
		 */
		#prepareFileParams(temporaryFileId)
		{
			const fileParams = {};

			if (this.#isFileTranscribable(temporaryFileId))
			{
				fileParams.is_transcribable = 'Y';
			}

			if (this.#isVoiceNote(temporaryFileId))
			{
				fileParams.is_voice_note = 'Y';
			}

			if (this.#isVideoNote(temporaryFileId))
			{
				fileParams.is_video_note = 'Y';
			}

			return isEmpty(fileParams) ? null : fileParams;
		}
	}

	module.exports = {
		FilesUploadService,
		FilesUploadServiceEvent,
	};
});
