import { Event } from 'main.core';

import { createEnvelope, FRAME_ORIGIN, parseEnvelope, type MessagePayload } from './protocol';

export type BridgeHandler = (payload: MessagePayload) => void;

export type BridgeOptions = {
	frame: HTMLIFrameElement,
	blockId: number,
	handlers: Record<string, BridgeHandler>,
};

/**
 * Transport between the editor and one sandboxed frame.
 *
 * A message is routed by the identity of the frame window, never by data of the message itself:
 * a foreign window, a foreign origin or an envelope of another block is dropped before any handler
 * is called. The set of handlers is at the same time the list of accepted actions.
 */
export class CustomCodeBridge
{
	#frame: HTMLIFrameElement;
	#blockId: number;
	#handlers: Record<string, BridgeHandler>;
	#actions: ReadonlyArray<string>;
	#listening: boolean = false;

	constructor(options: BridgeOptions)
	{
		this.#frame = options.frame;
		this.#blockId = options.blockId;
		this.#handlers = options.handlers;
		this.#actions = Object.keys(options.handlers);
	}

	start(): void
	{
		if (this.#listening)
		{
			return;
		}

		Event.bind(window, 'message', this.#handleMessage);
		this.#listening = true;
	}

	destroy(): void
	{
		if (!this.#listening)
		{
			return;
		}

		Event.unbind(window, 'message', this.#handleMessage);
		this.#listening = false;
	}

	send(action: string, payload: MessagePayload): void
	{
		const target: Window | null = this.#frame.contentWindow;
		if (target === null)
		{
			return;
		}

		// an opaque origin cannot be addressed by name, so the target is a wildcard; the envelope
		// carries the render mode and the known markers only, there is nothing to leak
		target.postMessage(createEnvelope(this.#blockId, action, payload), '*');
	}

	#handleMessage = (event: MessageEvent): void => {
		const source: Window | null = this.#frame.contentWindow;
		if (source === null || event.source !== source || event.origin !== FRAME_ORIGIN)
		{
			return;
		}

		const envelope = parseEnvelope(event.data, this.#blockId, this.#actions);
		if (envelope === null)
		{
			return;
		}

		this.#handlers[envelope.action](envelope.payload);
	};
}
