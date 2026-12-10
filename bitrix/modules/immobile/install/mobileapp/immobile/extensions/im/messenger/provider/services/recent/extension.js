/**
 * @module im/messenger/provider/services/recent
 */
jn.define('im/messenger/provider/services/recent', (require, exports, module) => {
	const { RecentService } = require('im/messenger/provider/services/recent/service');
	const { showPinLimitAlert } = require('im/messenger/provider/services/recent/pin-limit');

	module.exports = { RecentService, showPinLimitAlert };
});
