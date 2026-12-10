import type { TaskModel } from 'tasks.v2.model.tasks';

import { taskService } from './task-service';
import { UpdateResult } from './types';

export const creatorService = new class
{
	update(task: TaskModel, taskBefore: TaskModel): Promise<UpdateResult>
	{
		const fields = {
			creator: task.creator,
			responsibleIds: taskBefore.responsibleIds,
		};

		return taskService.requestUpdate('Task.Stakeholder.Creator.update', fields, taskBefore);
	}
}();
