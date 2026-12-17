/**
 * @module im/messenger/provider/services/sending
 */
jn.define('im/messenger/provider/services/sending', (require, exports, module) => {
	const { SendingService } = require('im/messenger/provider/services/sending/service');
	const { resolveResize } = require('im/messenger/provider/services/sending/upload-manager');

	module.exports = { SendingService, resolveResize };
});
