import { Runtime } from 'main.core';
import { idUtils, type TaskId } from 'tasks.v2.lib.id-utils';

const DebounceDelay = 1500;

export type TakenBatch = {
	checkListIds: ?Set<number>,
	originalStates: Map<number, boolean>,
	promise: ?Promise<void>,
};

/**
 * Per-task queue of checklist items waiting for one status endpoint (complete or renew).
 * Keeps the pending ids, the states to roll back to and the promise callers await, so that
 * the two opposite operations do not have to juggle parallel maps.
 */
export class StatusBatch
{
	#flush: (taskId: TaskId) => Promise<void>;
	#checkListIds: { [taskId: string]: Set<number> } = {};
	#originalStates: { [taskId: string]: Map<number, boolean> } = {};
	#promises: { [taskId: string]: Promise<void> } = {};
	#inFlightPromises: { [taskId: string]: Promise<void> } = {};
	#debounced: { [taskId: string]: Function } = {};

	constructor(flush: (taskId: TaskId) => Promise<void>)
	{
		this.#flush = flush;
	}

	add(taskId: TaskId, checkListId: number, originalState: boolean): Promise<void>
	{
		this.#checkListIds[taskId] ??= new Set();
		this.#checkListIds[taskId].add(checkListId);

		this.#originalStates[taskId] ??= new Map();
		this.#originalStates[taskId].set(checkListId, originalState);

		this.#promises[taskId] ??= new Resolvable();

		this.#debounced[taskId] ??= this.#createDebounced();
		this.#debounced[taskId](taskId);

		return this.#promises[taskId];
	}

	remove(taskId: TaskId, checkListId: number): void
	{
		const checkListIds = this.#checkListIds[taskId];
		if (!checkListIds?.delete(checkListId))
		{
			return;
		}

		this.#originalStates[taskId]?.delete(checkListId);
		if (this.#originalStates[taskId]?.size === 0)
		{
			delete this.#originalStates[taskId];
		}

		if (checkListIds.size > 0)
		{
			return;
		}

		delete this.#checkListIds[taskId];
		const promise = this.#promises[taskId];
		delete this.#promises[taskId];
		promise?.resolve();
	}

	takePending(taskId: TaskId): TakenBatch
	{
		const checkListIds = this.#checkListIds[taskId];
		delete this.#checkListIds[taskId];

		const originalStates = this.#originalStates[taskId] ?? new Map();
		delete this.#originalStates[taskId];

		const promise = this.#promises[taskId];
		delete this.#promises[taskId];

		return { checkListIds, originalStates, promise };
	}

	getOriginalState(taskId: TaskId, checkListId: number): ?boolean
	{
		return this.#originalStates[taskId]?.get(checkListId);
	}

	getPendingSize(taskId: TaskId): number
	{
		return this.#checkListIds[taskId]?.size ?? 0;
	}

	getPromise(taskId: TaskId): ?Promise<void>
	{
		return this.#promises[taskId];
	}

	markInFlight(taskId: TaskId, promise: ?Promise<void>): void
	{
		this.#inFlightPromises[taskId] = promise;
	}

	clearInFlight(taskId: TaskId, promise: ?Promise<void>): void
	{
		if (this.#inFlightPromises[taskId] === promise)
		{
			delete this.#inFlightPromises[taskId];
		}
	}

	getInFlight(taskId: TaskId): ?Promise<void>
	{
		return this.#inFlightPromises[taskId];
	}

	getTaskIds(): TaskId[]
	{
		const taskIds = new Set([
			...Object.keys(this.#checkListIds),
			...Object.keys(this.#inFlightPromises),
		]);

		return [...taskIds].map((taskId) => (
			idUtils.isTemplate(taskId) ? taskId : Number(taskId)
		));
	}

	clear(taskId: TaskId): void
	{
		delete this.#checkListIds[taskId];
		delete this.#originalStates[taskId];
		delete this.#inFlightPromises[taskId];

		const promise = this.#promises[taskId];
		delete this.#promises[taskId];
		promise?.resolve();
	}

	#createDebounced(): Function
	{
		const debounced = Runtime.debounce(async (taskId: TaskId) => {
			try
			{
				await this.#flush(taskId);
			}
			finally
			{
				if (this.#debounced[taskId] === debounced && !this.#checkListIds[taskId])
				{
					delete this.#debounced[taskId];
				}
			}
		}, DebounceDelay);

		return debounced;
	}
}

function Resolvable(): Promise
{
	const promise = new Promise((resolve, reject) => {
		this.resolve = resolve;
		this.reject = reject;
	});

	promise.resolve = this.resolve;
	promise.reject = this.reject;

	return promise;
}
