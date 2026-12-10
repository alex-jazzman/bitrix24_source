import { Type } from 'main.core';
import { isActualWorkflow } from './comments-viewed';
import { type UserProcesses } from './user-processes';
import { type LoadWorkflowsResponseData, type WorkflowData, type WorkflowLoader } from './workflow-loader';
import { WorkflowRenderer } from './workflow-renderer';
import { type WorkflowViews } from './workflow-views';

type WorkflowId = string;
type TaskId = number;

/**
 * What the rows ask of the grid of the list. The grid belongs to `main.ui.grid` and the list keeps the marks
 * and the tasks of its rows, so the rows draw through the list instead of reaching for the grid themselves.
 */
export type WorkflowRowsGrid = {
	hasRealtime: () => boolean,
	isRowSelected: (id: WorkflowId) => boolean,
	selectRow: (id: WorkflowId) => void,
	removeRow: (id: WorkflowId) => void,
	appendRow: (row: { workflow: WorkflowData, renderer: WorkflowRenderer, insertAfter: ?WorkflowId }) => void,
};

/**
 * The renderers of the rows of the list and the redraw of the rows a push names. Every row is drawn by a
 * renderer made here, the rows of the first draw and the rows that come by a push alike, so all of them are
 * drawn in the one view the page is opened in.
 *
 * Kept apart from the list, which imports the extensions of the page: the harness of the unit tests of
 * a template cannot reach them, and the way of a pushed row has to be checked as it is.
 */
export class WorkflowRows
{
	#renderers: { [WorkflowId]: WorkflowRenderer } = {};
	#userProcesses: UserProcesses;
	#currentUserId: number;
	#useAirDesign: boolean;
	#getViews: () => WorkflowViews;
	#loader: WorkflowLoader;
	#grid: WorkflowRowsGrid;

	constructor(options: {
		userProcesses: UserProcesses,
		currentUserId: number,
		useAirDesign: boolean,
		getViews: () => WorkflowViews,
		loader: WorkflowLoader,
		grid: WorkflowRowsGrid,
	})
	{
		this.#userProcesses = options.userProcesses;
		this.#currentUserId = options.currentUserId;
		this.#useAirDesign = options.useAirDesign === true;
		this.#getViews = options.getViews;
		this.#loader = options.loader;
		this.#grid = options.grid;
	}

	/**
	 * Loads the processes a push names and draws their rows anew. `markedIds` are the rows the person had
	 * marked before they were taken off for the redraw.
	 */
	reload(ids: Array<WorkflowId>, taskIds: Array<TaskId>, markedIds: Array<WorkflowId> = []): Promise<void>
	{
		return (
			this.#loader
				.loadWorkflows(ids, taskIds)
				.then((response) => this.updateWorkflows(response, markedIds))
		);
	}

	updateWorkflows(response: LoadWorkflowsResponseData, markedIds: Array<WorkflowId> = []): void
	{
		const { workflows } = response.data;
		if (!Type.isArray(workflows))
		{
			// eslint-disable-next-line no-console
			console.warn('Unexpected response from server. Expected workflow.data to be an array');

			return;
		}

		if (!this.#grid.hasRealtime())
		{
			return;
		}

		let lastWorkflowId = null;
		workflows.forEach((workflow) => {
			if (isActualWorkflow(workflow, this.#currentUserId))
			{
				// pushes of one process that come together load it once each, and the answer that comes back
				// later finds the row the earlier one drew: the row is drawn anew instead of a second time,
				// and a mark the person put on it in between stays on it
				const wasMarked = (
					markedIds.includes(workflow.workflowId)
					|| this.#grid.isRowSelected(workflow.workflowId)
				);
				this.#grid.removeRow(workflow.workflowId);
				this.deleteRenderer(workflow.workflowId);

				this.#grid.appendRow({
					workflow,
					renderer: this.#createRenderer(workflow.workflowId, workflow),
					insertAfter: lastWorkflowId,
				});
				if (wasMarked)
				{
					this.#grid.selectRow(workflow.workflowId);
				}
				lastWorkflowId = workflow.workflowId;
			}
		});
	}

	/** The renderer of the row of a process: the one it is drawn with, or a new one. */
	getRenderer(workflow: WorkflowData): WorkflowRenderer
	{
		const workflowId = String(workflow.workflowId);

		return this.#renderers[workflowId] ?? this.#createRenderer(workflowId, workflow);
	}

	deleteRenderer(workflowId: WorkflowId): void
	{
		const renderer = this.#renderers[workflowId];
		if (renderer)
		{
			renderer.destroy();
			delete this.#renderers[workflowId];
		}
	}

	#createRenderer(workflowId: WorkflowId, workflow: WorkflowData): WorkflowRenderer
	{
		this.#renderers[workflowId] = new WorkflowRenderer({
			userProcesses: this.#userProcesses,
			currentUserId: this.#currentUserId,
			workflow,
			views: this.#getViews(),
			useAirDesign: this.#useAirDesign,
		});

		return this.#renderers[workflowId];
	}
}
