import { type TaskModel } from 'tasks.v2.model.tasks';

// SC-004: a deadline nobody disposed of follows the default deadline setting on its own, and the
// setting can be saved on another surface while the create form just sits open. Such a deadline is
// none of the user's doing, so it is left out of the comparison that asks about unsaved changes.
const AUTOMATIC_DEADLINE = 0;

export function hasUserChanges(task: ?TaskModel, taskInitial: ?TaskModel): boolean
{
	const isDeadlineAutomatic = task?.deadlineManuallySet !== true;

	return JSON.stringify(comparableTask(task, isDeadlineAutomatic))
		!== JSON.stringify(comparableTask(taskInitial, isDeadlineAutomatic))
	;
}

function comparableTask(task: ?TaskModel, isDeadlineAutomatic: boolean): ?TaskModel
{
	if (!task || !isDeadlineAutomatic)
	{
		return task;
	}

	return { ...task, deadlineTs: AUTOMATIC_DEADLINE };
}
