/**
 * @module tasks/dashboard
 */
jn.define('tasks/dashboard', (require, exports, module) => {
	const { SettingsActionExecutor } = require('tasks/dashboard/settings-action-executor');
	const { NavigationTitle } = require('tasks/dashboard/src/navigation-title');
	const { Pull } = require('tasks/dashboard/src/pull');
	const { TasksDashboardFilter } = require('tasks/dashboard/filter');
	const { TasksDashboardMoreMenu } = require('tasks/dashboard/src/more-menu');
	const { TasksDashboardSorting } = require('tasks/dashboard/src/sorting');
	const { getUnifiedFilterConfig, FILTER_BUTTON_REF } = require('tasks/dashboard/src/unified-filter');

	// what the task lists tell the unified filter - the action namespace, the pickers, the field
	// icons - and the reader of its flag live in `tasks:unified-filter`: a screen that needs the
	// vocabulary alone has no business loading the dashboard
	module.exports = {
		SettingsActionExecutor,
		NavigationTitle,
		Pull,
		TasksDashboardFilter,
		TasksDashboardMoreMenu,
		TasksDashboardSorting,
		getUnifiedFilterConfig,
		FILTER_BUTTON_REF,
	};
});
