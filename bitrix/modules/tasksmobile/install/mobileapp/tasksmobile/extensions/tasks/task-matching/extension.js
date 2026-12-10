/**
 * @module tasks/task-matching
 */
jn.define('tasks/task-matching', (require, exports, module) => {
	const { RoleValue, CounterValue, ProblemValue } = require('tasks/task-matching/values');
	const {
		matchRole,
		matchCounter,
		matchRoleCounter,
		matchProblem,
	} = require('tasks/task-matching/state');
	const { FieldMatcher, matchTitle } = require('tasks/task-matching/fields');
	const { matchGroup, matchStage } = require('tasks/task-matching/place');
	const { buildTaskSearchIndex, matchSearch } = require('tasks/task-matching/search');

	/**
	 * Does a task belong in a list, decided on the client. The two clients of the task lists ask the
	 * same questions about a task - the role, the counter, the problem, the search string, the
	 * project, the stage - and differ only in where the conditions come from: a saved preset of the
	 * web or the values of the unified form. The answers live here, so the two cannot drift apart.
	 *
	 * Nothing here is the answer of the list itself: the primary load is always the server's, and
	 * this is for the cached list shown offline and for a task inserted the moment it is created.
	 *
	 * One question per file behind this one: the values the web filter speaks (`values`), what a task
	 * is in the state of the portal (`state`), the periods of a date (`date`), the matchers of the
	 * fields of the form (`fields`), where a task lies (`place`) and what a search string is matched
	 * against (`search`).
	 */
	module.exports = {
		RoleValue,
		CounterValue,
		ProblemValue,
		FieldMatcher,
		matchRole,
		matchCounter,
		matchRoleCounter,
		matchProblem,
		matchTitle,
		matchGroup,
		matchStage,
		matchSearch,
		buildTaskSearchIndex,
	};
});
