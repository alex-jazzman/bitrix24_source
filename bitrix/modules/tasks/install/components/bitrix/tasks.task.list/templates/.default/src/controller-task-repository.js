import {Text, Type} from "main.core";
import {TaskCollection} from "tasks.task-model";

const START_WITHOUT_TOTAL_COUNT = -1;

// The predicate consumer only needs to know whether the task exists, so the id alone is enough.
// The server keeps this narrow select and does not widen it back to all fields.
const PREDICATE_SELECT = Object.freeze(['ID']);

// The context call form carries identifiers, so the arParams snapshot must stay empty in the
// same call: the server rejects a request that mixes both.
const EMPTY_SNAPSHOT = Object.freeze([]);

class ControllerTaskRepository
{
	#repository = {
		collectionNear: new Map(),
		collectionGrid: new Map(),
		collection: new TaskCollection(),
		collectionSiftThroughFilter: new TaskCollection(),
	};

	// Put only the commands the pack requested; the composition is derived from the accumulated
	// events rather than a constant batch of four commands.
	#internalize(fields, params, need)
	{
		const result = {};
		const taskIds = Type.isArrayFilled(fields.id) ? fields.id : [fields.id];

		if (need.siftThrough)
		{
			result.collectionSiftThroughFilter = {
				cmd: 'tasks.task.list',
				param: {
					...TaskCollection.internalize({
						id: fields.id,
						siftThroughFilter: {
							userId: fields.siftThroughFilter.userId,
							groupId: fields.siftThroughFilter.groupId,
						},
					}),
					select: PREDICATE_SELECT,
					start: START_WITHOUT_TOTAL_COUNT,
				},
			};
		}

		if (need.plain)
		{
			result.collection = {
				cmd: 'tasks.task.list',
				param: {
					...TaskCollection.internalize({
						id: fields.id,
					}),
					select: PREDICATE_SELECT,
					start: START_WITHOUT_TOTAL_COUNT,
				},
			};
		}

		if (need.rows)
		{
			result.collectionGrid = {
				cmd: 'tasks.task.getGridRows',
				param: {
					taskIds,
					navigation: null,
					arParams: EMPTY_SNAPSHOT,
					context: params.gridRowsContext,
				},
			};
		}

		if (need.near)
		{
			result.collectionNear = {
				cmd: 'tasks.task.getNearTasks',
				param: {
					taskIds,
					navigation: Type.isUndefined(params?.navigation) ? null : params.navigation,
					arParams: EMPTY_SNAPSHOT,
					context: params.nearTasksContext,
				},
			};
		}

		return result;
	}

	#buildQuery(items)
	{
		const result = {};

		Object.keys(items).forEach((inx) => {
			const item = items[inx];
			result[inx] = [item.cmd, item.param];
		});

		return result;
	}

	#init(type, items)
	{
		if (Object.keys(this.#repository).includes(type))
		{
			switch (type)
			{
				case 'collection':
				case 'collectionSiftThroughFilter':
					this.#repository[type].init(items.tasks)
					break;
				case 'collectionNear':
				case 'collectionGrid':
					Object.keys(items).forEach((id) =>
					{
						if (id > 0)
						{
							const row = {};
							row[id] = items[id];

							this.#repository[type].set(
								Text.toNumber(id),
								row
							)
						}
					});
					break;
			}
		}
	}

	// The composition is mandatory: a default would quietly build every command with an empty
	// context, and the server answers such a request with the rows of the default grid instead
	// of refusing it.
	//
	// A command that failed carries no result, and reading it would throw inside the batch callback:
	// the promise would stay pending forever and the caller waiting on it - the push queue - would
	// stop with it. Every outcome of the callback settles the promise instead.
	callByFilter(fields, params, need): Promise
	{
		return new Promise((resolve, reject) =>
		{
			const items = this.#internalize(fields, params, need);
			const sets = this.#buildQuery(items);

			if (Object.keys(sets).length <= 0)
			{
				// No command was composed (every need flag is false): resolve with the empty
				// repository instead of leaving the promise pending and never going to the network.
				resolve(this.get());

				return;
			}

			BX.rest.callBatch(
				sets,
				(result) => {
					try
					{
						const failed = [];

						Object.keys(sets).forEach((type) =>
						{
							const answer = result?.[type]?.answer ?? null;

							if (Type.isNil(answer?.result))
							{
								failed.push(`${type}: ${answer?.error_description ?? answer?.error ?? 'no result'}`);

								return;
							}

							this.#init(type, answer.result);
						});

						if (failed.length > 0)
						{
							reject(new Error(`tasks.task.list batch answered with no result - ${failed.join('; ')}`));

							return;
						}

						resolve(this.get());
					}
					catch (error)
					{
						reject(error);
					}
				}
			);
		});
	};

	get()
	{
		return this.#repository;
	}
}

export
{
	ControllerTaskRepository
}