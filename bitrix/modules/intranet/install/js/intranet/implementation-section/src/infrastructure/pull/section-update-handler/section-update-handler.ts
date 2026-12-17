import { Reflection, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import 'pull.client';

type PullSubscription = {
	moduleId: string,
	command: string,
	callback: (params: unknown) => Promise<void>,
};

type PullSubscriber = {
	subscribe: (params: PullSubscription) => () => void,
};

export class SectionUpdateHandler
{
	#pullClient: PullSubscriber | null;
	#unsubscribe: (() => void) | null = null;
	#disposed = false;
	#wasOffline = false;

	constructor(
		pullClient: PullSubscriber | null | undefined,
		private readonly execute: (payload: unknown) => Promise<unknown>,
	)
	{
		this.#pullClient = pullClient === undefined ? this.#getPullClient() : pullClient;
	}

	subscribe(): void
	{
		if (this.#disposed || this.#unsubscribe)
		{
			return;
		}
		this.#unsubscribe = this.#pullClient?.subscribe({
			moduleId: 'intranet',
			command: 'onImplementationSectionStepUpdated',
			callback: this.#handleUpdate,
		}) ?? null;
		EventEmitter.subscribe('onPullStatus', this.#handleStatus);
	}

	destroy(): void
	{
		this.#disposed = true;
		this.#unsubscribe?.();
		this.#unsubscribe = null;
		EventEmitter.unsubscribe('onPullStatus', this.#handleStatus);
	}

	#handleUpdate = async (payload: unknown): Promise<void> => {
		if (!this.#disposed)
		{
			await this.execute(payload);
		}
	};

	#handleStatus = (event: { getData: () => unknown[] | null }): void => {
		const [status] = event.getData() ?? [];
		if (status === 'online')
		{
			if (this.#wasOffline)
			{
				this.#wasOffline = false;
				void this.#handleUpdate(null);
			}
		}
		else
		{
			this.#wasOffline = true;
		}
	};

	#getPullClient(): PullSubscriber | null
	{
		const pullClient = Reflection.getClass('BX.PULL') as PullSubscriber | null;

		return Type.isFunction(pullClient?.subscribe) ? pullClient : null;
	}
}
