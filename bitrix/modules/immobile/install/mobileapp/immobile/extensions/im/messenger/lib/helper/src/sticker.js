/**
 * @module im/messenger/lib/helper/sticker
 */
jn.define('im/messenger/lib/helper/sticker', (require, exports, module) => {
	const { Type } = require('type');

	const ANIMATED_STICKER_TYPE = 'webm';

	/**
	 * @class StickerHelper
	 */
	class StickerHelper
	{
		/**
		 * @param {{type: StickerType}} sticker
		 * @return {boolean}
		 */
		static isAnimated(sticker)
		{
			return sticker?.type === ANIMATED_STICKER_TYPE;
		}

		/**
		 * The still image of a sticker. An animated one is drawn by its preview frame: its own
		 * address points at a video file, which no image surface can draw. An animated sticker
		 * without a frame is unusable - the server does not give such ones out - so the address
		 * of the video is never returned instead.
		 *
		 * @param {{type: StickerType, uri: string | null, previewUri: string | null}} sticker
		 * @return {string | null}
		 */
		static getStillUri(sticker)
		{
			const uri = StickerHelper.isAnimated(sticker) ? sticker.previewUri : sticker?.uri;

			return Type.isStringFilled(uri) ? uri : null;
		}

		/**
		 * @param {number} originalWidth
		 * @param {number} originalHeight
		 * @return {{width: number, height: number}}
		 */
		static calculateResizedDimensionsToMessage(originalWidth, originalHeight) {
			const maxSize = 142;

			if (originalWidth <= maxSize && originalHeight <= maxSize)
			{
				return {
					width: originalWidth,
					height: originalHeight,
				};
			}

			const widthRatio = maxSize / originalWidth;
			const heightRatio = maxSize / originalHeight;

			const scaleRatio = Math.min(widthRatio, heightRatio);

			const newWidth = Math.round(originalWidth * scaleRatio);
			const newHeight = Math.round(originalHeight * scaleRatio);

			return {
				width: newWidth,
				height: newHeight,
			};
		}

		/**
		 * The markup carries the still image: an image tag has nothing to draw a video with.
		 * A sticker with no still image at all gives no markup.
		 *
		 * @param {StickerState | null} sticker
		 * @return {string}
		 */
		static createImgBBCode(sticker)
		{
			const uri = StickerHelper.getStillUri(sticker);
			if (uri === null)
			{
				return '';
			}

			const {
				width,
				height,
			} = StickerHelper.calculateResizedDimensionsToMessage(sticker.width, sticker.height);

			return `[img width=${width} height=${height}]${uri}[/img]`;
		}
	}

	module.exports = { StickerHelper };
});
