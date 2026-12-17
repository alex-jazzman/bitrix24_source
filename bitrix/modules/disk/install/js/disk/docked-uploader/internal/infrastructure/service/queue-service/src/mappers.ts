import { Type } from 'main.core';

import {
	type ItemView,
	type MappedQueue,
	type QueueChange,
	type QueueQuota,
	type QueueStatusChange,
} from 'disk.docked-uploader.internal.model';

import { type CreateItemDto, type ItemDto, type QueueChangeDto, type QueueDto } from './types';

/**
 * DTO-01 element -> view-model. Every contract field is carried through verbatim,
 * including parentItemId (null at the top level - the only way to rebuild the tree
 * on restore) and ownerClientId / ownerHeartbeatAgeSeconds (both null on a
 * folder-item). displayStatus / availableActions are copied as-is, never recomputed.
 */
export function mapItemDtoToModel(dto: ItemDto): ItemView
{
	return {
		itemId: dto.itemId,
		parentItemId: dto.parentItemId ?? null,
		type: dto.type,
		status: dto.status,
		displayStatus: dto.displayStatus,
		availableActions: Array.isArray(dto.availableActions) ? [...dto.availableActions] : [],
		name: dto.name,
		size: dto.size ?? null,
		itemsCount: dto.itemsCount ?? null,
		readyCount: dto.readyCount ?? null,
		readySize: dto.readySize ?? null,
		skippedCount: dto.skippedCount ?? null,
		targetFolderId: dto.targetFolderId ?? null,
		targetFileId: dto.targetFileId ?? null,
		diskObjectId: dto.diskObjectId ?? null,
		errorCode: dto.errorCode ?? null,
		tempToken: dto.tempToken ?? null,
		ownerClientId: dto.ownerClientId ?? null,
		ownerHeartbeatAgeSeconds: dto.ownerHeartbeatAgeSeconds ?? null,
		infoHelperCode: dto.infoHelperCode ?? null,
		restoreTempUnchecked: dto.restoreTempUnchecked ?? false,
		clientId: dto.clientId ?? null,
		storageId: dto.storageId ?? null,
		localFile: null,
		bytesSent: 0,
		waitingForNetwork: false,
		waitingForTransfer: false,
	};
}

/**
 * Additive tail of an item answer -> view-model. An absent or malformed part maps to
 * an empty one, so an older server (or a request that changed nothing) simply leaves
 * the folder rows, the queue actions and the queue statuses as they were.
 */
export function mapQueueChange(dto: QueueChangeDto): QueueChange
{
	const queueActions: Record<string, string[]> = {};
	Object.entries(dto?.queueActions ?? {}).forEach(([queueId, actions]) => {
		if (Array.isArray(actions))
		{
			queueActions[queueId] = [...actions];
		}
	});

	const queueQuota: Record<string, QueueQuota> = {};
	Object.entries(dto?.queueQuota ?? {}).forEach(([queueId, quota]) => {
		if (Type.isPlainObject(quota))
		{
			queueQuota[queueId] = {
				quotaScenario: quota.quotaScenario ?? null,
				infoHelperCode: quota.infoHelperCode ?? null,
			};
		}
	});

	const queueStatuses: Record<string, QueueStatusChange> = {};
	Object.entries(dto?.queueStatuses ?? {}).forEach(([queueId, queueStatus]) => {
		if (Type.isPlainObject(queueStatus) && Type.isStringFilled(queueStatus.status))
		{
			queueStatuses[queueId] = {
				status: queueStatus.status,
				// Carried through as the server composed it, never derived from the stored
				// value: a delivery without one leaves the composition to the store.
				displayStatus: Type.isStringFilled(queueStatus.displayStatus) ? queueStatus.displayStatus : null,
			};
		}
	});

	return {
		folderItems: Array.isArray(dto?.folderItems) ? dto.folderItems.map(mapItemDtoToModel) : [],
		queueActions,
		queueQuota,
		queueStatuses,
	};
}

/** DTO-01 queue -> denormalized mapped queue (the store flattens it on upsert). */
export function mapDtoToModel(dto: QueueDto): MappedQueue
{
	return {
		queueId: dto.queueId,
		status: dto.status,
		displayStatus: dto.displayStatus,
		availableActions: Array.isArray(dto.availableActions) ? [...dto.availableActions] : [],
		restorable: dto.restorable ?? false,
		infoHelperCode: dto.infoHelperCode ?? null,
		quotaScenario: dto.quotaScenario ?? null,
		totalSize: dto.totalSize ?? 0,
		uploadedSize: dto.uploadedSize ?? 0,
		storageName: dto.storageName ?? null,
		targetFolderName: dto.targetFolderName ?? null,
		storageImageSrc: dto.storageImageSrc ?? null,
		storageKind: dto.storageKind ?? null,
		items: Array.isArray(dto.items) ? dto.items.map(mapItemDtoToModel) : [],
	};
}

/**
 * View-model -> create-request element (API-01). Carries the fields the enqueue
 * surface reads for a top-level element; nested (parentClientId) enqueue is built
 * from the folder traversal on the enqueue path (P2), not from a restored item.
 */
export function mapModelToDto(item: ItemView): CreateItemDto
{
	const dto: CreateItemDto = {
		type: String(item.type),
		name: item.name,
		size: item.size ?? 0,
	};

	if (item.targetFolderId !== null)
	{
		dto.targetFolderId = item.targetFolderId;
	}

	if (item.clientId !== null)
	{
		dto.clientId = item.clientId;
	}

	return dto;
}
