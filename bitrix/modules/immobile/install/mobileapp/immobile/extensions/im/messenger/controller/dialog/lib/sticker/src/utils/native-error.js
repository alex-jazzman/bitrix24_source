/**
 * @module im/messenger/controller/dialog/lib/sticker/src/utils/native-error
 */
jn.define('im/messenger/controller/dialog/lib/sticker/src/utils/native-error', (require, exports, module) => {
	const { AnimatedStickerError } = require('im/messenger/controller/dialog/lib/sticker/src/const');

	/** Codes the native media layer answers with. */
	const NativeMediaErrorCode = {
		fileNotFound: 'file_not_found',
		accessDenied: 'access_denied',
		decodeFailed: 'decode_failed',
		unsupportedFormat: 'unsupported_format',
		frameExtractFailed: 'frame_extract_failed',
	};

	/**
	 * `decode_failed` deviates from ALG-M1, which reads it as `BROKEN_FILE`. The native layer
	 * answers it both for a damaged file and for a codec it cannot decode - on iOS a webm in AV1
	 * comes back this way, and nothing in the answer tells the two apart. Calling every such file
	 * damaged sends the owner of an AV1 sticker looking for a corruption that is not there, so the
	 * reason names both cases.
	 *
	 * One native code, two readings: the recognition asks about a file of no known kind, so its
	 * reason says the file could not be read and no more, while the frame is asked for a file
	 * already known to be an animation, so its reason may speak of animation and codecs.
	 *
	 * The recognition reads no `unsupported_format`: a file with no video in it is a picture,
	 * not a refusal.
	 */
	const RecognitionRefusalCodeByNativeCode = {
		[NativeMediaErrorCode.fileNotFound]: AnimatedStickerError.brokenFile,
		[NativeMediaErrorCode.accessDenied]: AnimatedStickerError.brokenFile,
		[NativeMediaErrorCode.decodeFailed]: AnimatedStickerError.unrecognizedFile,
	};

	const FrameRefusalCodeByNativeCode = {
		[NativeMediaErrorCode.fileNotFound]: AnimatedStickerError.brokenFile,
		[NativeMediaErrorCode.accessDenied]: AnimatedStickerError.brokenFile,
		[NativeMediaErrorCode.decodeFailed]: AnimatedStickerError.unreadableFile,
		[NativeMediaErrorCode.unsupportedFormat]: AnimatedStickerError.wrongFileFormat,
		[NativeMediaErrorCode.frameExtractFailed]: AnimatedStickerError.previewFailed,
	};

	/**
	 * Reads a refusal of the native media layer. The native error carries a usable code only:
	 * its message is null and stringifies to [object Object], so no reason text can be built
	 * from it - every reason comes from the map of the stage that asked.
	 *
	 * @class StickerNativeError
	 */
	class StickerNativeError
	{
		/**
		 * The reason a file is refused before its kind is known.
		 *
		 * @param {{code: string}} error
		 * @return {AnimatedStickerErrorCode}
		 */
		static toRecognitionRefusalCode(error)
		{
			return RecognitionRefusalCodeByNativeCode[error?.code] ?? AnimatedStickerError.brokenFile;
		}

		/**
		 * The reason the frame of a recognized animation could not be taken.
		 *
		 * @param {{code: string}} error
		 * @return {AnimatedStickerErrorCode}
		 */
		static toFrameRefusalCode(error)
		{
			return FrameRefusalCodeByNativeCode[error?.code] ?? AnimatedStickerError.previewFailed;
		}

		/**
		 * The answer for a file the native layer is willing to read but finds no video in:
		 * a picture, or anything else that is no video at all.
		 *
		 * @param {{code: string}} error
		 * @return {boolean}
		 */
		static isNotAVideo(error)
		{
			return error?.code === NativeMediaErrorCode.unsupportedFormat;
		}
	}

	module.exports = { StickerNativeError };
});
