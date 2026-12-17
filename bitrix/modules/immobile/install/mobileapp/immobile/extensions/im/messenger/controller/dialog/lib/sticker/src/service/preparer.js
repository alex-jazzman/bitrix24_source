/**
 * @module im/messenger/controller/dialog/lib/sticker/src/service/preparer
 */
jn.define('im/messenger/controller/dialog/lib/sticker/src/service/preparer', (require, exports, module) => {
	const { PerfPoint } = require('debug/prism');

	const {
		StickerKind,
		MAX_PARALLEL_STICKER_PREPARATIONS,
	} = require('im/messenger/controller/dialog/lib/sticker/src/const');
	const { StickerKindRecognizer } = require('im/messenger/controller/dialog/lib/sticker/src/service/recognizer');
	const {
		AnimatedStickerPreparer,
	} = require('im/messenger/controller/dialog/lib/sticker/src/service/animated-sticker');
	const { ImageStickerPreparer } = require('im/messenger/controller/dialog/lib/sticker/src/service/image-sticker');

	/**
	 * Prepares picked files for upload in two steps: the recognition names the kind of every file,
	 * and the rules of that kind judge it. The rules of one kind are never applied to a file of the
	 * other - a pack takes files of both kinds, and the kind is what decides which rules a file is
	 * held to.
	 *
	 * @class StickerFilePreparer
	 */
	class StickerFilePreparer
	{
		/** @type {StickerKindRecognizer} */
		#recognizer;
		/** @type {AnimatedStickerPreparer} */
		#animatedPreparer;
		/** @type {ImageStickerPreparer} */
		#imagePreparer;

		/**
		 * @param {StickerFilePreparerOptions} [options]
		 */
		constructor({ isAnimationAvailable, recognizer, animatedPreparer, imagePreparer } = {})
		{
			this.#recognizer = recognizer ?? new StickerKindRecognizer({ isAnimationAvailable });
			this.#animatedPreparer = animatedPreparer ?? new AnimatedStickerPreparer();
			this.#imagePreparer = imagePreparer ?? new ImageStickerPreparer();
		}

		/**
		 * Files are prepared in portions: the files of one portion wait for nothing but themselves,
		 * the next portion starts when the previous one is over. A whole pick side by side would ask
		 * the native layer for as many video decodings and temporary frames at once as the pick
		 * brought files.
		 *
		 * @param {Array<DeviceFile>} files
		 * @return {Promise<Array<AnimatedStickerPreparation>>} in the order the files were picked
		 */
		async prepareList(files)
		{
			const point = new PerfPoint('sticker-prepare-files', `${files.length} files`).start();

			try
			{
				const prepared = [];
				for (let offset = 0; offset < files.length; offset += MAX_PARALLEL_STICKER_PREPARATIONS)
				{
					const portion = files.slice(offset, offset + MAX_PARALLEL_STICKER_PREPARATIONS);

					// eslint-disable-next-line no-await-in-loop
					const preparations = await Promise.all(
						portion.map((file, index) => this.prepare(file, point, offset + index)),
					);

					prepared.push(...preparations);
				}

				return prepared;
			}
			finally
			{
				point.end();
			}
		}

		/**
		 * @param {DeviceFile} file
		 * @param {?PerfPoint} [point] measures the phases of this file within the batch
		 * @param {number} [position] tells the sub-points of one file from those of another
		 * @return {Promise<AnimatedStickerPreparation>}
		 */
		async prepare(file, point = null, position = 0)
		{
			const recognitionKey = `recognize-${position}`;

			point?.startPoint(recognitionKey, file.name);
			const { kind, metadata, errorCode } = await this.#recognizer.recognize(file);
			point?.endPoint(recognitionKey, { kind });

			if (kind === StickerKind.animated)
			{
				const frameKey = `extract-frame-${position}`;

				point?.startPoint(frameKey, file.name);
				const preparation = await this.#animatedPreparer.prepare(file, metadata);
				point?.endPoint(frameKey, { errorCode: preparation.errorCode });

				return { ...preparation, isAnimated: true };
			}

			if (kind === StickerKind.image)
			{
				return { ...this.#imagePreparer.prepare(file), isAnimated: false };
			}

			// a file of no kind is shown as it was picked: the tile draws the file itself and
			// wears the reason the recognition refused it
			return { file, frame: null, errorCode, isPlayable: false, isAnimated: false };
		}
	}

	module.exports = { StickerFilePreparer };
});
