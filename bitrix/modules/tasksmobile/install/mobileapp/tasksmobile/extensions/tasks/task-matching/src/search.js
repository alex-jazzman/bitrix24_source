/**
 * @module tasks/task-matching/search
 */
jn.define('tasks/task-matching/search', (require, exports, module) => {
	const store = require('statemanager/redux/store');
	const { usersSelector } = require('statemanager/redux/slices/users');
	const { selectGroupById } = require('tasks/statemanager/redux/slices/groups');

	/**
	 * Everything of a task the search string is matched against: what is written in it and who is
	 * named in it. The state is read once - the matcher is asked about every task of a batch.
	 *
	 * @param {TaskReduxModel} task
	 * @return {string}
	 */
	const buildTaskSearchIndex = (task) => {
		const parts = new Set();

		[task.id, task.name, task.description].forEach((part) => {
			if (part)
			{
				parts.add(part);
			}
		});

		const members = new Set([
			task.creator,
			task.responsible,
			...(task.accomplices ?? []),
			...(task.auditors ?? []),
		]);
		const state = store.getState();
		members.forEach((userId) => {
			const user = usersSelector.selectById(state, userId);
			if (user?.fullName)
			{
				parts.add(user.fullName);
			}
		});

		if (task.groupId)
		{
			const group = selectGroupById(state, task.groupId);
			if (group?.name)
			{
				parts.add(group.name);
			}
		}

		return [...parts].join(' ').toLowerCase();
	};

	/**
	 * @param {TaskReduxModel} task
	 * @param {string} searchText
	 * @return {boolean}
	 */
	const matchSearch = (task, searchText) => {
		const text = String(searchText ?? '').toLowerCase().trim();
		if (text === '')
		{
			return true;
		}

		return buildTaskSearchIndex(task).split(' ').some((word) => word.startsWith(text));
	};

	module.exports = { buildTaskSearchIndex, matchSearch };
});
