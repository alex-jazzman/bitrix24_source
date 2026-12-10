import type { Coordinates } from './coordinates';

export type CheckListTreeItem = {
	id: number,
	parentId: number,
};

export type ActionPayload = {
	taskId: number,
	entityId?: number,
	bindElement: HTMLElement,
	coordinates?: Coordinates,
	isCardMounted?: boolean,
	isTaskDataReady?: boolean,
	freshCheckListTree?: ?CheckListTreeItem[],
};
