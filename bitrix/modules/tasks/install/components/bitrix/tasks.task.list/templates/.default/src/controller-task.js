import {ControllerTaskEvent} from "./controller-task-event"
import {ControllerTaskRepository} from "./controller-task-repository"
import {Action} from "./controller-task-action";

// Predicate branch of the visibility check: the sift-through variant runs the saved
// filter of the view, the plain one runs by ids only. NONE means the event needs no
// visibility check at all.
const Predicate = Object.freeze({
	SIFT_THROUGH: 'siftThrough',
	PLAIN: 'plain',
	NONE: 'none',
});

// The branch is constant within a page for every event but comment_add: it compares the
// owner of the page with the current user.
function pageBranch(context)
{
	return context.ownerId === context.userId ? Predicate.SIFT_THROUGH : Predicate.PLAIN;
}

function silentRequirement()
{
	return {predicate: Predicate.NONE, rows: false, near: false};
}

// Keep only the identifiers the server actually reads (isset), dropping undefined and null.
// Zero and empty string are meaningful (e.g. GROUP_ID === 0) and are preserved.
function compactContext(source)
{
	const result = {};

	Object.keys(source).forEach((key) => {
		if (source[key] !== undefined && source[key] !== null)
		{
			result[key] = source[key];
		}
	});

	return result;
}

// Maps a single push event to the commands its request needs. The neighbours leave the main
// request for every event but user_option_changed; for the others they are fetched separately
// after the predicate answer, only when the row is not in the grid yet (see placeToNearTasks).
//
// Every branch mirrors the gate of its handler literally: a condition read as truthy here while
// the handler compares with false would send a request nobody reads. The payload is reached
// through optional access - a malformed one must leave the pack silent, not throw before the
// request and hang the whole push queue.
function requirement(event, context)
{
	const params = event.actionParams;

	switch (event.action)
	{
		case Action.TASK_ADD:
			return params?.params?.addCommentExists === false
				? {predicate: pageBranch(context), rows: true, near: false}
				: silentRequirement();

		case Action.TASK_UPDATE:
			return params?.params?.updateCommentExists === false
				? {predicate: pageBranch(context), rows: true, near: false}
				: silentRequirement();

		case Action.TASK_TIMER_START:
		case Action.TASK_TIMER_STOP:
			return {predicate: pageBranch(context), rows: true, near: false};

		// The handler drops a comment that does not belong to this list, so no request is composed
		// for it either. Only the side-effect-free part of its gate is mirrored: the message
		// deduplication of checkComment answers once and stays in the handler.
		case Action.COMMENT_ADD:
			if (!context.isCommentOfThisList(params))
			{
				return silentRequirement();
			}

			return {
				predicate: (params.isCompleteComment === false || Number(params.ownerId) === context.userId)
					? Predicate.SIFT_THROUGH
					: Predicate.PLAIN,
				rows: true,
				near: false,
			};

		// The markup is demanded unconditionally: the exact demand depends on the changed
		// option, and parsing it before the request would tie the batch to the payload format.
		// The move on a pin change is known up front, so the neighbours stay in the main request.
		case Action.USER_OPTION_CHANGED:
			return {predicate: Predicate.NONE, rows: true, near: true};

		case Action.TASK_VIEW:
			return {predicate: Predicate.NONE, rows: true, near: false};

		case Action.TASK_REMOVE:
		default:
			return silentRequirement();
	}
}

class ControllerTask
{
	// The composition of the request is the union of the demands of the pack: requirements are
	// unioned, not chosen, so a mixed pack keeps both predicate branches.
	static composeRequest(items, context)
	{
		const need = {siftThrough: false, plain: false, rows: false, near: false};

		items.forEach((item) => {
			const demand = requirement(item.data, context);
			need.siftThrough = need.siftThrough || (demand.predicate === Predicate.SIFT_THROUGH);
			need.plain = need.plain || (demand.predicate === Predicate.PLAIN);
			need.rows = need.rows || demand.rows;
			need.near = need.near || demand.near;
		});

		return need;
	}

	// True when no event of the pack reads the answer, so no request is sent.
	static isNoRequest(need)
	{
		return !need.siftThrough && !need.plain && !need.rows && !need.near;
	}

