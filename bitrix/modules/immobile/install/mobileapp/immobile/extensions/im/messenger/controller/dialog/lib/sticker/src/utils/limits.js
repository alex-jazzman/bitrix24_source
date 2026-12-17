/**
 * @module im/messenger/controller/dialog/lib/sticker/src/utils/limits
 */
jn.define('im/messenger/controller/dialog/lib/sticker/src/utils/limits', (require, exports, module) => {
	const { Type } = require('type');

	const { StickerLimit } = require('im/messenger/controller/dialog/lib/sticker/src/const');

	/**
	 * An undefined value belongs to the server: a null duration or a missing side means
	 * "not determined", not "over the limit".
	 *
	 * @param {*} value
	 * @param {number} limit
	 * @return {boolean}
	 */
	function exceeds(value, limit)
	{
		return Type.isNumber(value) && value > limit;
	}

	/**
	 * @param {StickerMeasurements} measurements
	 * @return {boolean}
	 */
	function exceedsSide({ width, height })
	{
		return exceeds(width, StickerLimit.maxSide) || exceeds(height, StickerLimit.maxSide);
	}

	// the server reads the rate to two decimals before comparing: a rate of 30.004 is a rate of 30 to it
	const FRAME_RATE_PRECISION = 100;

	/**
	 * Only a frame rate the container names exactly is compared here: a rate the native layer
	 * estimated belongs to the server, which measures the actual one over the frames.
	 *
	 * @param {StickerMeasurements} measurements
	 * @return {boolean}
	 */
	function exceedsFrameRate({ frameRate, frameRateIsExact })
	{
		if (frameRateIsExact !== true || !Type.isNumber(frameRate))
		{
			return false;
		}

		return Math.round(frameRate * FRAME_RATE_PRECISION) / FRAME_RATE_PRECISION > StickerLimit.maxFrameRate;
	}

	/**
	 * The one place the limits of a sticker file are compared. A video is measured by the metadata
	 * the native layer read, an image by what the picker filled in. Side is the same for both;
	 * weight is not, and asking about it under one name would let the client refuse a picture the
	 * server would take.
	 *
	 * @class StickerLimits
	 */
	class StickerLimits
	{
		/**
		 * @param {StickerMeasurements} measurements
		 * @return {boolean}
		 */
		static areAnimatedExceeded(measurements)
		{
			return exceeds(measurements.fileSize, StickerLimit.maxAnimatedFileSize)
				|| exceedsSide(measurements)
				|| exceeds(measurements.duration, StickerLimit.maxDuration)
				|| exceedsFrameRate(measurements)
			;
		}

		/**
		 * A picture has no duration to measure and carries the weight of the upload channel.
		 *
		 * @param {StickerMeasurements} measurements
		 * @return {boolean}
		 */
		static areImageExceeded(measurements)
		{
			return exceeds(measurements.fileSize, StickerLimit.maxImageFileSize)
				|| exceedsSide(measurements)
			;
		}

		/**
		 * A preview frame is held to no rule of a sticker, only to the weight of the channel it
		 * goes up by: a heavier frame is refused there before a byte of it is sent.
		 *
		 * @param {?number} size
		 * @return {boolean}
		 */
		static isPreviewExceeded(size)
		{
			return exceeds(size, StickerLimit.maxPreviewFileSize);
		}
	}

	module.exports = { StickerLimits };
});
