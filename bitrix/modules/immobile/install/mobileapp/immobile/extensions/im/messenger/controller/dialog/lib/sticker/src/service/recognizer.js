/**
 * @module im/messenger/controller/dialog/lib/sticker/src/service/recognizer
 */
jn.define('im/messenger/controller/dialog/lib/sticker/src/service/recognizer', (require, exports, module) => {
	const { Type } = require('type');
	const { media: nativeMedia } = require('native/media') ?? {};

	const { getLoggerWithContext } = require('im/messenger/lib/logger');

	const {
		AnimatedStickerError,
		ANIMATED_STICKER_CONTAINER,
		StickerKind,
	} = require('im/messenger/controller/dialog/lib/sticker/src/const');
	const { StickerNativeError } = require('im/messenger/controller/dialog/lib/sticker/src/utils/native-error');

	const logger = getLoggerWithContext('dialog--sticker', 'StickerKindRecognizer');

	const ImageCodecByContainer = {
		png_pipe: 'png',
		jpeg_pipe: 'mjpeg',
		webp_pipe: 'webp',
	};

	/**
	 * @param {NativeVideoMetadata} metadata
	 * @return {boolean}
	 */
	function isImageContainer(metadata)
	{
		return Type.isStringFilled(metadata?.container)
			&& Type.isStringFilled(metadata?.videoCodec)
			&& ImageCodecByContainer[metadata.container.toLowerCase()] === metadata.videoCodec.toLowerCase()
		;
	}

	/**
	 * @param {NativeVideoMetadata} metadata
	 * @return {boolean}
	 */
	function isAnimatedContainer(metadata)
	{
		return Type.isStringFilled(metadata?.container)
			&& metadata.container.toLowerCase() === ANIMATED_STICKER_CONTAINER
		;
	}

	/**
	 * @param {StickerKindName} kind
	 * @param {?NativeVideoMetadata} [metadata]
	 * @return {StickerRecognition}
	 */
	function recognized(kind, metadata = null)
	{
		return { kind, metadata, errorCode: null };
	}

	/**
	 * A file no set of rules can judge belongs to no kind, and the recognition itself names the
	 * reason: nothing could be read of it, or what was read is a video no pack takes.
	 *
	 * @param {AnimatedStickerErrorCode} errorCode
	 * @return {StickerRecognition}
	 */
	function refused(errorCode)
	{
		return { kind: null, metadata: null, errorCode };
	}

	/**
	 * Names the kind of a picked file before any rule is applied to it: the kind decides whose
	 * rules judge the file, and the content decides the kind. The type of a picked file is a hint
	 * and no more - the picker leaves it empty or fills it with something of its own as easily as
	 * it names the format, so a webm arrives typed as anything and a picture arrives typed as a
	 * video.
	 *
	 * Only a file known to be fit for a set of rules goes on to them, and a reason that can be
	 * named here is named here rather than left to the server.
	 *
	 * A build that cannot make an animated sticker recognizes nothing: the native layer is asked
	 * about no file, and every picked file goes to the checks of a picture.
	 *
	 * @class StickerKindRecognizer
	 */
	class StickerKindRecognizer
	{
		#isAnimationAvailable;
		#media;

		/**
		 * @param {StickerRecognizerOptions} options
		 */
		constructor({ isAnimationAvailable, media })
		{
			this.#isAnimationAvailable = isAnimationAvailable;
			this.#media = media ?? nativeMedia;
		}

		/**
		 * @param {DeviceFile} file
		 * @return {Promise<StickerRecognition>}
		 */
		async recognize(file)
		{
			if (!this.#isAnimationAvailable)
			{
				return recognized(StickerKind.image);
			}

			let metadata = null;
			try
			{
				metadata = await this.#media.getVideoMetadata(file.url);
			}
			catch (error)
			{
				if (StickerNativeError.isNotAVideo(error))
				{
					return recognized(StickerKind.image);
				}

				logger.log('unrecognized file', error?.code, file?.name);

				return refused(StickerNativeError.toRecognitionRefusalCode(error));
			}

			// Android reports still images as FFmpeg image streams instead of unsupported_format.
			if (isImageContainer(metadata))
			{
				return recognized(StickerKind.image);
			}

			if (isAnimatedContainer(metadata))
			{
				return recognized(StickerKind.animated, metadata);
			}

			// the native layer read a video out of the file: it is no picture, and the only
			// container a sticker is made of is webm - so the format is the reason, told at once
			logger.log('video of another container', metadata?.container, file?.name);

			return refused(AnimatedStickerError.wrongFileFormat);
		}
	}

	module.exports = { StickerKindRecognizer };
});
