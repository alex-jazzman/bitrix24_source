/**
 * @module im/messenger/model/scheduled-message
 */
jn.define('im/messenger/model/scheduled-message', (require, exports, module) => {
	const { scheduledMessageModel } = require('im/messenger/model/scheduled-message/src/model');
	const {
		scheduledMessageDefaultElement,
	} = require('im/messenger/model/scheduled-message/src/default-element');
	const { validate } = require('im/messenger/model/scheduled-message/src/validator');

	module.exports = {
		scheduledMessageModel,
		scheduledMessageDefaultElement,
		// the normalization of a record is published for the unit suite of the model: it may take
		// only what the extension exports
		validate,
	};
});
