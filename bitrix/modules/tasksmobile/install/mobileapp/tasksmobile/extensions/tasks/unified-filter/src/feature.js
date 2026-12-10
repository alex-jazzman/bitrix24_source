/**
 * @module tasks/unified-filter/src/feature
 */
jn.define('tasks/unified-filter/src/feature', (require, exports, module) => {
	const { UnifiedFiltersFeature: FeatureFlag } = require('layout/ui/field-filter/feature');

	/**
	 * Task-side reader of \Bitrix\TasksMobile\Public\Feature\UnifiedFiltersFlag. One mirrored value
	 * for every task list: the dashboard, the project list and the scrum list switch modes together.
	 *
	 * @type {UnifiedFiltersFeature}
	 */
	const UnifiedFiltersFeature = new FeatureFlag({
		action: 'tasksmobile.Settings.isUnifiedFiltersEnabled',
		cacheName: 'tasksDashboard',
	});

	module.exports = { UnifiedFiltersFeature };
});
