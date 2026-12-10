/**
 * @module tasks/task-matching/values
 */
jn.define('tasks/task-matching/values', (require, exports, module) => {
	/**
	 * Role of the user in a task, as the web filter names it (ROLEID). One dictionary for both
	 * clients of the task lists: the filter of presets picks a role by its own buttons, the unified
	 * one by the value of the field, and a role told apart differently by the two would show a task
	 * in one mode and hide it in the other.
	 * @type {Readonly<Record<string, string>>}
	 */
	const RoleValue = Object.freeze({
		ALL: 'view_all',
		RESPONSIBLE: 'view_role_responsible',
		ACCOMPLICE: 'view_role_accomplice',
		ORIGINATOR: 'view_role_originator',
		AUDITOR: 'view_role_auditor',
	});

	/** the "---" counters, a mechanism of their own next to the filter */
	const CounterValue = Object.freeze({
		NONE: 'none',
		EXPIRED: 'expired',
		NEW_COMMENTS: 'new_comments',
	});

	/** web filter PROBLEM values (tasks Helper\Filter) */
	const ProblemValue = Object.freeze({
		NOT_VIEWED: 1_048_576,
		DEFERRED: 5_242_880,
		EXPIRED: 6_291_456,
		SUPPOSEDLY_COMPLETED: 8_388_608,
		EXPIRED_SOON: 9_437_184,
		NO_DEADLINE: 10_485_760,
		WITH_NEW_COMMENTS: 12_582_912,
	});

	module.exports = { RoleValue, CounterValue, ProblemValue };
});
