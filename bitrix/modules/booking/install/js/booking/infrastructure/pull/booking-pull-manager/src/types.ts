import { type QueueManager } from 'pull.queuemanager';

export type Params = {
	currentUserId: number,
};

export type PullParams = {
	entityId?: number,
};

export type QueueItem = {
	data: {
		id: number | string,
		command: string,
		params: PullParams,
	},
};

export type PullEvent = {
	data: {
		pullData: {
			command: string,
			params: PullParams,
		},
		promises: Promise<QueueItem>[],
	},
};

export type QueueManagerOptions = {
	moduleId: string,
	userId: number,
	config: {
		loadItemsDelay: number,
	},
	additionalData: Record<string, unknown>,
	events: {
		onBeforePull: (baseEvent: PullEvent) => void,
		onPull: (baseEvent: PullEvent) => void,
	},
	callbacks: {
		onBeforeQueueExecute: (items: QueueItem[]) => Promise<void>,
		onQueueExecute: (items: QueueItem[]) => Promise<void>,
		onReload: () => void,
	},
};

export type ForeignQueueManagerOptions = ConstructorParameters<typeof QueueManager>[0];
