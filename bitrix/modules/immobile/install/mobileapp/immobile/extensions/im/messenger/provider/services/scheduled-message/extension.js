/**
 * @module im/messenger/provider/services/scheduled-message
 */
jn.define('im/messenger/provider/services/scheduled-message', (require, exports, module) => {
	const {
		ScheduledMessageService: ScheduledMessageServiceClass,
	} = require('im/messenger/provider/services/scheduled-message/src/service');

	module.exports = {
		ScheduledMessageService: new ScheduledMessageServiceClass(),
	};
});
