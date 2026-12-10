/**
 * @module tasks/layout/dashboard/offline-matcher
 */
jn.define('tasks/layout/dashboard/offline-matcher', (require, exports, module) => {
	const { Type } = require('type');
	const { isFieldActive } = require('layout/ui/field-filter/values');
	const {
		RoleValue,
		CounterValue,
		FieldMatcher,
		matchCounter,
		matchGroup,
		matchRole,
		matchSearch,
		matchStage,
	} = require('tasks/task-matching');

	/**
	 * Client-side matcher bound to field values instead of a preset. What it means for a task to
	 * belong in a list is `tasks/task-matching`, shared with the filter of presets; what is written
	 * here is only how the values of the unified form become conditions.
	 *
	 * Used for optimistic insertion of a task the user has just created and for filtering
	 * the cached list offline; the primary list load is always the server's answer.
	 */
	class TaskOfflineMatcher
	{
		/**
		 * @param {{
		 *   descriptors?: FieldDescriptor[],
		 *   values?: Object,
		 *   search?: string,
		 *   counter?: string,
		 *   ownerId?: number,
		 * }} state
		 */
		constructor(state = {})
		{
			this.descriptors = (Type.isArray(state.descriptors) ? state.descriptors : []);
			this.values = (Type.isPlainObject(state.values) ? state.values : {});
			this.search = (Type.isString(state.search) ? state.search : '');
			this.counter = (Type.isString(state.counter) ? state.counter : CounterValue.NONE);
			this.ownerId = Number(state.ownerId ?? 0);
			// which fields the filter is set by follows from the filter alone, and the matcher is asked
			// about every task of a batch: the set is resolved here instead of on every task
			this.conditions = this.descriptors
				.filter((descriptor) => isFieldActive(descriptor, this.values[descriptor.id]))
				.map((descriptor) => ({
					descriptor,
					value: this.values[descriptor.id],
					matcher: (FieldMatcher[descriptor.id] ?? null),
				}));
		}

		/**
		 * @public
		 * @param {TaskReduxModel} task
		 * @param {number|null} groupId
		 * @param {number|null} stageId
		 * @param {string} view
		 * @return {boolean}
		 */
		isTaskSuitDashboard(task, groupId, stageId, view)
		{
			return this.isTaskSuitSearch(task)
				&& this.isTaskSuitGroup(task, groupId)
				&& this.isTaskSuitStage(task, stageId, view)
				&& this.isTaskSuitCounter(task)
				&& this.isTaskSuitFields(task);
		}

		/**
		 * The counter narrows the list next to the filter, so the matcher has to honour it. Membership
		 * is the floor of every list of tasks; the role above it is a field of the filter itself and
		 * is matched by ROLEID.
		 *
		 * @public
		 * @param {TaskReduxModel} task
		 * @return {boolean}
		 */
		isTaskSuitCounter(task)
		{
			return matchRole(task, RoleValue.ALL) && matchCounter(task, this.counter);
		}

		/**
		 * @public
		 * @param {TaskReduxModel} task
		 * @return {boolean}
		 */
		isTaskSuitFields(task)
		{
			// a set field the matcher knows nothing about cannot be honoured offline, and a task that
			// might not belong in the list is not shown in it
			return this.conditions.every(
				({ descriptor, value, matcher }) => (matcher ? Boolean(matcher(task, value, descriptor)) : false),
			);
		}

		/**
		 * @public
		 * @param {TaskReduxModel} task
		 * @return {boolean}
		 */
		isTaskSuitSearch(task)
		{
			return matchSearch(task, this.search);
		}

		/**
		 * @public
		 * @param {TaskReduxModel} task
		 * @param {number|null} groupId
		 * @return {boolean}
		 */
		isTaskSuitGroup(task, groupId)
		{
			return matchGroup(task, groupId);
		}

		/**
		 * @public
		 * @param {TaskReduxModel} task
		 * @param {number|null} stageId
		 * @param {string} view
		 * @return {boolean}
		 */
		isTaskSuitStage(task, stageId, view)
		{
			return matchStage(task, stageId, view, this.ownerId);
		}
	}

	module.exports = { TaskOfflineMatcher };
});
