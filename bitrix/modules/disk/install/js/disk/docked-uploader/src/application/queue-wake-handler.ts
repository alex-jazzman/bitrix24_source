import { Type } from 'main.core';

// EVENT-01 addressing, repeated from the handler of the graph itself
// (internal/infrastructure/pull/queue-pull-handler): a module id and a command name are all
// a cold page needs to hear that a queue of this user moved, and they cost it no import.
const PULL_MODULE_ID = 'disk';
const PULL_COMMAND = 'diskDockedUploadQueueCommand';

// The part of the EVENT-01 payload a cold page reads. It applies none of it - the graph does
// that - and only needs to tell a queue transition from a message that carries no queue.
type QueueEventPayload = { queueId?: unknown };

/**
 * The whole pull subscription of a cold page (AC-065). It holds one callback and nothing
 * else - no model, no components - so the page that never uploads anything still pays for
 * the showcase alone. Applying the event is not its business: the graph it wakes restores
 * the queues, and every event after that belongs to the graph's own handler.
 */
export class QueueWakeHandler
{
	#wake: () => void;

	constructor(wake: () => void)
	{
		this.#wake = wake;
	}

	getModuleId(): string
	{
		return PULL_MODULE_ID;
	}

	getMap(): Record<string, (params: unknown) => void>
	{
		return { [PULL_COMMAND]: this.#handleQueueEvent };
	}

	// The same shape the graph's own handler demands before it applies an event
	// (internal/infrastructure/pull/queue-pull-handler). Here it buys more than there: a wake
	// costs the cold page the whole lazy graph and a restore request, so a message that names
	// no queue must not buy either.
	#handleQueueEvent = (params: unknown): void => {
		if (!Type.isPlainObject(params))
		{
			return;
		}

		if (!Type.isStringFilled((params as QueueEventPayload).queueId))
		{
			return;
		}

		this.#wake();
	};
}
