/**
 * @module tasks/dashboard/src/unified-filter
 */
jn.define('tasks/dashboard/src/unified-filter', (require, exports, module) => {
	const { Loc } = require('tasks/loc');
	const { Icon } = require('assets/icons');
	const { requireLazy } = require('require-lazy');
	const { TasksDashboardSorting } = require('tasks/dashboard/src/sorting');
	const {
		FILTER_ACTION_PREFIX,
		LIST_TYPE_TASKS,
		ENTITY_SELECTORS,
		TASK_FIELD_ICONS,
	} = require('tasks/unified-filter');

	/**
	 * The filter button ref: the native navigation bar exposes a button by its badge code,
	 * onboarding points its hint at the same value.
	 * @type {string}
	 */
	const FILTER_BUTTON_REF = 'tasks_dashboard_filter';

	/**
	 * Orders a task list supports. Own type set, own wordings and own icons: the drawer is shared
	 * between lists and knows no sorting codes. The legacy "---" menu keeps its shorter labels.
	 *
	 * @return {SortingTypeMap}
	 */
	const getSortTypes = () => {
		const types = TasksDashboardSorting.unifiedTypes;

		return {
			[types.ACTIVITY]: {
				label: Loc.getMessage('TASKSMOBILE_DASHBOARD_FILTER_SORT_ACTIVITY'),
				icon: Icon.PULSE,
			},
			[types.CREATED_DATE]: {
				label: Loc.getMessage('TASKSMOBILE_DASHBOARD_FILTER_SORT_CREATED_DATE'),
				icon: Icon.CALENDAR,
			},
			[types.DEADLINE]: {
				label: Loc.getMessage('TASKSMOBILE_DASHBOARD_FILTER_SORT_DEADLINE'),
				icon: Icon.CALENDAR_WITH_SLOTS,
			},
			[types.PRIORITY]: {
				label: Loc.getMessage('TASKSMOBILE_DASHBOARD_FILTER_SORT_PRIORITY'),
				icon: Icon.FIRE,
			},
		};
	};

	/**
	 * Everything the unified filter needs to know about a task list: the task field icons, the task
	 * pickers and the orders a task list knows. The project of a list is part of its address, so a
	 * switch goes through `setContext()`.
	 *
	 * A configuration and not a subclass of `ListFilter`: the dashboard starts with the stand-in
	 * (`ListFilterEntry`) and the same configuration is handed to the filter itself once the drawer
	 * graph is loaded. A subclass here would have pulled that graph into every start of the screen.
	 *
	 * @param {{ groupId?: number, onApply?: Function, onResolve?: Function }} params
	 * @return {ListFilterConfig}
	 */
	const getUnifiedFilterConfig = (params = {}) => ({
		actionPrefix: FILTER_ACTION_PREFIX,
		context: {
			listType: LIST_TYPE_TASKS,
			groupId: Number(params.groupId ?? 0),
		},
		fieldIcons: TASK_FIELD_ICONS,
		entitySelectors: ENTITY_SELECTORS,
		buttonRef: FILTER_BUTTON_REF,
		sortTypes: getSortTypes(),
		// the drawer lives in `mobile` and arrives when the user opens the filter, so the bundle of
		// the screen holds the stand-in alone
		loadListFilter: () => requireLazy('layout/ui/field-filter/list'),
		onApply: params.onApply,
		onResolve: params.onResolve,
	});

	module.exports = {
		getUnifiedFilterConfig,
		FILTER_BUTTON_REF,
	};
});
