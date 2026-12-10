/**
 * @module tasks/task-matching/fields
 */
jn.define('tasks/task-matching/fields', (require, exports, module) => {
	const { NumberOperator, BooleanValue } = require('layout/ui/field-filter/values');
	const { toArray, includesId } = require('tasks/task-matching/multi-value');
	const { matchRole, matchProblem } = require('tasks/task-matching/state');
	const { dateFieldMatcher } = require('tasks/task-matching/date');

	const matchNumber = (taskValue, value) => {
		const number = Number(taskValue);
		const from = (value.from === null || value.from === '' ? null : Number(value.from));
		const to = (value.to === null || value.to === '' ? null : Number(value.to));

		switch (value.operator)
		{
			case NumberOperator.EXACT.getValue():
				return from !== null && number === from;

			case NumberOperator.MORE.getValue():
				return from !== null && number > from;

			case NumberOperator.LESS.getValue():
				return from !== null && number < from;

			case NumberOperator.RANGE.getValue():
				return (from === null || number >= from) && (to === null || number <= to);

			default:
				return false;
		}
	};

	const matchTitle = (task, value) => {
		const searched = String(value).toLowerCase().trim();
		const title = String(task.name ?? '').toLowerCase().trim();

		return title.split(' ').some((word) => word.startsWith(searched));
	};

	/**
	 * Matchers keyed by the web filter field code, taking the value of the field the way the drawer
	 * holds it. A field that is active but absent here is treated as "cannot be evaluated on the
	 * client" and never matches: the data behind it (creation date, user fields) is not in the task
	 * model.
	 */
	const FieldMatcher = {
		ID: (task, value) => matchNumber(task.id, value),

		TITLE: matchTitle,

		STATUS: (task, value) => toArray(value).map(Number).includes(Number(task.status)),

		ROLEID: (task, value) => matchRole(task, value),

		GROUP_ID: (task, value) => includesId(value, task.groupId),
		CREATED_BY: (task, value) => includesId(value, task.creator),
		RESPONSIBLE_ID: (task, value) => includesId(value, task.responsible),
		ACCOMPLICE: (task, value) => (task.accomplices ?? []).some((userId) => includesId(value, userId)),
		AUDITOR: (task, value) => (task.auditors ?? []).some((userId) => includesId(value, userId)),

		TAG: (task, value) => (task.tags ?? []).some(
			(tag) => toArray(value).some((item) => String(item) === String(tag?.name ?? tag)),
		),

		PROBLEM: (task, value) => matchProblem(task, value),

		ALLOW_TIME_TRACKING: (task, value) => value === (
			task.allowTimeTracking ? BooleanValue.YES.getValue() : BooleanValue.NO.getValue()
		),

		DEADLINE: dateFieldMatcher('deadline'),
		ACTIVITY_DATE: dateFieldMatcher('activityDate'),
		START_DATE_PLAN: dateFieldMatcher('startDatePlan'),
		END_DATE_PLAN: dateFieldMatcher('endDatePlan'),
	};

	module.exports = { FieldMatcher, matchTitle };
});
