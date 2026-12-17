/**
 * @module im/messenger/controller/dialog/lib/sticker/src/service/upload-queue
 */
jn.define('im/messenger/controller/dialog/lib/sticker/src/service/upload-queue', (require, exports, module) => {
	const { Type } = require('type');
	const { PerfPoint } = require('debug/prism');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const {
		StickerUploadService,
		StickerUploadKind,
		UploaderEvents,
	} = require('im/messenger/provider/services/upload/sticker');

	const { UploadStatus } = require('im/messenger/controller/dialog/lib/sticker/src/const');

	const logger = getLoggerWithContext('dialog--sticker', 'StickerUploadQueue');

	/**
	 * @class StickerUploadQueue
	 */
	class StickerUploadQueue
	{
		/** @type {Array<Array<UploadingStickerData>>} */
		#chunkUploadQueue = [];
		/** @type {Map<string, UploadingStickerData>} */
		#currentChunk = new Map();
		/** @type {Map<string, UploadingStickerData>} */
		#errorCollection = new Map();
		/**
		 * Stickers whose files are up and waiting for the pack. The uploader keeps their files
		 * for the form until the form answers for them: the files a save took to the pack are
		 * released, and the rest - taken off the form, or still on a form that closes without
		 * saving - are dropped from the server.
		 *
		 * @type {Set<string>}
		 */
		#uploadedStickerIds = new Set();
		/**
		 * Stickers whose files a save took to the server, with whether the form still holds a tile
		 * for each of them. The server answers for their files from here on: until it does, nothing
		 * on this side drops them - not a form that closes, not a tile taken off - or the pack could
		 * be written over files that are gone. What the save did not take comes back through
		 * takeBackStickers(), what it took is let go of through releaseStickers().
		 *
		 * @type {Map<string, boolean>}
		 */
		#lentStickerIds = new Map();
		/** @type {StickerUploadService} */
		#uploader;
		/** @type {?PerfPoint} measures the chunk being uploaded, a sub-point per sticker of it */
		#chunkPoint = null;
		#destroyed = false;

		/**
		 * @param {(stickerId: string, percent: number) => void} onUploadProgress
		 * @param {(stickerId: string, serverFileId: string) => void} onUploadComplete
		 * @param {(stickerId: string, error: {code: string, message: string}) => void} onUploadError
		 * @param {StickerUploadService} [uploader]
		 */
		constructor({
			onUploadProgress,
			onUploadComplete,
			onUploadError,
			uploader,
		})
		{
			this.onUploadProgress = onUploadProgress;
			this.onUploadComplete = onUploadComplete;
			this.onUploadError = onUploadError;
			this.#uploader = uploader ?? StickerUploadService.getInstance();

			this.#setupUploadHandlers();
		}

		/**
		 * @param {Array<UploadingStickerData>} stickers
		 */
		uploadStickers(stickers)
		{
			if (this.#destroyed)
			{
				return;
			}

			this.#addStickersToQueue(stickers);
		}

		/**
		 * @param {Array<UploadingStickerData>} uploadStickersData
		 */
		#addStickersToQueue(uploadStickersData)
		{
			if (this.#currentChunk.size === 0)
			{
				this.#startUploadChunk(uploadStickersData);
			}
			else
			{
				this.#chunkUploadQueue.push(uploadStickersData);
			}
		}

		/**
		 * A sticker taken off the form takes its uploads with it: a task nobody waits for still
		 * reports back, and the form has no tile left to write the answer into.
		 *
		 * @param {string} stickerId
		 */
		cancelSticker(stickerId)
		{
			this.#errorCollection.delete(stickerId);
			this.#uploadedStickerIds.delete(stickerId);
			this.#forgetQueuedSticker(stickerId);

			// a file lent to a save is dropped when the save gives it back, not now
			if (this.#lentStickerIds.has(stickerId))
			{
				this.#lentStickerIds.set(stickerId, false);
			}
			else
			{
				this.#retireUpload(stickerId);
			}

			if (!this.#currentChunk.delete(stickerId))
			{
				return;
			}

			if (this.#isCurrentChunkComplete())
			{
				this.#processNextChunk();
			}
		}

		/**
		 * The files of these stickers went to the server with a save, and the server answered for
		 * every one of them: the pack holds the ones it took, and the ones it refused were dropped
		 * with the refusal. Nothing of them is the business of the form any more, so the uploader
		 * lets them go without dropping them.
		 *
		 * @param {Array<string>} stickerIds
		 */
		releaseStickers(stickerIds)
		{
			stickerIds
				.filter((stickerId) => (
					this.#uploadedStickerIds.delete(stickerId) || this.#lentStickerIds.delete(stickerId)
				))
				.forEach((stickerId) => this.#uploader.forgetSticker(stickerId))
			;
		}

		/**
		 * A save takes the files of these stickers to the server, and the server answers for them
		 * from here on. Only a file that is up can be lent: a save sends no other.
		 *
		 * @param {Array<string>} stickerIds
		 */
		lendStickers(stickerIds)
		{
			stickerIds
				.filter((stickerId) => this.#uploadedStickerIds.delete(stickerId))
				.forEach((stickerId) => this.#lentStickerIds.set(stickerId, true))
			;
		}

		/**
		 * The save did not take the files of these stickers, so they are the form's again, waiting
		 * for the next press. A file the form has no place for any more - its tile taken off while
		 * the save was out, the form itself gone - is dropped now, at the first moment it is safe to.
		 *
		 * @param {Array<string>} stickerIds
		 */
		takeBackStickers(stickerIds)
		{
			stickerIds
				.filter((stickerId) => this.#lentStickerIds.has(stickerId))
				.forEach((stickerId) => {
					const isHeldByForm = this.#lentStickerIds.get(stickerId);
					this.#lentStickerIds.delete(stickerId);

					if (isHeldByForm)
					{
						this.#uploadedStickerIds.add(stickerId);
					}
					else
					{
						this.#uploader.cancelSticker(stickerId);
					}
				})
			;
		}

		/**
		 * Takes the files of a sticker off the uploader and closes the measurement of them. A task
		 * left running answers nobody: it is the tile of the form that its answer is written into.
		 *
		 * @param {string} stickerId
		 */
		#retireUpload(stickerId)
		{
			this.#uploader.cancelSticker(stickerId);
			this.#chunkPoint?.endPoint(stickerId, { status: 'cancelled' });
		}

		/**
		 * @param {string} stickerId
		 */
		#forgetQueuedSticker(stickerId)
		{
			this.#chunkUploadQueue = this.#chunkUploadQueue
				.map((chunk) => chunk.filter((sticker) => sticker.stickerId !== stickerId))
				.filter((chunk) => chunk.length > 0)
			;
		}

		uploadErrorSticker(stickerId)
		{
			if (this.#destroyed)
			{
				return;
			}

			const uploadData = this.#errorCollection.get(stickerId);
			if (!uploadData)
			{
				logger.warn('uploadErrorSticker: no refused sticker to retry', stickerId);

				return;
			}

			this.#errorCollection.delete(stickerId);
			const wasInCurrentChunk = this.#currentChunk.delete(stickerId);

			// a sticker sent again leaves the failed state at once rather than when its turn comes:
			// waiting in the queue it is still a file the pack waits for, and the form reads that
			// state to decide whether it may be saved
			this.#resetUploadState(uploadData);

			if (wasInCurrentChunk)
			{
				this.#chunkUploadQueue.push([uploadData]);
				if (this.#isCurrentChunkComplete())
				{
					this.#processNextChunk();
				}

				return;
			}

			this.#addStickersToQueue([uploadData]);
		}

		subscribeUploaderEvents()
		{
			this.#uploader.on(UploaderEvents.progress, this.uploadProgressHandler);
			this.#uploader.on(UploaderEvents.complete, this.uploadCompleteHandler);
			this.#uploader.on(UploaderEvents.error, this.uploadErrorHandler);
		}

		unsubscribeUploaderEvents()
		{
			this.#uploader.off(UploaderEvents.progress, this.uploadProgressHandler);
			this.#uploader.off(UploaderEvents.complete, this.uploadCompleteHandler);
			this.#uploader.off(UploaderEvents.error, this.uploadErrorHandler);
		}

		/**
		 * The form the queue belongs to is gone. The uploader is one for the whole app, so the files
		 * still in flight would go up for tiles that no longer exist, and the chunks behind them have
		 * nobody left to be uploaded for. The events go first: what is taken off answers nobody then.
		 * The files that are up and were not released by a save belong to no pack: a form closed
		 * without saving leaves them on the server for nobody, so they are dropped with the rest.
		 * The files a save is still out with are the server's until it answers: dropped now, they
		 * could be gone by the time the pack is written over them, so they wait for the answer.
		 */
		destroy()
		{
			this.#destroyed = true;
			this.unsubscribeUploaderEvents();

			this.#chunkUploadQueue = [];
			[...this.#currentChunk.values()]
				.filter((sticker) => sticker.status === UploadStatus.progress)
				.forEach((sticker) => this.#retireUpload(sticker.stickerId))
			;
			this.#retireCurrentChunk();

			this.#uploadedStickerIds.forEach((stickerId) => this.#uploader.cancelSticker(stickerId));
			this.#uploadedStickerIds.clear();
			this.#lentStickerIds.forEach((isHeldByForm, stickerId) => this.#lentStickerIds.set(stickerId, false));
		}

		#setupUploadHandlers()
		{
			this.uploadProgressHandler = (data) => {
				const { stickerId, kind, percent } = data;

				// one sticker is one tile: the frame would drag its progress back and forth
				if (kind === StickerUploadKind.preview)
				{
					return;
				}

				logger.log('uploadProgressHandler', data);
				this.onUploadProgress?.(stickerId, percent);
			};

			this.uploadCompleteHandler = (data) => {
				const { stickerId, kind, serverFileId } = data;

				const sticker = this.#getUploadingSticker(stickerId);
				if (!sticker)
				{
					return;
				}

				if (kind === StickerUploadKind.preview)
				{
					sticker.previewServerFileId = serverFileId;
				}
				else
				{
					sticker.serverFileId = serverFileId;
				}

				logger.info('uploadCompleteHandler', data);
				if (!this.#isStickerUploaded(sticker))
				{
					return;
				}

				sticker.status = UploadStatus.complete;
				this.#uploadedStickerIds.add(stickerId);
				this.#chunkPoint?.endPoint(stickerId, { status: UploadStatus.complete });
				this.onUploadComplete?.(stickerId, sticker.serverFileId);

				if (this.#isCurrentChunkComplete())
				{
					this.#processNextChunk();
				}
			};

			this.uploadErrorHandler = (data) => {
				const { stickerId, errors } = data;

				const sticker = this.#getUploadingSticker(stickerId);
				if (!sticker)
				{
					return;
				}

				// without its frame the sticker is refused by the server anyway, and half a pair in
				// a set is exactly the sticker a user cannot see: the half that is up is dropped too
				this.#uploader.cancelSticker(stickerId);
				this.#failSticker(sticker, this.#chunkPoint);

				logger.error('uploadErrorHandler', data);
				this.onUploadError?.(stickerId, Type.isArray(errors) ? errors[0] : errors);

				if (this.#isCurrentChunkComplete())
				{
					this.#processNextChunk();
				}
			};
		}

		/**
		 * @param {Array<UploadingStickerData>} chunk
		 */
		#startUploadChunk(chunk)
		{
			chunk.forEach((sticker) => this.#resetUploadState(sticker));

			const chunkStickers = new Map(chunk.map((item) => [item.stickerId, item]));
			const chunkPoint = new PerfPoint('sticker-upload-chunk', `${chunk.length} stickers`).start();

			this.#currentChunk = chunkStickers;
			this.#chunkPoint = chunkPoint;

			chunkPoint.startPoint('create-tasks');
			chunk.forEach((sticker) => chunkPoint.startPoint(sticker.stickerId, sticker.name));

			this.#uploader.uploadStickers(chunk)
				.then(() => {
					// the sub-point of its own chunk: the queue may be running another one by now
					chunkPoint.endPoint('create-tasks');
				})
				.catch((error) => {
					logger.error('uploadStickers error', error);
					this.#handleUploadError(chunkStickers, chunkPoint, error);
				})
			;
		}

		/**
		 * A chunk whose tasks were never created answers for itself alone: while its files were
		 * being read, the queue could have let it go and taken another chunk in its place.
		 *
		 * @param {Map<string, UploadingStickerData>} chunkStickers
		 * @param {PerfPoint} chunkPoint
		 * @param {{code: string, message: string}} error
		 */
		#handleUploadError(chunkStickers, chunkPoint, error)
		{
			chunkPoint.endPoint('create-tasks', { error: error?.message });

			[...chunkStickers.values()]
				.filter((sticker) => sticker.status === UploadStatus.progress)
				.forEach((sticker) => {
					// a chunk that never started keeps no pair of files in flight
					this.#uploader.cancelSticker(sticker.stickerId);
					this.#failSticker(sticker, chunkPoint);
					this.onUploadError?.(sticker.stickerId, error);
				})
			;

			if (this.#currentChunk === chunkStickers)
			{
				this.#processNextChunk();

				return;
			}

			chunkPoint.end();
		}

		#processNextChunk()
		{
			this.#retireCurrentChunk();

			if (this.#chunkUploadQueue.length > 0)
			{
				const chunk = this.#chunkUploadQueue.shift();
				this.#startUploadChunk(chunk);
			}
		}

		/**
		 * Closes the measurement of the chunk that has just ended and leaves the queue idle.
		 * The map is replaced rather than cleared: the chunk being let go is still the one its
		 * own task creation reports about, and it must not be taken for the chunk running next.
		 */
		#retireCurrentChunk()
		{
			// a chunk let go while its tasks were still being created ends the sub-point here
			this.#chunkPoint?.endPoint('create-tasks', { status: 'cancelled' });
			this.#chunkPoint?.end();
			this.#chunkPoint = null;
			this.#currentChunk = new Map();
		}

		/**
		 * A retried sticker starts from scratch: an id left from the failed attempt
		 * would make a half-uploaded pair look ready.
		 *
		 * @param {UploadingStickerData} sticker
		 */
		#resetUploadState(sticker)
		{
			Object.assign(sticker, {
				status: UploadStatus.progress,
				serverFileId: null,
				previewServerFileId: null,
			});
		}

		/**
		 * @param {UploadingStickerData} sticker
		 * @param {?PerfPoint} chunkPoint the measurement of the chunk the sticker belongs to
		 */
		#failSticker(sticker, chunkPoint)
		{
			chunkPoint?.endPoint(sticker.stickerId, { status: UploadStatus.error });

			Object.assign(sticker, {
				status: UploadStatus.error,
				serverFileId: null,
				previewServerFileId: null,
			});

			this.#errorCollection.set(sticker.stickerId, sticker);
		}

		/**
		 * An event of the second task of an already settled sticker changes nothing.
		 *
		 * @param {string} stickerId
		 * @return {?UploadingStickerData}
		 */
		#getUploadingSticker(stickerId)
		{
			const sticker = this.#currentChunk.get(stickerId);
			if (!sticker || sticker.status !== UploadStatus.progress)
			{
				logger.warn('sticker is not being uploaded', stickerId);

				return null;
			}

			return sticker;
		}

		/**
		 * An animated sticker is uploaded as a whole only: its frame is what a set,
		 * a quote and a message show instead of the video.
		 *
		 * @param {UploadingStickerData} sticker
		 * @return {boolean}
		 */
		#isStickerUploaded(sticker)
		{
			if (Type.isNil(sticker.serverFileId))
			{
				return false;
			}

			return Type.isNil(sticker.previewLocalUrl) || !Type.isNil(sticker.previewServerFileId);
		}

		#isCurrentChunkComplete()
		{
			return [...this.#currentChunk.values()].every((item) => item.status !== UploadStatus.progress);
		}
	}

	module.exports = { StickerUploadQueue };
});
