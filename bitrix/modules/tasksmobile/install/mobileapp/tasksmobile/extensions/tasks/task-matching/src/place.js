/**
 * @module tasks/task-matching/place
 */
jn.define('tasks/task-matching/place', (require, exports, module) => {
	const store = require('statemanager/redux/store');
	const { selectTaskStageByTaskIdOrGuid } = require('tasks/statemanager/redux/slices/tasks-stages');

	/**
	 * The project of a task, as the screen of one project asks about it.
	 *
	 * @param {TaskReduxModel} task
	 * @param {number|null} groupId
	 * @return {boolean}
	 */
	const matchGroup = (task, groupId) => (!groupId || Number(groupId) === Number(task.groupId));

	/**
	 * The stage of a task in the kanban of a view.
	 *
	 * @param {TaskReduxModel} task
	 * @param {number|null} stageId
	 * @param {string} view
	 * @param {number} ownerId
	 * @param {object|null} [taskStage] the stage the caller already holds
	 * @return {boolean}
	 */
	const matchStage = (task, stageId, view, ownerId, taskStage = null) => {
		if (!stageId)
		{
			return true;
		}

		const stage = (
			taskStage
			|| selectTaskStageByTaskIdOrGuid(store.getState(), task.id, task.guid, view, ownerId)
		);

		return (stage?.stageId === stageId);
	};

	module.exports = { matchGroup, matchStage };
});
