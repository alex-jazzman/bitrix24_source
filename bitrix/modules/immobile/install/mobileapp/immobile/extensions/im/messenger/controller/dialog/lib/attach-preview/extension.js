/**
 * @module im/messenger/controller/dialog/lib/attach-preview
 */
jn.define('im/messenger/controller/dialog/lib/attach-preview', (require, exports, module) => {
	const { AttachPreviewLink } = require('im/messenger/controller/dialog/lib/attach-preview/src/link');
	const { getNativeApi } = require('im/messenger/controller/dialog/lib/attach-preview/src/native-api');

	module.exports = { AttachPreviewLink, getNativeApi };
});
