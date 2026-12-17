/**
 * @module im/messenger/provider/services/upload/sticker/task
 */
jn.define('im/messenger/provider/services/upload/sticker/task', (require, exports, module) => {
	const { getUploadFileChunkSize } = require('im/messenger/lib/helper');

	/** The controller of the server every file of a sticker goes through, and is dropped through */
	const STICKER_UPLOAD_CONTROLLER = 'im.v2.controller.sticker.stickerUploader';

	/**
	 * @class StickerUploadTask
	 */
	class StickerUploadTask
	{
		constructor({
			taskId,
			type,
			mimeType,
			params,
			name,
			url,
		})
		{
			const chunkSize = getUploadFileChunkSize();

			this.taskId = taskId;
			this.controller = STICKER_UPLOAD_CONTROLLER;
			this.type = type;
			this.mimeType = mimeType;
			this.chunk = chunkSize;
			this.params = params;
			this.name = name;
			this.url = url;
		}
	}

	module.exports = { StickerUploadTask, STICKER_UPLOAD_CONTROLLER };
});
