import { Text, Type } from 'main.core';

import { type LoadWorkflowsResponseData, type WorkflowData } from './workflow-loader';

type WorkflowId = string;

/**
 * Whether the list holds a process: a task of the person waits in it, a comment is unread, or the person
 * started it and it still runs.
 */
export function isActualWorkflow(workflow: WorkflowData, currentUserId: number): boolean
{
	return Boolean(
		workflow.taskCnt > 0
		|| workflow.commentCnt > 0
		|| (
			workflow.startedById === currentUserId
			&& workflow.isCompleted === false
		),
	);
}

/**
 * Counts a drawn row in the counters of the page: the panel of a group sums them, and a push
 * `commentsViewed` rereads the rows they show unread comments for. A row drawn by the server and a row
 * drawn anew by a push are counted alike - otherwise a comment that came while the list was open would
 * stay on the screen after the discussions are read.
 */
export function rememberRowCounters(
	rowCounters: Map<WorkflowId, { taskCnt: number, commentCnt: number }>,
	workflow: WorkflowData,
): void
{
	rowCounters.set(String(workflow.workflowId), {
		taskCnt: Text.toInteger(workflow.taskCnt),
		commentCnt: Text.toInteger(workflow.commentCnt),
	});
}

/** The pushes carrying the unread comments of the person across the whole portal (`counter.allUnread`). */
const UNREAD_COMMENTS_COMMANDS = ['comment', 'commentsViewed'];

/**
 * Follows the count of the unread comments of the portal: a new comment and the discussions read
 * wholesale both carry it anew. Over a group nothing is followed - the panel there counts the rows it
 * shows, and the count of the portal would replace it with a number about something else.
 */
export function subscribeToUnreadComments(options: {
	pull: { subscribe: (options: Object) => mixed },
	isGroupSurface: boolean,
	apply: (allUnread: number) => void,
}): void
{
	if (options.isGroupSurface)
	{
		return;
	}

	const callback = (params) => {
		const allUnread: number | null = params?.counter?.allUnread ?? null;
		if (allUnread !== null)
		{
			options.apply(allUnread);
		}
	};

	UNREAD_COMMENTS_COMMANDS.forEach((command) => {
		options.pull.subscribe({ moduleId: 'bizproc', command, callback });
	});
}

/**
 * The answer of the list to the push `bizproc:commentsViewed` - the discussions of the person read
 * wholesale, every chat or a folder of them. The push names no process, so the rows of the page still
 * showing unread comments are reread in one load; no such row - nothing is asked.
 *
 * The surface of a group rereads only the rows it has drawn, the same rule its pushes `workflow` follow:
 * it shows the group it was opened for and grows no other row.
 *
 * A reread row is drawn anew by the path of a push `UPDATED`, which keeps a mark put on it. That push takes
 * its rows off before the load and draws back the actual ones; here the rows stay on the screen until the
 * answer comes, so that the mark survives, and the rows the answer no longer holds in the list go then.
 */
export function reloadRowsWithUnreadComments(options: {
	rowCounters: Map<WorkflowId, { commentCnt: number }>,
	isGroupSurface: boolean,
	hasRow: (id: WorkflowId) => boolean,
	load: (ids: Array<WorkflowId>) => Promise<LoadWorkflowsResponseData>,
	isActual: (workflow: WorkflowData) => boolean,
	remove: (id: WorkflowId) => void,
	redraw: (response: LoadWorkflowsResponseData) => void,
}): Promise<void>
{
	const ids = [];
	options.rowCounters.forEach((counters, id) => {
		if (counters.commentCnt > 0 && (!options.isGroupSurface || options.hasRow(id)))
		{
			ids.push(id);
		}
	});

	if (ids.length === 0)
	{
		return Promise.resolve();
	}

	return options.load(ids).then((response: LoadWorkflowsResponseData) => {
		const workflows = response?.data?.workflows;
		if (Type.isArray(workflows))
		{
			const actualIds = new Set(
				workflows
					.filter((workflow) => options.isActual(workflow))
					.map((workflow) => workflow.workflowId),
			);

			ids
				.filter((id) => !actualIds.has(id))
				.forEach((id) => options.remove(id))
			;
		}

		options.redraw(response);
	});
}
