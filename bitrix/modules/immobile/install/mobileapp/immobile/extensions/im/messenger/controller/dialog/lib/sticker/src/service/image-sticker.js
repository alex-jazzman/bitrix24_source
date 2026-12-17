/**
 * @module im/messenger/controller/dialog/lib/sticker/src/service/image-sticker
 */
jn.define('im/messenger/controller/dialog/lib/sticker/src/service/image-sticker', (require, exports, module) => {
	const { getLoggerWithContext } = require('im/messenger/lib/logger');

	const { AnimatedStickerError } = require('im/messenger/controller/dialog/lib/sticker/src/const');
	const { StickerLimits } = require('im/messenger/controller/dialog/lib/sticker/src/utils/limits');

	const logger = getLoggerWithContext('dialog--sticker', 'ImageStickerPreparer');

	/**
	 * Checks a picked image against the limits the server holds for a raster sticker - the side
	 * of any sticker and the weight of the upload channel, which is wider than the one an animation
	 * is held to. Nothing has to be built for an image - the picker already fills its weight and
	 * its sides, and both come from the file itself, not from the thumbnail the picker draws - so
	 * the check is the whole preparation.
	 *
	 * The client check is an early refusal, not a guarantee - the server check stays in place
	 * and is the one that judges the content behind the extension.
	 *
	 * @class ImageStickerPreparer
	 */
	class ImageStickerPreparer
	{
		/**
		 * @param {DeviceFile} file
		 * @return {AnimatedStickerPreparation}
		 */
		prepare(file)
		{
			const measurements = {
				fileSize: file?.size,
				width: file?.width,
				height: file?.height,
			};

			// a picture has nothing to play: its tile shows the file itself as an image
			if (!StickerLimits.areImageExceeded(measurements))
			{
				return { file, frame: null, errorCode: null, isPlayable: false };
			}

			logger.log('rejected', measurements, file?.name);

			return {
				file,
				frame: null,
				errorCode: AnimatedStickerError.imageLimitExceeded,
				isPlayable: false,
			};
		}
	}

	module.exports = { ImageStickerPreparer };
});
