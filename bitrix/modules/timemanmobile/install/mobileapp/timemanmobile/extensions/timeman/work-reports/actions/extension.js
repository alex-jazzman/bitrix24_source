/**
 * @module timeman/work-reports/actions
 */
jn.define('timeman/work-reports/actions', (require, exports, module) => {
	const { openDiscussChat } = require('timeman/work-reports/actions/src/discuss-chat');
	const { openMonthPicker } = require('timeman/work-reports/actions/src/month-picker');
	const { openReport } = require('timeman/work-reports/actions/src/open-report');
	const { openUserSelector } = require('timeman/work-reports/actions/src/user-selector');

	module.exports = {
		openDiscussChat,
		openMonthPicker,
		openReport,
		openUserSelector,
	};
});
