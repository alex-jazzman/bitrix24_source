/**
 * @module im/messenger/controller/scheduled-message/section
 */
jn.define('im/messenger/controller/scheduled-message/section', (require, exports, module) => {
	const {
		ScheduledMessageSection,
	} = require('im/messenger/controller/scheduled-message/section/src/controller');
	const {
		ScheduledMessageSectionDataProvider,
	} = require('im/messenger/controller/scheduled-message/section/src/data-provider');
	const {
		ScheduledMessageSectionItem,
	} = require('im/messenger/controller/scheduled-message/section/src/item');
	const {
		ScheduledMessageSectionActionMenu,
	} = require('im/messenger/controller/scheduled-message/section/src/action-menu');

	module.exports = {
		ScheduledMessageSection,
		// the source of data, the row and the menu of the record are published for the unit suites
		// of the section: they may take only what the extension exports, and the screen itself they
		// must not raise
		ScheduledMessageSectionDataProvider,
		ScheduledMessageSectionItem,
		ScheduledMessageSectionActionMenu,
	};
});
