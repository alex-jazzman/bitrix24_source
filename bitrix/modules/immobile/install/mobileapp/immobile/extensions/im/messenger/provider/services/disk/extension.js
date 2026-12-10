/**
 * @module im/messenger/provider/services/disk
 */
jn.define('im/messenger/provider/services/disk', (require, exports, module) => {
	const { DiskService, getRestErrorCode } = require('im/messenger/provider/services/disk/service');

	module.exports = { DiskService, getRestErrorCode };
});
