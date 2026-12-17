import { Text } from 'main.core';
import { QueueManager } from 'pull.queuemanager';
import { Module } from 'booking.const';

import { BookingPullHandler } from './handler/booking-pull-handler';
import { BasePullHandler } from './handler/base-pull-handler';
import { CountersPullHandler } from './handler/counters-pull-handler';
import { MessagePullHandler } from './handler/message-pull-handler';
import { ResourcePullHandler } from './handler/resource-pull-handler';
import { ResourceTypePullHandler } from './handler/resource-type-pull-handler';
import { WaitListItemPullHandler } from './handler/wait-list-item-pull-handler';
import {
	type ForeignQueueManagerOptions,
	type Params,
	type PullEvent,
	type QueueItem,
	type QueueManagerOptions,
} from './types';

export class BookingPullManager
{
	#params: Params;
	#loadItemsDelay: number = 500;

	#handlers: Set<BasePullHandler>;

	constructor(params: Params)
	{
		this.#params = params;

		this.#handlers = new Set([
			new BookingPullHandler(),
			new ResourcePullHandler(),
			new ResourceTypePullHandler(),
			new CountersPullHandler(),
			new MessagePullHandler(),
			new WaitListItemPullHandler(),
		]);
	}

	initQueueManager(): QueueManager
	{
		const options: QueueManagerOptions = {
			moduleId: Module.Booking,
			userId: this.#params.currentUserId,
			config: {
				loadItemsDelay: this.#loadItemsDelay,
			},
			additionalData: {},
			events: {
				onBeforePull: (baseEvent: PullEvent) => {
					this.#onBeforePull(baseEvent);
				},
				onPull: (baseEvent: PullEvent) => {
					this.#onPull(baseEvent);
				},
			},
			callbacks: {
				onBeforeQueueExecute: (items: QueueItem[]) => {
					return this.#onBeforeQueueExecute(items);
				},
				onQueueExecute: (items: QueueItem[]) => {
					return this.#onQueueExecute(items);
				},
				onReload: () => {
					this.#onReload();
				},
			},
		};

		return new QueueManager(options as unknown as ForeignQueueManagerOptions);
	}

	#onBeforePull(baseEvent: PullEvent): void
	{
		const { pullData: { command, params } } = baseEvent.data;

		for (const handler of this.#handlers)
		{
			handler.getMap()[command]?.(params);
		}
	}

	#onPull(baseEvent: PullEvent): void
	{
		const { pullData: { command, params }, promises } = baseEvent.data;

		for (const handler of this.#handlers)
		{
			if (handler.getDelayedMap()[command])
			{
				promises.push(
					Promise.resolve({
						data: {
							id: params.entityId ?? Text.getRandom(),
							command,
							params,
						},
					}),
				);
			}
		}
	}

	#onBeforeQueueExecute(items: QueueItem[]): Promise<void>
	{
		return Promise.resolve();
	}

	async #onQueueExecute(items: QueueItem[]): Promise<void>
	{
		await this.#executeQueue(items);
	}

	#onReload(): void
	{}

	#executeQueue(items: QueueItem[]): Promise<void>
	{
		return new Promise((resolve) => {
			items.forEach((item: QueueItem) => {
				const { data: { command, params } } = item;

				for (const handler of this.#handlers)
				{
					handler.getDelayedMap()[command]?.(params);
				}
			});

			resolve();
		});
	}
}
