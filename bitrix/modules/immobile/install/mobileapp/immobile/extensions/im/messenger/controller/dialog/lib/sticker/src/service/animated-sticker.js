/**
 * @module im/messenger/controller/dialog/lib/sticker/src/service/animated-sticker
 */
jn.define('im/messenger/controller/dialog/lib/sticker/src/service/animated-sticker', (require, exports, module) => {
	const { Type } = require('type');
	const { media: nativeMedia } = require('native/media') ?? {};
	const { getFile } = require('files/entry');

	const { getLoggerWithContext } = require('im/messenger/lib/logger');

	const {
		AnimatedStickerError,
		ANIMATED_STICKER_CONTAINER,
		ANIMATED_STICKER_PREVIEW_SIDE,
	} = require('im/messenger/controller/dialog/lib/sticker/src/const');
	const { StickerLimits } = require('im/messenger/controller/dialog/lib/sticker/src/utils/limits');
	const { StickerNativeError } = require('im/messenger/controller/dialog/lib/sticker/src/utils/native-error');

	const logger = getLoggerWithContext('dialog--sticker', 'AnimatedStickerPreparer');

	// the codecs the server takes: a file of any other codec is refused there, so it is refused here first
	const SUPPORTED_VIDEO_CODECS = new Set(['vp9']);

	/**
	 * The only format the native layer produces: a webp request does not degrade to png,
	 * it fails with frame_extract_failed and gives no frame at all.
	 */
	const PREVIEW_FORMAT = 'png';

	/**
	 * Sides the preview frame is asked for, in the order they are tried. The native layer takes no
	 * quality of its own to lower and png keeps the alpha channel a sticker cannot go without, so
	 * the side is the only thing left to give up: a frame of a detailed animation outweighs the
	 * upload channel at the widest side, where a smooth one does not, and its area falls by 1.8
	 * and by 4 down the ladder.
	 */
	const PREVIEW_SIDES = [ANIMATED_STICKER_PREVIEW_SIDE, 288, 192];

	/**
	 * @param {*} value
	 * @return {string}
	 */
	function normalize(value)
	{
		return Type.isStringFilled(value) ? value.toLowerCase() : '';
	}

	/**
	 * @param {NativeVideoMetadata} metadata
	 * @return {?AnimatedStickerErrorCode}
	 */
	function resolveMetadataError(metadata)
	{
		if (normalize(metadata?.container) !== ANIMATED_STICKER_CONTAINER)
		{
			return AnimatedStickerError.wrongFileFormat;
		}

		if (!SUPPORTED_VIDEO_CODECS.has(normalize(metadata.videoCodec)))
		{
			return AnimatedStickerError.wrongVideoCodec;
		}

		// the server takes vp9 with an alpha channel alone and refuses a file without one by the codec;
		// an alpha channel the native layer could not tell is left to the server
		if (metadata.hasAlpha === false)
		{
			return AnimatedStickerError.wrongVideoCodec;
		}

		return StickerLimits.areAnimatedExceeded(metadata) ? AnimatedStickerError.fileLimitExceeded : null;
	}

	/**
	 * Whether the video element can be asked to play the file. A file in a container and a codec
	 * this side knows is playable even when it breaks the rules of a sticker: too heavy, too long
	 * or too wide is about the rules, not about the file. Everything the native layer could not
	 * read to the end - unread metadata, a foreign container, an unknown codec, a frame that never
	 * came out - is not worth asking for: there is nothing to play.
	 *
	 * @param {NativeVideoMetadata} metadata
	 * @return {boolean}
	 */
	function isPlayableFile(metadata)
	{
		return normalize(metadata?.container) === ANIMATED_STICKER_CONTAINER
			&& SUPPORTED_VIDEO_CODECS.has(normalize(metadata.videoCodec))
		;
	}

	/**
	 * @param {DeviceFile} file
	 * @param {AnimatedStickerErrorCode} errorCode
	 * @param {boolean} [isPlayable] whether the tile of the refused file can still show it playing
	 * @return {AnimatedStickerPreparation}
	 */
	function reject(file, errorCode, isPlayable = false)
	{
		logger.log('rejected', errorCode, file?.name);

		return { file, frame: null, errorCode, isPlayable };
	}

	/**
	 * Prepares a picked animation for upload: judges the metadata it was recognized by, rejects
	 * what is knowingly unfit and extracts the first frame, which becomes the static form of
	 * the sticker.
	 *
	 * The client check is an early refusal, not a guarantee - the server check stays in place.
	 *
	 * @class AnimatedStickerPreparer
	 */
	class AnimatedStickerPreparer
	{
		#media;
		#readFile;

		/**
		 * @param {AnimatedStickerNativeApi} [nativeApi]
		 */
		constructor(nativeApi = {})
		{
			this.#media = nativeApi.media ?? nativeMedia;
			this.#readFile = nativeApi.readFile ?? getFile;
		}

		/**
		 * @param {DeviceFile} file
		 * @param {NativeVideoMetadata} metadata what the native layer read of the file
		 * @return {Promise<AnimatedStickerPreparation>}
		 */
		async prepare(file, metadata)
		{
			const isPlayable = isPlayableFile(metadata);

			const metadataError = resolveMetadataError(metadata);
			if (metadataError !== null)
			{
				return reject(file, metadataError, isPlayable);
			}

			// metadata alone does not prove the file is playable: a truncated webm passes it
			// and fails only here, so an extracted frame is the only reliable confirmation
			try
			{
				const frame = await this.#extractFrame(file.url);
				if (frame === null)
				{
					// the file itself is whole - every side of the ladder came out, none light
					// enough - so its tile is still shown playing
					return reject(file, AnimatedStickerError.previewFailed, isPlayable);
				}

				return { file, frame, errorCode: null, isPlayable };
			}
			catch (error)
			{
				return reject(file, StickerNativeError.toFrameRefusalCode(error));
			}
		}

		/**
		 * The frame is taken at the widest side its weight allows. No limit of a sticker binds a
		 * preview - the validator of the server does not weigh it - but the upload channel refuses
		 * a task over `maxPreviewFileSize` before a byte of it is sent, so a frame over that weight
		 * is asked for again a step narrower. A narrower step is paid for only by a frame that did
		 * not fit.
		 *
		 * @param {string} uri
		 * @return {Promise<?AnimatedStickerFrame>} null when no side of the ladder fits the channel
		 */
		async #extractFrame(uri)
		{
			for (const side of PREVIEW_SIDES)
			{
				// eslint-disable-next-line no-await-in-loop
				const frame = await this.#extractFrameOfSide(uri, side);

				logger.log('frame extracted', side, frame.type, frame.size);

				if (!StickerLimits.isPreviewExceeded(frame.size))
				{
					return frame;
				}
			}

			return null;
		}

		/**
		 * @param {string} uri
		 * @param {number} side
		 * @return {Promise<AnimatedStickerFrame>}
		 */
		async #extractFrameOfSide(uri, side)
		{
			const frameUri = await this.#media.extractVideoFrame(uri, {
				timeMs: 0,
				format: PREVIEW_FORMAT,
				maxWidth: side,
				maxHeight: side,
			});

			// the actual type comes from getType(): getMimeType() is always null
			const frameFile = await this.#readFile(frameUri);

			return {
				uri: frameUri,
				type: frameFile.getType(),
				size: frameFile.getSize(),
			};
		}
	}

	module.exports = { AnimatedStickerPreparer };
});
