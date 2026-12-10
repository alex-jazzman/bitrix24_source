/**
 * @module tasks/task-matching/state
 */
jn.define('tasks/task-matching/state', (require, exports, module) => {
	const {
		selectIsMember,
		selectIsPureCreator,
		selectIsResponsible,
		selectIsAccomplice,
		selectIsAuditor,
		selectIsExpired,
		selectIsExpiredSoon,
		selectIsSupposedlyCompleted,
		selectIsDeferred,
	} = require('tasks/statemanager/redux/slices/tasks/selector');
	const { RoleValue, CounterValue, ProblemValue } = require('tasks/task-matching/values');

	const isExpiredUnmuted = (task) => selectIsExpired(task) && !task.isMuted;

	const hasNewComments = (task) => task.newCommentsCount > 0 && !task.isMuted;

	/**
	 * Is the user in this role in this task. One role is asked about, so only that one is answered:
	 * a map of answers would read the task through every selector on every task of the list.
	 *
	 * @param {TaskReduxModel} task
	 * @param {string} role RoleValue
	 * @return {boolean} false for a role nobody knows
	 */
	const matchRole = (task, role) => {
		switch (role)
		{
			case RoleValue.ALL:
				return selectIsMember(task);
			case RoleValue.RESPONSIBLE:
				return selectIsResponsible(task);
			case RoleValue.ACCOMPLICE:
				return selectIsAccomplice(task);
			case RoleValue.ORIGINATOR:
				return selectIsPureCreator(task);
			case RoleValue.AUDITOR:
				return selectIsAuditor(task);
			default:
				return false;
		}
	};

	/**
	 * The state a counter of the "---" menu narrows the list to.
	 *
	 * @param {TaskReduxModel} task
	 * @param {string} counter CounterValue
	 * @return {boolean}
	 */
	const matchCounter = (task, counter) => {
		switch (counter)
		{
			case CounterValue.EXPIRED:
				return isExpiredUnmuted(task);
			case CounterValue.NEW_COMMENTS:
				return hasNewComments(task);
			default:
				return true;
		}
	};

	/**
	 * The list is narrowed by a role and by a counter at once, and both are the business of the
	 * screen and not of the filter.
	 *
	 * @param {TaskReduxModel} task
	 * @param {string} role RoleValue
	 * @param {string} counter CounterValue
	 * @return {boolean}
	 */
	const matchRoleCounter = (task, role, counter) => matchRole(task, role) && matchCounter(task, counter);

	/**
	 * @param {TaskReduxModel} task
	 * @param {number|string} problem ProblemValue
	 * @return {boolean} false for a problem the client cannot tell
	 */
	const matchProblem = (task, problem) => {
		switch (Number(problem))
		{
			case ProblemValue.DEFERRED:
				return selectIsDeferred(task);
			case ProblemValue.EXPIRED:
				return isExpiredUnmuted(task);
			case ProblemValue.SUPPOSEDLY_COMPLETED:
				return selectIsSupposedlyCompleted(task);
			case ProblemValue.EXPIRED_SOON:
				return selectIsExpiredSoon(task);
			case ProblemValue.NO_DEADLINE:
				return !task.deadline;
			case ProblemValue.WITH_NEW_COMMENTS:
				return hasNewComments(task);
			// NOT_VIEWED is a state of the reader and not of the task: the cached list cannot tell
			default:
				return false;
		}
	};

	module.exports = { matchRole, matchCounter, matchRoleCounter, matchProblem };
});
