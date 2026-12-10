import { Text } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';

import { QueueManager } from 'pull.queuemanager';
import type { ActionItem } from 'pull.queuemanager';

import { EventName, Module } from 'tasks.v2.const';
import { idUtils } from 'tasks.v2.lib.id-utils';

import { CheckListLinkPullHandler } from './check-list-link-pull-handler/check-list-link-pull-handler';
import { CheckListPullHandler } from './check-list-pull-handler/check-list-pull-handler';
import { ResultsPullHandler } from './results-pull-handler/results-pull-handler';
import { ScrumPullHandler } from './scrum-pull-handler/scrum-pull-handler';
import { TagsPullHandler } from './tags-pull-handler/tags-pull-handler';
import { TaskPullHandler } from './task-pull-handler/task-pull-handler';
import type { BasePullHandler } from './handler/base-pull-handler';

type Params = {
	currentUserId: number,
};

type TemplatePullParams = {
	TEMPLATE_ID?: number | string,
	TEMPLATE_TITLE?: string,
};

type TaskPullParams = {
	TASK_ID?: number | string,
	FORKED_BY_TEMPLATE_ID?: number | string,
};

const TemplatePullCommand = Object.freeze({
	Add: 'template_add',
	Update: 'template_update',
});

const TaskPullCommand = Object.freeze({
	Update: 'task_update',
});

export class PullManager
{
	#params: Params;
	#loadItemsDelay: number = 500;

	#handlers: Set<BasePullHandler>;

	constructor(params: Params)
	{
		this.#params = params;

		this.#handlers = new Set([
			new CheckListLinkPullHandler(),
			new CheckListPullHandler(),
			new ResultsPullHandler(),
			new ScrumPullHandler(),
			new TagsPullHandler(),
			new TaskPullHandler(),
		]);
	}

	initQueueManager(): QueueManager
	{
		return new QueueManager({
			moduleId: Module.Tasks,
			userId: this.#params.currentUserId,
			config: {
				loadItemsDelay: this.#loadItemsDelay,
			},
			additionalData: {},
			events: {
				onBeforePull: (baseEvent: BaseEvent) => {
					this.#onBeforePull(baseEvent);
				},
				onPull: (baseEvent: BaseEvent) => {
					this.#onPull(baseEvent);
				},
			},
			callbacks: {
				onBeforeQueueExecute: (items: Array<ActionItem>) => {
					return this.#onBeforeQueueExecute(items);
				},
				onQueueExecute: (items: Array<ActionItem>) => {
					return this.#onQueueExecute(items);
				},
				onReload: () => {
					this.#onReload();
				},
			},
		});
	}

	#onBeforePull(baseEvent: BaseEvent): void
	{
		const { pullData: { command, params } } = baseEvent.data;

		this.#handleTemplatePull(command, params);
		this.#handleReplicationTaskPull(command, params);

		for (const handler of this.#handlers)
		{
			handler.getMap()[command]?.(params);
		}
	}

	#handleTemplatePull(command: string, params: TemplatePullParams): void
	{
		if (command !== TemplatePullCommand.Add && command !== TemplatePullCommand.Update)
		{
			return;
		}

		const templateId = Text.toInteger(params?.TEMPLATE_ID);
		if (templateId <= 0)
		{
			return;
		}

		const eventData = {
			source: 'pull',
			command,
			template: {
				id: idUtils.boxTemplate(templateId),
				title: params?.TEMPLATE_TITLE,
			},
		};

		if (command === TemplatePullCommand.Add)
		{
			EventEmitter.emit(EventName.TemplateAdded, {
				...eventData,
				initialTemplate: null,
			});
		}
		else
		{
			EventEmitter.emit(EventName.TemplateBeforeUpdate, {
				...eventData,
				fields: eventData.template,
			});
		}
	}

	#handleReplicationTaskPull(command: string, params: TaskPullParams): void
	{
		if (command !== TaskPullCommand.Update)
		{
			return;
		}

		const templateId = Text.toInteger(params?.FORKED_BY_TEMPLATE_ID);
		if (templateId <= 0)
		{
			return;
		}

		EventEmitter.emit(EventName.ReplicationTaskUpdated, {
			source: 'pull',
			command,
			taskId: Text.toInteger(params?.TASK_ID),
			templateId,
		});
	}

	#onPull(baseEvent: BaseEvent): void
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

	#onBeforeQueueExecute(items: Array<ActionItem>): Promise
	{
		return Promise.resolve();
	}

	async #onQueueExecute(items: Array<ActionItem>): Promise
	{
		await this.#executeQueue(items);
	}

	#onReload(event) {}

	#executeQueue(items: Array<ActionItem>): Promise
	{
		return new Promise((resolve) => {
			items.forEach((item: ActionItem) => {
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
