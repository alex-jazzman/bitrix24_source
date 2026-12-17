/**
 * @module im/messenger/lib/helper
 */
jn.define('im/messenger/lib/helper', (require, exports, module) => {
	const { DialogHelper } = require('im/messenger/lib/helper/dialog');
	const { UserHelper } = require('im/messenger/lib/helper/user');
	const { DateHelper } = require('im/messenger/lib/helper/date');
	const { MessageHelper } = require('im/messenger/lib/helper/message');
	const {
		Url,
	} = require('im/messenger/lib/helper/url');
	const { Worker } = require('im/messenger/lib/helper/worker');
	const { SoftLoader } = require('im/messenger/lib/helper/soft-loader');
	const {
		formatFileSize,
		getShortFileName,
		getFileExtension,
		isAudioMessageFile,
		getFileTypeByExtension,
		getFileIconTypeByExtension,
		getAudioRecordFormat,
		getUploadFileChunkSize,
	} = require('im/messenger/lib/helper/file');
	const { EntitySelectorHelper } = require('im/messenger/lib/helper/entity-selector');
	const { CounterHelper } = require('im/messenger/lib/helper/counter');
	const { StickerHelper } = require('im/messenger/lib/helper/sticker');
	const { isCopilotMentionByGestureAvailable } = require('im/messenger/lib/helper/copilot-mention');
	const { isGuestOpeningByLink } = require('im/messenger/lib/helper/guest-call');
	const { OpenlineHelper, OpenlineBottomPanelTestId } = require('im/messenger/lib/helper/openline');
	const { isFreshAt, FRESH_WINDOW_MS } = require('im/messenger/lib/helper/freshness');

	module.exports = {
		DateHelper: new DateHelper(),
		DialogHelper,
		UserHelper,
		MessageHelper,
		Url,
		Worker,
		SoftLoader,
		isAudioMessageFile,
		formatFileSize,
		getShortFileName,
		getFileExtension,
		getFileTypeByExtension,
		getFileIconTypeByExtension,
		getAudioRecordFormat,
		getUploadFileChunkSize,
		EntitySelectorHelper,
		CounterHelper,
		StickerHelper,
		isCopilotMentionByGestureAvailable,
		isGuestOpeningByLink,
		OpenlineHelper,
		OpenlineBottomPanelTestId,
		isFreshAt,
		FRESH_WINDOW_MS,
	};
});
