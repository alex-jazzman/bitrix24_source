/**
 * @module im/messenger/controller/dialog/lib/sticker/src/service/factory
 */
jn.define('im/messenger/controller/dialog/lib/sticker/src/service/factory', (require, exports, module) => {
	const { Type } = require('type');
	const { Uuid } = require('utils/uuid');

	const { UploadStatus } = require('im/messenger/controller/dialog/lib/sticker/src/const');

	/**
	 * @class StickerFactory
	 */
	class StickerFactory
	{
		/**
		 * Turns prepared files into the tiles of the form, in the order they were picked. A file
		 * of either kind carries the verdict of the preparer that judged it, and a pack takes
		 * files of both kinds, so the files of one pick say nothing about each other.
		 *
		 * @param {Array<AnimatedStickerPreparation>} prepared
		 * @return {Array<UploadingStickerData>}
		 */
		static createUploadDataList(prepared)
		{
			return prepared.map((preparation) => StickerFactory.createUploadData({
				...preparation,
				errorCode: preparation.errorCode ?? null,
			}));
		}

		/**
		 * A file refused on this side takes a tile of its own: it is the only place the user can
		 * see which file was not accepted, and the only one that can be removed from the form.
		 *
		 * @param {{
		 *     file: DeviceFile,
		 *     frame?: ?AnimatedStickerFrame,
		 *     isAnimated?: boolean,
		 *     isPlayable?: boolean,
		 *     errorCode?: ?AnimatedStickerErrorCode,
		 * }} params
		 * @return {UploadingStickerData}
		 */
		static createUploadData({
			file,
			frame = null,
			isAnimated = false,
			isPlayable = false,
			errorCode = null,
		})
		{
			const isRefused = !Type.isNil(errorCode);

			return {
				stickerId: Uuid.getV4(),
				status: isRefused ? UploadStatus.error : UploadStatus.progress,
				errorCode,
				isAnimated,
				isPlayable,
				serverFileId: null,
				// the frame of a refused animation is kept: it is the picture of the file on its tile
				previewLocalUrl: frame?.uri ?? null,
				previewServerFileId: null,
				localUrl: file.url,
				// the name is how a refusal of the server calls the file after its tile is gone
				name: file.name,
				width: file.width,
				height: file.height,
				progress: isRefused ? 100 : 0,
			};
		}
	}

	module.exports = { StickerFactory };
});