	// The row markup call carries identifiers instead of the arParams snapshot; the server
	// rebuilds the filter and the sorting from them. USER_ID means only "whose list is shown":
	// it selects the per-user joins of the query (pinning, mute, viewed). The access subject
	// is the current user in both call forms.
	static gridRowsContext(context)
	{
		const params = context.arParams;

		return compactContext({
			GRID_ID: params.GRID_ID,
			FILTER_ID: params.FILTER_ID,
			USER_ID: params.USER_ID,
			GROUP_ID: params.GROUP_ID,
			CONTEXT: params.CONTEXT,
			FLOW_MY_TASKS: params.FLOW_MY_TASKS,
			relationToId: params.relationToId,
			relationType: params.relationType,
		});
	}

	// The neighbours call rebuilds the filter and the sorting from the grid id. A relation view
	// (subtasks, related tasks) owns both: its default sorting is by title and its list is limited
	// to the relation, so its identifiers travel too - otherwise the neighbours would be looked up
	// in the whole list, in the wrong order.
	// The project view travels as well: it switches the grouping off for the page render only, in
	// request memory, so without it the server would order the neighbours by a key the page never had.
	static nearTasksContext(context)
	{
		const params = context.arParams;

		return compactContext({
			GRID_ID: params.GRID_ID,
			USER_ID: params.USER_ID,
			GROUP_ID: params.GROUP_ID,
			PROJECT_VIEW: params.PROJECT_VIEW,
			relationToId: params.relationToId,
			relationType: params.relationType,
		});
	}

	static getRepository(items, context, need): Promise
	{
		const taskRepository = new ControllerTaskRepository();

		// The push queue deduplicates by the task+event pair, so two events on the
		// same task yield two identical ids. Set keeps the first-appearance order.
		const taskIds = [...new Set(items.map((item) => item.data.id))];

		const request = need || ControllerTask.composeRequest(items, context);

		return new Promise((resolve, reject) => {
			if (ControllerTask.isNoRequest(request))
			{
				resolve(taskRepository.get());

				return;
			}

			taskRepository.callByFilter(
				{
					id: taskIds,
					siftThroughFilter: {
						userId: context.ownerId,
						groupId: context.groupId,
					},
				},
				{
					gridRowsContext: ControllerTask.gridRowsContext(context),
					nearTasksContext: ControllerTask.nearTasksContext(context),
					navigation: {
						pageNumber: context.getPageNumber(),
						pageSize: context.getPageSize(),
					},
				},
				request,
			)
				.then(() => {
					resolve(taskRepository.get());
				})
				.catch(reject)
			;
		});
	}

	static emitByCollectionEventImitterEventsAsync(items)
	{
		const eventLib = new ControllerTaskEvent();

		const params = ControllerTask.prepareByPoolToEmit(items);

		return new Promise((resolve, reject) =>
		{
			eventLib.batchEmitByParams(params)
				.then(() => resolve())
		})
	}

	static getItemsByType(poolItems, type)
	{
		const result = [];

		Object.keys(poolItems).forEach((key) => {
			const poolItem = poolItems[key];

			if (Object.keys(poolItem)[0] === type)
			{
				result.push(poolItem[type].fields)
			}
		})

		return result;
	}

	static sortedById(items)
	{
		items.sort((l,r) => l.id > r.id
			? 1
			: (r.id < r.id
				? -1
				: 0)
		);
		
		return items;
	}

	static prepareByPoolToEmit(items)
	{
		const result = [];
		const action = Action.USER_OPTION_CHANGED;

		Object.keys(items).forEach((key) => {
			const item = items[key];

			const poolItems = item['default'].fields.params.items;
			const repository = item['default'].fields.params.repository;

			let poolItem = {};
			const sortedItems = ControllerTask.sortedById(
				ControllerTask.getItemsByType(poolItems, action));

			Object.keys(poolItems).forEach((key) => {

				if (Object.keys(poolItems[key])[0] === action)
				{
					// ORDER actions user_option_changed BY ASC
					poolItem = {[action]: {fields: sortedItems.shift()}}
				}
				else
				{
					poolItem = poolItems[key];
				}

				result.push({poolItem, repository})
			})
		})
		// console.log('collection', result);
		return result;
	}
}

export
{
	ControllerTask
}