/**
 * @module tasks/project-list/filter-mode/config
 */
jn.define('tasks/project-list/filter-mode/config', (require, exports, module) => {
	const { requireLazy } = require('require-lazy');
	const { FILTER_ACTION_PREFIX, ENTITY_SELECTORS, TASK_FIELD_ICONS } = require('tasks/unified-filter');
	const {
		ProjectListMode,
		LIST_TYPE_BY_MODE,
		COUNTERS_FIELD_ID,
	} = require('tasks/project-list/filter-mode/values');

	/**
	 * The filter button ref: the native navigation bar exposes a button by its badge code.
	 * @type {string}
	 */
	const FILTER_BUTTON_REF = 'tasks_project_list_filter';

	/**
	 * Project list side of the unified filter (mode "new filters"): the configuration only names the
	 * list, its entities and the fields the screen keeps elsewhere. Handed to `ListFilterEntry` and
	 * not to a subclass of `ListFilter`, so the screen starts with the stand-in of the filter and the
	 * graph of the drawer arrives when the user opens it.
	 *
	 * @param {ProjectListFilterConfigParams} params
	 * @return {ListFilterConfig}
	 */
	const getProjectListFilterConfig = ({ mode, onApply, onResolve }) => ({
		actionPrefix: FILTER_ACTION_PREFIX,
		context: {
			listType: (LIST_TYPE_BY_MODE[mode] || LIST_TYPE_BY_MODE[ProjectListMode.PROJECT]),
			groupId: 0,
		},
		// one map for every list of the module: the project fields live in it next to the task ones,
		// so the rows of this list read the way the rows of the dashboard do
		fieldIcons: TASK_FIELD_ICONS,
		entitySelectors: ENTITY_SELECTORS,
		buttonRef: FILTER_BUTTON_REF,
		// counters have a mechanism of their own in the "---" menu and must not
		// appear as a filter field as well
		prepareDescriptors: (fields) => fields.filter((field) => field.id !== COUNTERS_FIELD_ID),
		// the drawer lives in `mobile` and arrives when the user opens the filter, so the bundle of
		// the screen holds the stand-in alone
		loadListFilter: () => requireLazy('layout/ui/field-filter/list'),
		onApply,
		onResolve,
	});

	module.exports = { getProjectListFilterConfig, FILTER_BUTTON_REF };
});
