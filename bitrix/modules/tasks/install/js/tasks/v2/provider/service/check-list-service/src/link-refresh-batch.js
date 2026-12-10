import { Runtime } from 'main.core';

// The events of the channel come from outside and carry the fact alone, so there is no series of edits of a user
// to wait out: the window only has to glue together the burst of one change.
const DebounceDelay = 500;

/**
 * Per-task set of checklist items whose link has gone stale.
 *
 * The set is the whole state: the caller marks items and waits for nothing, so the batch owes it neither a promise
 * nor a state to roll back to. Every task has a window of its own, so a burst of events over one task ends in a
 * single read no matter how many items it named.
 */
export class LinkRefreshBatch
{
	#flush: (taskId: number) => Promise<void>;
	#itemIds: { [taskId: number]: Set<number> } = {};
	#debounced: { [taskId: number]: Function } = {};

	constructor(flush: (taskId: number) => Promise<void>)
	{
		this.#flush = flush;
	}

	add(taskId: number, itemIds: number[]): void
	{
		this.#itemIds[taskId] ??= new Set();
		itemIds.forEach((itemId) => this.#itemIds[taskId].add(itemId));

		this.#debounced[taskId] ??= Runtime.debounce(this.#flush, DebounceDelay);
		this.#debounced[taskId](taskId);
	}

	takePending(taskId: number): Set<number>
	{
		const itemIds = this.#itemIds[taskId] ?? new Set();
		delete this.#itemIds[taskId];

		return itemIds;
	}

	/**
	 * Gives back the items of a read that failed. No window is opened over them: the next event of the same task
	 * is what tries them again.
	 */
	restore(taskId: number, itemIds: Set<number>): void
	{
		this.#itemIds[taskId] ??= new Set();
		itemIds.forEach((itemId) => this.#itemIds[taskId].add(itemId));
	}

	clearTask(taskId: number): void
	{
		delete this.#itemIds[taskId];
	}
}
