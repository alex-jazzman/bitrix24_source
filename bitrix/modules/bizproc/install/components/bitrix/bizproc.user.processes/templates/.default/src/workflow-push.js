type WorkflowId = string;

export type WorkflowPush = {
	eventName: string,
	items: Array<{ id: WorkflowId }>,
};

/** The rows of the list as a push about processes changes them. */
export type PushedRows = {
	hasRow: (id: WorkflowId) => boolean,
	isMarked: (id: WorkflowId) => boolean,
	remove: (id: WorkflowId) => void,
	// loads the processes and draws their rows anew, marking the ones named; settled either way
	redraw: (ids: Array<WorkflowId>, markedIds: Array<WorkflowId>) => Promise<mixed>,
	// the rows the push is about are settled: what is marked on the screen may have changed
	onSettled: () => void,
};

/**
 * Applies a push about processes to the rows of the list. A process deleted takes its row off the
 * screen; a process updated has its row taken off and drawn anew once it is read, with the mark the
 * person put on it; a process added gets a row unless it has one.
 *
 * The rows of a push change without any event of the grid, and the rereading of the list is held back
 * while rows are marked - so the list is told once the change is over. A row being drawn anew is not
 * over until it is back on the screen: the mark it carries must keep holding the rereading meanwhile.
 */
export function applyWorkflowPush(push: WorkflowPush, rows: PushedRows): void
{
	const { eventName, items } = push;
	let markedIds = [];

	if (eventName === 'DELETED' || eventName === 'UPDATED')
	{
		markedIds = items.map((workflow) => workflow.id).filter((id) => rows.isMarked(id));
		items.forEach((workflow) => rows.remove(workflow.id));
	}

	let ids = [];
	if (eventName === 'ADDED' || eventName === 'UPDATED')
	{
		ids = items.map((workflow) => workflow.id);
		if (eventName === 'ADDED')
		{
			ids = ids.filter((id) => !rows.hasRow(id));
		}
	}

	if (ids.length === 0)
	{
		rows.onSettled();

		return;
	}

	rows.redraw(ids, markedIds)
		.catch(() => {
			// the failure is the affair of the caller; the rows are settled all the same
		})
		.finally(() => rows.onSettled())
	;
}
