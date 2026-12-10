import { type BaseEvent, type EventEmitter } from 'main.core.events';

import { EventType } from 'im.v2.const';

type VisibilityHandler = (isVisible: boolean) => void;
export type VisibilitySubscription = { stop: () => void };

const buildKey = (dialogId: string, messageId: number | string): string => `${dialogId}|${messageId}`;

/**
 * The emitter calls every handler of an event, and the message list keeps the whole loaded
 * history mounted, so a subscription per answer turns a single visibility event into a walk
 * over all of them. One dispatcher holds a single subscription for all answers of its emitter
 * and hands the event to the one answer it belongs to.
 */
class VisibilityDispatcher
{
	#emitter: EventEmitter;
	#handlers: Map<string, Set<VisibilityHandler>> = new Map();

	constructor(emitter: EventEmitter)
	{
		this.#emitter = emitter;
	}

	get isEmpty(): boolean
	{
		return this.#handlers.size === 0;
	}

	add(key: string, handler: VisibilityHandler): void
	{
		if (this.isEmpty)
		{
			this.#emitter.subscribe(EventType.dialog.onMessageIsVisible, this.#onVisible);
			this.#emitter.subscribe(EventType.dialog.onMessageIsNotVisible, this.#onNotVisible);
		}

		const handlers = this.#handlers.get(key) ?? new Set();
		handlers.add(handler);
		this.#handlers.set(key, handlers);
	}

	remove(key: string, handler: VisibilityHandler): void
	{
		const handlers = this.#handlers.get(key);
		if (!handlers)
		{
			return;
		}

		handlers.delete(handler);
		if (handlers.size === 0)
		{
			this.#handlers.delete(key);
		}

		if (this.isEmpty)
		{
			this.#emitter.unsubscribe(EventType.dialog.onMessageIsVisible, this.#onVisible);
			this.#emitter.unsubscribe(EventType.dialog.onMessageIsNotVisible, this.#onNotVisible);
		}
	}

	// fields, not methods: the same reference has to reach subscribe() and unsubscribe()
	#onVisible = (event: BaseEvent<{ messageId: number, dialogId: string }>): void => {
		this.#dispatch(event, true);
	};

	#onNotVisible = (event: BaseEvent<{ messageId: number, dialogId: string }>): void => {
		this.#dispatch(event, false);
	};

	#dispatch(event: BaseEvent<{ messageId: number, dialogId: string }>, isVisible: boolean): void
	{
		const { messageId, dialogId } = event.getData();
		this.#handlers.get(buildKey(dialogId, messageId))?.forEach((handler) => handler(isVisible));
	}
}

// Keyed by emitter: an embedded messenger runs its own Bitrix instance with its own emitter.
const dispatchers: Map<EventEmitter, VisibilityDispatcher> = new Map();

export const MessageVisibility = {
	subscribe(
		emitter: EventEmitter,
		dialogId: string,
		messageId: number | string,
		handler: VisibilityHandler,
	): VisibilitySubscription
	{
		const dispatcher = dispatchers.get(emitter) ?? new VisibilityDispatcher(emitter);
		dispatchers.set(emitter, dispatcher);

		const key = buildKey(dialogId, messageId);
		dispatcher.add(key, handler);

		return {
			stop: () => {
				dispatcher.remove(key, handler);
				if (dispatcher.isEmpty)
				{
					dispatchers.delete(emitter);
				}
			},
		};
	},
};
