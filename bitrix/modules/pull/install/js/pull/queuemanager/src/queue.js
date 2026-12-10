import { Type } from 'main.core';
import { type ActionItem, type Callbacks, type Options, type QueueItem } from './queuetype';

const LOAD_ITEMS_DELAY = 5000;
const MAX_PENDING_ITEMS = 30;
const MAX_FAILED_CYCLES = 3;
const QUEUE_STATE = {
	idle: 'IDLE',
	scheduled: 'SCHEDULED',
	running: 'RUNNING',
};

export default class Queue
{
	#queue: Map<string, ActionItem> = new Map();
	#isFreeze: boolean = false;
	#loadItemsTimer: ?number = null;
	#state: string = QUEUE_STATE.idle;
	#pendingItems: QueueItem[] = [];
	#failureCount: number = 0;
	#callbacks: Callbacks;
	#loadItemsDelay: number = LOAD_ITEMS_DELAY;
	#maxPendingItems: number = MAX_PENDING_ITEMS;
	#generation: number = 0;

	constructor(options: Options)
	{
		if (Type.isPlainObject(options.callbacks))
		{
			this.#callbacks = options.callbacks;
		}

		if (Type.isNumber(options.loadItemsDelay))
		{
			this.#loadItemsDelay = options.loadItemsDelay;
		}

		if (Type.isNumber(options.maxPendingItems))
		{
			this.#maxPendingItems = options.maxPendingItems;
		}
	}

	loadItem(ignoreProgressStatus: boolean = false, ignoreDelay: boolean = false): void
	{
		this.#schedule(ignoreDelay ? 0 : this.#loadItemsDelay, ignoreDelay);
	}

	#schedule(delay: number, force: boolean = false): void
	{
		if (this.#state === QUEUE_STATE.running)
		{
			return;
		}

		if (this.#state === QUEUE_STATE.scheduled)
		{
			if (!force)
			{
				return;
			}

			if (this.#loadItemsTimer !== null)
			{
				clearTimeout(this.#loadItemsTimer);
			}
		}

		this.#state = QUEUE_STATE.scheduled;
		this.#loadItemsTimer = setTimeout(
			() => this.loadItemHandler(),
			delay,
		);
	}

	loadItemHandler(ignoreProgressStatus: boolean = false): void
	{
		this.#loadItemsTimer = null;
		if (this.#isInaccessibleQueue())
		{
			this.#state = QUEUE_STATE.idle;

			return;
		}

		if (!Type.isArrayFilled(this.#pendingItems))
		{
			this.#pendingItems = this.getAllAsArray();
			this.#queue.clear();
		}

		if (!Type.isArrayFilled(this.#pendingItems))
		{
			this.#state = QUEUE_STATE.idle;

			return;
		}

		this.#state = QUEUE_STATE.running;
		const generation = this.#generation;
		const items = this.#pendingItems;

		this.#createPreparePromise(items)
			.then(
				() => {
					if (this.#isActualCycle(generation, items))
					{
						this.process(items, generation);
					}
				},
				() => this.doNothingOnError(generation, items),
			)
			.catch(() => this.doNothingOnError(generation, items))
		;
	}

	#createPreparePromise(items: QueueItem[]): Promise<void>
	{
		const { onBeforeExecute } = this.#callbacks;
		if (this.#failureCount > 0 || !Type.isFunction(onBeforeExecute))
		{
			return Promise.resolve();
		}

		try
		{
			return Promise.resolve(onBeforeExecute(items));
		}
		catch (error)
		{
			return Promise.reject(error);
		}
	}

	#isInaccessibleQueue(): boolean
	{
		return (document.hidden || this.isOverflow() || this.#isFrozen());
	}

	process(items: QueueItem[], generation: number = this.#generation): void
	{
		if (!this.#isActualCycle(generation, items))
		{
			return;
		}

		const { onExecute } = this.#callbacks;
		if (Type.isFunction(onExecute))
		{
			Promise.resolve()
				.then(() => onExecute(items))
				.then(
					() => this.loadNextOnSuccess(generation, items),
					() => this.doNothingOnError(generation, items),
				)
				.catch(() => this.doNothingOnError(generation, items))
			;
		}
		else
		{
			this.loadNextOnSuccess(generation, items);
		}
	}

	loadNextOnSuccess(generation: number = this.#generation, items: QueueItem[] = this.#pendingItems): void
	{
		if (!this.#isActualCycle(generation, items))
		{
			return;
		}

		this.#loadItemsTimer = null;
		this.#pendingItems = [];
		this.#failureCount = 0;
		this.#state = QUEUE_STATE.idle;

		if (!this.isEmpty())
		{
			this.loadItem();
		}
	}

	doNothingOnError(generation: number = this.#generation, items: QueueItem[] = this.#pendingItems): void
	{
		if (!this.#isActualCycle(generation, items))
		{
			return;
		}

		this.#loadItemsTimer = null;
		this.#failureCount++;
		this.#state = QUEUE_STATE.idle;

		if (this.#failureCount <= MAX_FAILED_CYCLES)
		{
			this.loadItem();

			return;
		}

		this.#pendingItems = [];
		this.#failureCount = 0;

		if (!this.isEmpty())
		{
			this.loadItem();
		}
	}

	#isActualCycle(generation: number, items: QueueItem[]): boolean
	{
		return (this.#generation === generation && this.#pendingItems === items);
	}

	push(id: string, item: ActionItem): Queue
	{
		if (this.has(id))
		{
			this.delete(id);
		}

		this.#queue.set(id, item);

		return this;
	}

	getAllAsArray(): QueueItem[]
	{
		return Array.from(
			this.#queue,
			([id, data]) => ({ id, data }),
		);
	}

	delete(id: string): void
	{
		this.#queue.delete(id);
	}

	has(id: string): boolean
	{
		return this.#queue.has(id);
	}

	clear(): void
	{
		this.#generation++;

		if (this.#loadItemsTimer !== null)
		{
			clearTimeout(this.#loadItemsTimer);
		}

		this.#queue.clear();
		this.#pendingItems = [];
		this.#failureCount = 0;
		this.#loadItemsTimer = null;
		this.#state = QUEUE_STATE.idle;
	}

	isOverflow(): boolean
	{
		return (this.#queue.size > this.#maxPendingItems);
	}

	isEmpty(): boolean
	{
		return (this.#queue.size === 0 && this.#pendingItems.length === 0);
	}

	freeze(): void
	{
		this.#isFreeze = true;
	}

	unfreeze(): void
	{
		this.#isFreeze = false;
	}

	#isFrozen(): boolean
	{
		return this.#isFreeze;
	}

	getLoadItemsDelay(): number
	{
		return this.#loadItemsDelay;
	}
}
