/**
 * @module tasks/unified-filter
 */
jn.define('tasks/unified-filter', (require, exports, module) => {
	const { FILTER_ACTION_PREFIX, LIST_TYPE_TASKS } = require('tasks/unified-filter/src/actions');
	const { ENTITY_SELECTORS } = require('tasks/unified-filter/src/entity-selectors');
	const { TASK_FIELD_ICONS } = require('tasks/unified-filter/src/field-icons');
	const { UnifiedFiltersFeature } = require('tasks/unified-filter/src/feature');

	/**
	 * What the unified filter has to be told about a task list, and the flag that decides whether it
	 * is used at all. Every list of the module answers the same here - the task dashboard, the list
	 * of projects, the scrum list - so the answers stand in an extension of their own: a screen that
	 * needs the vocabulary alone no longer pulls the whole dashboard (its filter, its menu, its pull
	 * and its sorting) into its start.
	 */
	module.exports = {
		FILTER_ACTION_PREFIX,
		LIST_TYPE_TASKS,
		ENTITY_SELECTORS,
		TASK_FIELD_ICONS,
		UnifiedFiltersFeature,
	};
});
