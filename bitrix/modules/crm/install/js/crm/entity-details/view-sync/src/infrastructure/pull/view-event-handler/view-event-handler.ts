import { Reflection, Type } from 'main.core';
import 'pull.client';

import { type ViewEventParams } from '../../../feature/view-sync/view-sync';

type PullMessage = {
	command: string,
	params: unknown,
};

type PullClient = {
	subscribe(options: { moduleId: string, callback: (message: PullMessage) => void }): () => void,
	extendWatch(tag: string): void,
	clearWatch(tag: string): void,
};

export type ViewEventHandlerOptions = {
	viewTag: string,
	onViewEvent: (params: ViewEventParams) => void,
};

const EVENT_NAME = 'CARDVIEWCHANGED';

export class ViewEventHandler
{
	#viewTag: string;
	#onViewEvent: (params: ViewEventParams) => void;
	#unsubscribe: (() => void) | null = null;

	constructor(options: ViewEventHandlerOptions)
	{
		this.#viewTag = options.viewTag;
		this.#onViewEvent = options.onViewEvent;
	}

	subscribe(): void
	{
		if (this.#unsubscribe)
		{
			return;
		}

		const pull = this.#getPull();
		this.#unsubscribe = pull.subscribe({
			moduleId: 'crm',
			callback: (message: PullMessage): void => this.#onMessage(message),
		});
		pull.extendWatch(this.#viewTag);
	}

	switchViewTag(viewTag: string): void
	{
		if (!Type.isStringFilled(viewTag) || viewTag === this.#viewTag)
		{
			return;
		}

		this.destroy();
		this.#viewTag = viewTag;
		this.subscribe();
	}

	destroy(): void
	{
		if (!this.#unsubscribe)
		{
			return;
		}

		this.#unsubscribe();
		this.#unsubscribe = null;
		this.#getPull().clearWatch(this.#viewTag);
	}

	#onMessage(message: PullMessage): void
	{
		const params = message?.params as ViewEventParams;
		if (message?.command !== this.#viewTag || params?.eventName !== EVENT_NAME)
		{
			return;
		}

		this.#onViewEvent(params);
	}

	#getPull(): PullClient
	{
		return Reflection.getClass('BX.PULL') as unknown as PullClient;
	}
}
