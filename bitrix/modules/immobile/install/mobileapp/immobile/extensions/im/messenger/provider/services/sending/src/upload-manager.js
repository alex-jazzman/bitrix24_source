/**
 * @module im/messenger/provider/services/sending/upload-manager
 */
jn.define('im/messenger/provider/services/sending/upload-manager', (require, exports, module) => {
	/* global include, MediaConverter */
	include('MediaConverter');

	const { Type } = require('type');
	const { Filesystem } = require('native/filesystem');
	const { UploaderClient } = require('uploader/client');
	const {
		FileType,
		ComponentCode,
		UploaderClientEvent,
	} = require('im/messenger/const');
	const { UploadTask } = require('im/messenger/provider/services/sending/upload-task');

	const UploaderManagerEvent = Object.freeze({
		start: 'start',
		processingProgress: 'processingProgress',
		done: 'done',
		progress: 'progress',
		error: 'error',
	});

	// a photo is downscaled only when both of its sides exceed this
	const RESIZE_LIMIT = 1080;

	// box and quality of the downscale, today's values
	const RESIZE_PARAMS = Object.freeze({
		height: 1080,
		width: 1920,
		quality: 80,
	});

	/**
	 * The only rule of the client-side downscale (ALG-02). A file of the Disk is never touched, the
	 * flag of sending without compression turns the downscale off, video is always downscaled and a
	 * photo only when both of its sides exceed the box.
	 *
	 * A video note keeps its original only where the caller asks for it: the two upload paths treat
	 * it differently, and each keeps its own behaviour.
	 *
	 * The type is taken from the file system and not from the object of the media library: that is
	 * the value the task is built on.
	 *
	 * @param {{
	 *  deviceFile: DeviceFile,
	 *  mimeType: string,
	 *  sendWithoutCompression: boolean,
	 *  keepVideoNote?: boolean,
	 * }} params
	 * @return {boolean}
	 */
	const resolveResize = ({ deviceFile, mimeType, sendWithoutCompression, keepVideoNote = false }) => {
		if (Type.isPlainObject(deviceFile?.dataAttributes))
		{
			return false;
		}

		if (sendWithoutCompression === true)
		{
			return false;
		}

		if (keepVideoNote === true && Boolean(deviceFile?.isVideoNote))
		{
			return false;
		}

		const fileType = String(mimeType).split('/')[0];

		if (fileType === FileType.video)
		{
			return true;
		}

		if (fileType === FileType.image)
		{
			return deviceFile?.height > RESIZE_LIMIT && deviceFile?.width > RESIZE_LIMIT;
		}

		return false;
	};

	/**
	 * @class UploadManager
	 */
	class UploadManager
	{
		constructor(componentName = ComponentCode.imMessenger)
		{
			this.client = new UploaderClient(componentName);
			this.eventEmitter = new JNEventEmitter();
			this.onFileUploadStart = this.fileUploadStartHandler.bind(this);
			this.onFileProcessingProgress = this.fileProcessingProgressHandler.bind(this);
			this.onFileUploadDone = this.fileUploadDoneHandler.bind(this);
			this.onFileUploadProgress = this.fileUploadProgressHandler.bind(this);
			this.onFileUploadError = this.fileUploadErrorHandler.bind(this);

			this.subscribeClientEvents();
		}

		subscribeClientEvents()
		{
			this.client
				.on(UploaderClientEvent.start, this.onFileUploadStart)
				.on(UploaderClientEvent.processingProgress, this.onFileProcessingProgress)
				.on(UploaderClientEvent.done, this.onFileUploadDone)
				.on(UploaderClientEvent.progress, this.onFileUploadProgress)
				.on(UploaderClientEvent.error, this.onFileUploadError)
			;
		}

		fileUploadStartHandler(id, data)
		{
			this.eventEmitter.emit(UploaderManagerEvent.start, [id, data]);
		}

		fileProcessingProgressHandler(id, data)
		{
			this.eventEmitter.emit(UploaderManagerEvent.processingProgress, [id, data]);
		}

		fileUploadProgressHandler(id, data)
		{
			this.eventEmitter.emit(UploaderManagerEvent.progress, [id, data]);
		}

		fileUploadDoneHandler(id, data)
		{
			this.eventEmitter.emit(UploaderManagerEvent.done, [id, data]);
		}

		fileUploadErrorHandler(id, data)
		{
			this.eventEmitter.emit(UploaderManagerEvent.error, [id, data]);
		}

		/**
		 * @param {UploadingMessageWithFile} messageWithFile
		 * @returns {Promise<{file: (*&{path, extension, size, name, start, end, type}), taskId}>}
		 */
		async addUploadTaskByMessage(messageWithFile)
		{
			const {
				dialogId,
				temporaryMessageId,
				temporaryFileId,
				deviceFile,
				diskFolderId,
				asFile,
			} = messageWithFile;

			let deviceFileUrl = deviceFile.url;
			const isiCloudFile = (
				deviceFile.url.startsWith('icloudvideo://')
				|| deviceFile.url.startsWith('icloudimage://')
			);

			if (
				Application.getPlatform() === 'ios'
				&& isiCloudFile
				&& Type.isFunction(MediaConverter.getUrliCloudFile)
			)
			{
				const iCloudFile = await MediaConverter.getUrliCloudFile(deviceFile.url);
				deviceFileUrl = iCloudFile.url;
			}

			const fileInfo = await Filesystem.getFile(deviceFileUrl);

			const shouldResize = resolveResize({
				deviceFile,
				mimeType: fileInfo.type,
				sendWithoutCompression: asFile === true,
			});

			const taskOptions = {
				taskId: temporaryFileId,
				resize: shouldResize ? { ...RESIZE_PARAMS } : false,
				type: fileInfo.type,
				mimeType: fileInfo.type,
				folderId: diskFolderId,
				name: fileInfo.name,
				url: deviceFile.url,
				params: {
					dialogId,
					temporaryMessageId,
				},
			};

			const task = new UploadTask(taskOptions);
			this.client.addTask(task);

			return {
				taskId: temporaryFileId,
				file: {
					...deviceFile,
					name: fileInfo.name,
					size: fileInfo.size,
					extension: fileInfo.extension,
					path: fileInfo.path,
					type: fileInfo.type,
					start: fileInfo.start,
					end: fileInfo.end,
				},
			};
		}

		/**
		 * @desc Returns prepare file data and done task
		 * @param {Object} file
		 * @return {object} {fileData: object, task: UploadTask}
		 */
		async getFileDataAndTask(file)
		{
			const {
				dialogId,
				temporaryMessageId,
				temporaryFileId,
				deviceFile,
				diskFolderId,
				asFile,
			} = file;

			let deviceFileUrl = deviceFile.url;
			const isiCloudFile = (
				deviceFile.url.startsWith('icloudvideo://')
				|| deviceFile.url.startsWith('icloudimage://')
			);

			if (
				Application.getPlatform() === 'ios'
				&& isiCloudFile
				&& Type.isFunction(MediaConverter.getUrliCloudFile)
			)
			{
				const iCloudFile = await MediaConverter.getUrliCloudFile(deviceFile.url);
				deviceFileUrl = iCloudFile.url;
			}

			const fileInfo = await Filesystem.getFile(deviceFileUrl);

			const shouldResize = resolveResize({
				deviceFile,
				mimeType: fileInfo.type,
				sendWithoutCompression: asFile === true,
				keepVideoNote: true,
			});

			const taskOptions = {
				taskId: temporaryFileId,
				resize: shouldResize ? { ...RESIZE_PARAMS } : false,
				type: fileInfo.type,
				mimeType: fileInfo.type,
				folderId: diskFolderId,
				name: fileInfo.name,
				url: deviceFile.url,
				params: {
					dialogId,
					temporaryMessageId,
					isTranscribable: Boolean(deviceFile.isTranscribable),
					isVoiceNote: Boolean(deviceFile.isVoiceNote),
					isVideoNote: Boolean(deviceFile.isVideoNote),
				},
			};

			const task = new UploadTask(taskOptions);

			return {
				fileData: {
					taskId: temporaryFileId,
					file: {
						...deviceFile,
						name: fileInfo.name,
						size: fileInfo.size,
						extension: fileInfo.extension,
						path: fileInfo.path,
						type: fileInfo.type,
						start: fileInfo.start,
						end: fileInfo.end,
					},
				},
				task,
			};
		}

		cancelTask(id)
		{
			this.client.cancelTask(id);
		}

		on(eventName, eventHandler)
		{
			this.eventEmitter.on(eventName, eventHandler);

			return this;
		}

		once(eventName, eventHandler)
		{
			this.eventEmitter.once(eventName, eventHandler);

			return this;
		}

		off(eventName, eventHandler)
		{
			this.eventEmitter.off(eventName, eventHandler);

			return this;
		}
	}

	module.exports = {
		UploadManager,
		UploaderManagerEvent,
		resolveResize,
	};
});
