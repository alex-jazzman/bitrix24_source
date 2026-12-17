/**
 * @module im/messenger/provider/services/upload/sticker
 */
jn.define('im/messenger/provider/services/upload/sticker', (require, exports, module) => {
	const { Type } = require('type');
	const { Filesystem } = require('native/filesystem');

	const { Uuid } = require('utils/uuid');
	const { UploaderClient } = require('uploader/client');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const { runAction } = require('im/messenger/lib/rest');

	const {
		StickerUploadTask,
		STICKER_UPLOAD_CONTROLLER,
	} = require('im/messenger/provider/services/upload/sticker/task');

	const logger = getLoggerWithContext('provider--upload', 'StickerUploadService');

	/** The action the server drops an upload by: the same one the web form asks for a refused file */
	const REMOVE_UPLOADS_ACTION = 'ui.fileuploader.remove';

	const UploaderEvents = {
		progress: 'progress',
		complete: 'complete',
		error: 'error',
	};

	/**
	 * Place of an uploader task in a sticker: an animated sticker is uploaded as a pair
	 * of files, and the stickerId alone does not tell them apart.
	 */
	const StickerUploadKind = {
		file: 'file',
		preview: 'preview',
	};

	/**
	 * A file the native side would not give the service is a file that could not be read, and the
	 * form tells such a file by the very phrase the server refusal of an unreadable one is told with.
	 */
	const UNREAD_FILE_ERROR_CODE = 'BROKEN_FILE';

	/**
	 * @class StickerUploadService
	 */
	class StickerUploadService
	{
		static #instance;

		/**
		 * Tasks of a sticker by its id. An empty set is a booking made before the files are read:
		 * until the tasks exist, the booking is the only thing a cancel can take away.
		 *
		 * @type {Map<string, Set<string>>}
		 */
		#taskIdsByStickerId = new Map();

		/**
		 * Server ids of the files of a sticker that reached the server, by the id of the sticker. A
		 * half of a pair is kept from the moment it is up until the sticker is settled: taken off
		 * the form or refused, its files are dropped from the server by these ids, and saved into
		 * a pack, they are let go of - the pack holds them from then on.
		 *
		 * @type {Map<string, Set<string>>}
		 */
		#uploadedFileIdsByStickerId = new Map();
		#readFile;
		#removeFiles;

		/**
		 * @return {StickerUploadService}
		 */
		static getInstance()
		{
			this.#instance = this.#instance ?? new StickerUploadService();

			return this.#instance;
		}

		/**
		 * @param {{
		 *     uploaderClient?: UploaderClient,
		 *     readFile?: (url: string) => Promise<{ type: string, name: string }>,
		 *     removeFiles?: (fileIds: Array<string>) => Promise<void>,
		 * }} [options]
		 */
		constructor({ uploaderClient, readFile, removeFiles } = {})
		{
			this.uploaderClient = uploaderClient ?? new UploaderClient();
			this.emitter = new JNEventEmitter();
			this.#readFile = readFile ?? ((url) => Filesystem.getFile(url));
			this.#removeFiles = removeFiles ?? ((fileIds) => StickerUploadService.removeUploads(fileIds));

			this.#subscribeClientEvents();
		}

		/**
		 * Asks the server to drop uploads that never reached a pack. The client of the uploader
		 * knows no way to drop a file, so the server is asked directly, by the action the web
		 * form drops a refused file with; the ids are the signed tokens the uploads came back
		 * with, and the controller is the one the files went up through.
		 *
		 * @param {Array<string>} fileIds
		 * @return {Promise<void>}
		 */
		static removeUploads(fileIds)
		{
			return runAction(REMOVE_UPLOADS_ACTION, {
				data: { fileIds, controller: STICKER_UPLOAD_CONTROLLER },
			});
		}

		/**
		 * @param {Array<UploadingStickerData>} stickers
		 * @return {Promise<void>}
		 */
		async uploadStickers(stickers)
		{
			// the whole batch is booked before the first file is read: every file costs a trip to
			// the native side, and a sticker taken off the form in that window must not start
			stickers.forEach((sticker) => this.#bookSticker(sticker.stickerId));

			const unreadStickers = [];

			for (const sticker of stickers)
			{
				if (!this.#isBooked(sticker.stickerId))
				{
					continue;
				}

				try
				{
					// both files of a sticker are read before either task starts: a lone half
					// of a pair in flight is of no use to the server
					const taskOptionsList = await this.#createStickerTasks(sticker);

					this.#addTasks(sticker.stickerId, taskOptionsList);
				}
				catch (error)
				{
					// a file the native side would not give answers for itself alone: the stickers
					// already uploading go on, and the ones behind it still get their turn
					unreadStickers.push({ stickerId: sticker.stickerId, error });
				}
			}

			// the refusals wait for the batch: told mid-loop, one of them could leave the batch
			// looking finished while the stickers behind it are still being read
			unreadStickers.forEach(({ stickerId, error }) => this.#refuseUnreadSticker(stickerId, error));
		}

		/**
		 * Answers for a sticker whose files never reached the uploader. What the sticker did manage
		 * to start goes with it: half a pair in flight is of no use to the server either way.
		 *
		 * @param {string} stickerId
		 * @param {Error} error
		 */
		#refuseUnreadSticker(stickerId, error)
		{
			this.cancelSticker(stickerId);

			this.emit(UploaderEvents.error, {
				stickerId,
				kind: StickerUploadKind.file,
				errors: [{ code: UNREAD_FILE_ERROR_CODE, message: error?.message ?? '' }],
			});
		}

		/**
		 * Takes the sticker off the uploader: stops the tasks that are already running, drops the
		 * booking of the ones still being created, so that they never start, and drops from the
		 * server the files of the sticker that are already up - half a pair the server holds for
		 * nobody would otherwise stay there until its time runs out.
		 *
		 * @param {string} stickerId
		 */
		cancelSticker(stickerId)
		{
			const taskIds = this.#taskIdsByStickerId.get(stickerId);
			if (taskIds)
			{
				taskIds.forEach((taskId) => this.uploaderClient.cancelTask(taskId));
				this.#taskIdsByStickerId.delete(stickerId);
			}

			this.#dropUploaded(stickerId);
		}

		/**
		 * Lets go of the files of a sticker without dropping them: they became the files of a pack,
		 * and the pack answers for them from now on.
		 *
		 * @param {string} stickerId
		 */
		forgetSticker(stickerId)
		{
			this.#uploadedFileIdsByStickerId.delete(stickerId);
		}

		/**
		 * @param {string} stickerId
		 */
		#dropUploaded(stickerId)
		{
			const fileIds = this.#uploadedFileIdsByStickerId.get(stickerId);
			this.#uploadedFileIdsByStickerId.delete(stickerId);
			if (!fileIds || fileIds.size === 0)
			{
				return;
			}

			// nobody waits for the answer: a file the server would not drop runs out of its time on its own
			Promise.resolve(this.#removeFiles([...fileIds]))
				.catch((error) => logger.error('dropUploaded: the server did not drop the files', stickerId, error));
		}

		/**
		 * @param {string} stickerId
		 * @param {string} serverFileId
		 */
		#rememberUploaded(stickerId, serverFileId)
		{
			if (!Type.isStringFilled(serverFileId))
			{
				return;
			}

			const fileIds = this.#uploadedFileIdsByStickerId.get(stickerId) ?? new Set();
			fileIds.add(serverFileId);
			this.#uploadedFileIdsByStickerId.set(stickerId, fileIds);
		}

		on(event, handler)
		{
			this.emitter.on(event, handler);
		}

		emit(event, data)
		{
			this.emitter.emit(event, [data]);
		}

		off(event, handler)
		{
			this.emitter.off(event, handler);
		}

		/**
		 * @param {UploadingStickerData} sticker
		 * @return {Promise<Array<StickerUploadTaskOptions>>}
		 */
		async #createStickerTasks(sticker)
		{
			const fileTask = await this.#createTaskOptions({
				stickerId: sticker.stickerId,
				kind: StickerUploadKind.file,
				url: sticker.localUrl,
			});

			if (!Type.isStringFilled(sticker.previewLocalUrl))
			{
				return [fileTask];
			}

			const previewTask = await this.#createTaskOptions({
				stickerId: sticker.stickerId,
				kind: StickerUploadKind.preview,
				url: sticker.previewLocalUrl,
			});

			return [fileTask, previewTask];
		}

		/**
		 * @param {{ stickerId: string, kind: string, url: string }} params
		 * @return {Promise<StickerUploadTaskOptions>}
		 */
		async #createTaskOptions({ stickerId, kind, url })
		{
			const fileInfo = await this.#readFile(url);

			return {
				taskId: Uuid.getV4(),
				type: fileInfo.type,
				mimeType: fileInfo.type,
				name: fileInfo.name,
				url,
				params: {
					stickerId,
					kind,
				},
			};
		}

		/**
		 * A repeated upload of the same sticker books it anew: the pair of the previous attempt
		 * is settled by then, and its tasks are cancelled by the one who refused it.
		 *
		 * @param {string} stickerId
		 */
		#bookSticker(stickerId)
		{
			this.#taskIdsByStickerId.set(stickerId, new Set());
		}

		/**
		 * @param {string} stickerId
		 * @return {boolean}
		 */
		#isBooked(stickerId)
		{
			return this.#taskIdsByStickerId.has(stickerId);
		}

		/**
		 * The pair of a sticker reaches the uploader as a whole: a booking gone while the files
		 * were being read means the sticker left the form, frame and all.
		 *
		 * @param {string} stickerId
		 * @param {Array<StickerUploadTaskOptions>} taskOptionsList
		 */
		#addTasks(stickerId, taskOptionsList)
		{
			const taskIds = this.#taskIdsByStickerId.get(stickerId);
			if (!taskIds)
			{
				return;
			}

			taskOptionsList.forEach((taskOptions) => {
				// addTask prefixes taskId of the task itself, while cancelTask expects it unprefixed
				taskIds.add(taskOptions.taskId);
				this.uploaderClient.addTask(new StickerUploadTask(taskOptions));
			});
		}

		/**
		 * Takes a task out of the attempt the sticker is on, and says whether it belonged to it at all.
		 * A task cancelled or refused earlier still answers the uploader once, and by then the same
		 * sticker may be uploading anew: such an answer is about no attempt of this sticker any more.
		 *
		 * @param {string} stickerId
		 * @param {string} taskId
		 * @return {boolean} whether the task is one of the current attempt of the sticker
		 */
		#forgetTask(stickerId, taskId)
		{
			const taskIds = this.#taskIdsByStickerId.get(stickerId);
			if (!taskIds?.has(taskId))
			{
				return false;
			}

			taskIds.delete(taskId);
			if (taskIds.size === 0)
			{
				this.#taskIdsByStickerId.delete(stickerId);
			}

			return true;
		}

		/**
		 * @param {string} stickerId
		 * @param {string} taskId
		 * @return {boolean} whether the task is one of the current attempt of the sticker
		 */
		#ownsTask(stickerId, taskId)
		{
			return this.#taskIdsByStickerId.get(stickerId)?.has(taskId) === true;
		}

		#subscribeClientEvents()
		{
			// only the tasks of the attempt a sticker is on now speak for it: the uploader answers a
			// cancelled task of its own accord, and by then the sticker may already be uploading anew
			this.uploaderClient.on('progress', (taskId, data) => {
				const { percent, file } = data;
				if (!this.#ownsTask(file.params.stickerId, taskId))
				{
					return;
				}

				this.emit(UploaderEvents.progress, { ...file.params, percent });
			});

			this.uploaderClient.on('done', (taskId, data) => {
				const { file, result } = data;
				if (!this.#forgetTask(file.params.stickerId, taskId))
				{
					return;
				}

				const serverFileId = result.data.file.serverFileId;
				this.#rememberUploaded(file.params.stickerId, serverFileId);

				this.emit(UploaderEvents.complete, { ...file.params, serverFileId });
			});

			this.uploaderClient.on('error', (taskId, data) => {
				const { file, error } = data;
				if (!this.#forgetTask(file.params.stickerId, taskId))
				{
					return;
				}

				this.emit(UploaderEvents.error, { ...file.params, errors: error.errors });
			});
		}
	}

	module.exports = { StickerUploadService, UploaderEvents, StickerUploadKind };
});
