import { TaskControls } from 'bizproc.task';
import { WorkflowId } from 'bizproc.types';
import { ajax } from 'main.core';

export type LoadWorkflowsResponseData = {
	data: {
		workflows: Array<WorkflowData>,
	},
};

export type WorkflowData = {
	workflowId: string,
	userId: number,
	startedById: number,
	startedBy?: string,
	taskProgress: {
		steps: [],
		timeStep: {},
		isWorkflowFinished: boolean,
		progressBox?: {},
	},
	name: string,
	description: string,
	typeName: string,
	statusText: string,
	modified: string,
	templateName?: string,
	workflowStarted: string,
	document: {
		url?: string,
		name: string,
	},
	task: Partial<{
		id: number,
		name: string,
		description: string,
		url: string,
		users: Array<{ id: number, status: number }>,
		status: number | string,
		controls: TaskControls,
		approveType: string,
		comments: number,
		modified: string,
		modifiedDate: number,
		overdueDate: string,
	}>,
	taskCnt: number,
	commentCnt: number,
	isCompleted: boolean,
	workflowUrl: ?string,
	workflowResult: ?string,
};

export class WorkflowLoader
{
	/**
	 * @param taskIds The tasks the rows of those processes stand for. A list opened for a set of tasks
	 *   draws a row around the task of the set, and the parameters it was opened with do not reach an
	 *   action - so a row redrawn after a push says for itself which task it stands for, instead of
	 *   falling back to the one its list leads with.
	 */
	loadWorkflows(
		ids: WorkflowId[],
		taskIds: Array<number> = [],
	): Promise<LoadWorkflowsResponseData, Array<{ message: string }>>
	{
		return this.#runComponentAction('loadWorkflows', { ids, taskIds });
	}

	/** The counters of the person as a whole: what waits for them across every process they have. */
	loadCounters(): Promise<Object, Array<{ message: string }>>
	{
		return this.#runComponentAction('loadCounters');
	}

	#runComponentAction(action: string, data: Object = {}): Promise
	{
		return new Promise((resolve, reject) => {
			ajax.runComponentAction('bitrix:bizproc.user.processes', action, {
				mode: 'class',
				data,
			}).catch((response) => {
				reject(response);
			}).then((response) => {
				resolve(response);
			});
		});
	}
}
