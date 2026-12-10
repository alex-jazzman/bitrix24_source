/**
 * @module tasks/unified-filter/src/actions
 */
jn.define('tasks/unified-filter/src/actions', (require, exports, module) => {
	/**
	 * Namespace of the filter actions of the module: the drawer of any of its lists asks
	 * `tasksmobile.Filter.*` (CONTRACT-API-02).
	 * @type {string}
	 */
	const FILTER_ACTION_PREFIX = 'tasksmobile.Filter';

	/**
	 * The list type of the task list, as `TasksMobile\Filter\ListType` names it: half of the address
	 * of the list the drawer is served for, the project being the other half.
	 * @type {string}
	 */
	const LIST_TYPE_TASKS = 'tasks';

	module.exports = { FILTER_ACTION_PREFIX, LIST_TYPE_TASKS };
});
