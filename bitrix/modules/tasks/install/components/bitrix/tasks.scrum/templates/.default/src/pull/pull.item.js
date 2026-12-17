import {Type} from 'main.core';
import {BaseEvent} from 'main.core.events';

import {EntityStorage} from '../entity/entity.storage';

import {Item, ItemParams} from '../item/item';
import {ItemMover, ItemsSortInfo} from '../item/item.mover';

import {EntityCounters} from '../counters/entity.counters';

import {RequestSender} from '../utility/request.sender';
import {TagSearcher} from '../utility/tag.searcher';

import {Entity} from '../entity/entity';
import type {PlanBuilder} from '../view/plan/plan.builder';

type Params = {
	requestSender: RequestSender,
	planBuilder: PlanBuilder,
	entityStorage: EntityStorage,
	entityCounters: EntityCounters,
	tagSearcher: TagSearcher,
	itemMover: ItemMover,
	currentUserId: number,
	groupId: number
}

type PushParams = {
	id: number,
	groupId: number,
	tmpId?: string,
	requestId?: string,
}

const REQUEST_ID_TO_SKIP_UPDATE_TTL = 10000;

export class PullItem
{
	#pendingItemUpdates: Map<number, number> = new Map();

	constructor(params: Params)
	{
		this.requestSender = params.requestSender;
		this.planBuilder = params.planBuilder;
		this.entityStorage = params.entityStorage;
		this.entityCounters = params.entityCounters;
		this.tagSearcher = params.tagSearcher;
		this.itemMover = params.itemMover;
		this.currentUserId = params.currentUserId;
		this.groupId = params.groupId;

		this.listToAddAfterUpdate = new Set();

		this.listIdsToSkipAdding = new Set();
		this.listIdsToSkipUpdating = new Set();
		this.itemRequestIdsToSkipUpdating = new Map();
		this.itemUpdateRevisions = new Map();
		this.listIdsToSkipRemoving = new Set();
		this.listIdsToSkipSorting = new Set();
		this.itemDataRequestIds = new Map();
		this.itemSortRequestIds = new Map();
		this.itemDataRequestCounter = 0;
		this.pendingHierarchyRequests = new Map();
		this.pendingParentDataRequests = new Map();
		this.pendingFamilyRecoveries = new Map();

		this.itemMover.subscribe('calculateSort', this.onCalculateSort.bind(this));
	}

	getModuleId(): string
	{
		return 'tasks';
	}

	getMap(): Object
	{
		return {
			itemAdded: this.onItemAdded.bind(this),
			itemUpdated: this.onItemUpdated.bind(this),
			itemRemoved: this.onItemRemoved.bind(this),
			itemSortUpdated: this.onItemSortUpdated.bind(this),
			comment_add: this.onCommentAdd.bind(this)
		};
	}

	onItemAdded(params: PushParams)
	{
		if (this.groupId !== params.groupId)
		{
			return;
		}

		this.invalidateItemsLoad([this.entityStorage.findEntityByItemId(params.id)]);
		const requestId = this.registerItemDataRequest([params.id]);
		this.invalidatePendingHierarchyRequest(params.id);
		const parentRequest = this.beginParentDataRequest(params.id);
		this.setDelayedAdd(params.id);

		return this.externalAdd(params.id)
			.finally(() => this.cleanDelayedAdd(params.id))
			.then(() => {
				if (!this.isCurrentParentDataRequest(params.id, parentRequest))
				{
					return;
				}

				return this.requestSender.getItemData({
					itemIds: [params.id]
				})
					.then((response) => {
						if (
							!this.isLatestItemDataRequest(params.id, requestId)
							|| !this.isCurrentParentDataRequest(params.id, parentRequest)
						)
						{
							return;
						}

						const itemData = response.data
							.find((itemData: ItemParams) => itemData.id === params.id)
						;
						const item = Item.buildItem(itemData);
						return this.addItemToEntity(item, parentRequest);
					})
					.catch((response) => {})
				;
			})
			.catch(() => {})
			.finally(() => this.finishParentDataRequest(params.id, parentRequest))
		;
	}

	onItemUpdated(params: PushParams)
	{
		return this.onItemsUpdated([params]);
	}

	onItemsUpdated(items: Array<PushParams>)
	{
		const groupItems = items.filter((params: PushParams) => this.groupId === params.groupId);
		if (groupItems.length === 0)
		{
			return Promise.resolve();
		}

		this.invalidateItemsLoad(
			groupItems.map((params: PushParams) => this.entityStorage.findEntityByItemId(params.id)),
		);

		const updates = new Map();
		groupItems.forEach((params: PushParams) => {
			if (this.needSkipRequestUpdate(params))
			{
				return;
			}
			this.invalidatePendingHierarchyRequest(params.id);
			const parentRequest = this.beginParentDataRequest(params.id);

			const skipUpdate = this.listIdsToSkipUpdating.delete(params.id) && !this.#pendingItemUpdates.has(params.id);
			const revision = this.increaseItemUpdateRevision(params.id);
			if (!skipUpdate)
			{
				this.#pendingItemUpdates.set(params.id, revision);
			}

			updates.set(params.id, {
				params,
				parentRequest,
				revision,
				skipUpdate,
			});
		});

		if (updates.size === 0)
		{
			return Promise.resolve();
		}

		const itemIds = [...updates.keys()];
		const requestId = this.registerItemDataRequest(itemIds);
		const batch = updates.size > 1 ? { invalidatedItemIds: new Set() } : null;
		if (batch)
		{
			this.pendingSortHierarchyBatches = this.pendingSortHierarchyBatches || new Set();
			this.pendingSortHierarchyBatches.add(batch);
		}

		return this.requestSender.getItemData({
			itemIds,
		})
			.then((response) => {
			const pendingItemOperations = [];

				const parentsToReconcile = [];
				response.data.forEach((itemData: ItemParams) => {
					if (!this.isLatestItemDataRequest(itemData.id, requestId))
					{
						return;
					}

					const update = updates.get(itemData.id);
					if (
						!update
						|| this.getItemUpdateRevision(itemData.id) !== update.revision
						|| !this.isCurrentParentDataRequest(itemData.id, update.parentRequest)
					)
					{
						return;
					}

					const item = Item.buildItem(itemData);
					if (this.isDelayedAdd(item.getId()))
					{
						this.cleanDelayedAdd(item.getId());

						if (this.needSkipAdd(update.params.tmpId))
						{
							this.cleanSkipAdd(update.params.tmpId);

							return;
						}

						pendingItemOperations.push(this.addItemToEntity(item, update.parentRequest));

						return;
					}

					const visibleItem = this.entityStorage.findItemByItemId(item.getId());
					const visibleParent = Boolean(visibleItem && !visibleItem.isSubTask() && !item.isSubTask());
					const batchHierarchy = Boolean(batch && visibleParent);
					if (!update.skipUpdate)
					{
						pendingItemOperations.push(this.updateItem(item, visibleItem, !batchHierarchy, update.parentRequest));
					}
					if (batchHierarchy)
					{
						parentsToReconcile.push(item);
					}
					else if (update.skipUpdate && visibleParent)
					{
						pendingItemOperations.push(this.reconcileVisibleSubTasks(item));
					}
				});

				return Promise.all(pendingItemOperations).then(() => (
					batch ? this.reconcileVisibleSubTasksBatch(parentsToReconcile, batch) : undefined
				));
			})
			.catch((response) => {})
			.finally(() => {
				if (batch)
				{
					this.pendingSortHierarchyBatches.delete(batch);
				}
				updates.forEach((update, itemId: number) => {
					this.finishParentDataRequest(itemId, update.parentRequest);
					if (this.#pendingItemUpdates.get(itemId) === update.revision)
					{
						this.#pendingItemUpdates.delete(itemId);
					}
				});
			})
		;
	}

	onItemRemoved(params: PushParams)
	{
		if (this.groupId !== params.groupId)
		{
			return;
		}

		this.registerItemDataRequest([params.id]);
		this.registerItemSortRequest([params.id]);
		this.invalidateItemsLoad([this.entityStorage.findEntityByItemId(params.id)]);
		this.invalidatePendingHierarchyRequest(params.id);
		if (this.needSkipRemove(params.id))
		{
			this.cleanSkipRemove(params.id);

			return;
		}

		const item = this.entityStorage.findItemByItemId(params.id);
		if (item)
		{
			const entity = this.entityStorage.findEntityByItemId(item.getId());
			const focusSnapshot = this.itemMover.takeFocusedItemSnapshot(item, entity);
			if (!item.isSubTask())
			{
				entity.adjustNumberTasks(-1);
			}
			entity.removeItem(item);
			item.removeYourself();
			this.itemMover.restoreFocusAfterExternalChange(focusSnapshot);

			this.updateEntityCounters(entity);
		}
	}

	onItemSortUpdated(itemsSortInfo: ItemsSortInfo)
	{
		const itemIdsToSort = Object.entries(itemsSortInfo)
			.filter(([, info]) => !this.needSkipSort(info.tmpId) && !info.normalized)
			.map(([itemId]) => parseInt(itemId, 10))
		;
		const requestId = this.registerItemSortRequest(itemIdsToSort);
		const parentRequests = new Map();
		itemIdsToSort.forEach((itemId) => {
			this.invalidatePendingHierarchyRequest(itemId);
			parentRequests.set(itemId, this.beginParentDataRequest(itemId));
		});
		const normalizationEntityIds = new Set();
		Object.values(itemsSortInfo).forEach((info) => {
			if (
				!this.needSkipSort(info.tmpId)
				&& info.normalizationRequired
				&& !Type.isUndefined(info.entityId)
			)
			{
				normalizationEntityIds.add(info.entityId);
			}
		});

		const normalizationEntities = [...normalizationEntityIds]
			.map((entityId: number) => this.entityStorage.findEntityByEntityId(entityId))
			.filter((entity: ?Entity) => Boolean(entity))
		;
		const syncLoadedItemsSort = () => Promise.all(
			normalizationEntities.map((entity: Entity) => this.itemMover.syncLoadedItemsSort(entity))
		);
		const retryLoadedItemsSortSync = () => Promise.all(
			normalizationEntities.map((entity: Entity) => this.itemMover.retryLoadedItemsSortSync(entity))
		);

		return syncLoadedItemsSort().then(
			() => this.applyItemSortUpdated(itemsSortInfo, requestId, parentRequests),
			() => {
				return retryLoadedItemsSortSync()
					.then(() => this.applyItemSortUpdated(itemsSortInfo, requestId, parentRequests))
					.catch(() => {
						this.clearItemSortRequest(itemIdsToSort, requestId);
						parentRequests.forEach((request, itemId) => this.finishParentDataRequest(itemId, request));
					})
				;
			}
		)
		;
	}

	applyItemSortUpdated(itemsSortInfo: ItemsSortInfo, requestId: ?number = null, parentRequests: ?Map = null)
	{
		if (!parentRequests)
		{
			parentRequests = new Map();
			Object.entries(itemsSortInfo).forEach(([itemId, info]) => {
				if (this.needSkipSort(info.tmpId) || info.normalized)
				{
					return;
				}

				const parsedItemId = parseInt(itemId, 10);
				this.invalidatePendingHierarchyRequest(parsedItemId);
				parentRequests.set(parsedItemId, this.beginParentDataRequest(parsedItemId));
			});
		}
		const itemsInfoToSort = new Map();

		Object.entries(itemsSortInfo).forEach(([itemId, info]) => {
			if (!this.needSkipSort(info.tmpId))
			{
				const parsedItemId = parseInt(itemId, 10);
				if (info.normalized)
				{
					const loadedItem = this.entityStorage.findItemByItemId(parsedItemId);
					if (loadedItem && !Type.isUndefined(info.sort))
					{
						loadedItem.setSort(info.sort);
					}
				}
				else if (
					parentRequests.has(parsedItemId)
					&& this.isCurrentParentDataRequest(parsedItemId, parentRequests.get(parsedItemId))
				)
				{
					itemsInfoToSort.set(parsedItemId, info);
				}
			}
			this.cleanSkipSort(info.tmpId);
		});

		if (itemsInfoToSort.size === 0)
		{
			parentRequests.forEach((request, itemId) => this.finishParentDataRequest(itemId, request));

			return;
		}

		this.invalidateItemsLoad(this.getEntitiesAffectedBySort(itemsInfoToSort));
		const itemSortRequestId = requestId ?? this.registerItemSortRequest([...itemsInfoToSort.keys()]);
		this.pendingSortHierarchyBatches = this.pendingSortHierarchyBatches || new Set();
		const batch = { invalidatedItemIds: new Set() };
		this.pendingSortHierarchyBatches.add(batch);

		return this.requestSender.getItemData({
			itemIds: [...itemsInfoToSort.keys()]
		})
			.then((response) => {
				const pendingItemOperations = [];

				const itemsToSort = new Map();
				const freshItems = new Map();
				response.data
					.forEach((itemData: ItemParams) => {
						if (
							!this.isLatestItemSortRequest(itemData.id, itemSortRequestId)
							|| batch.invalidatedItemIds.has(String(itemData.id))
							|| !parentRequests.has(itemData.id)
							|| !this.isCurrentParentDataRequest(itemData.id, parentRequests.get(itemData.id))
						)
						{
							return;
						}

						const freshItem = Item.buildItem(itemData);
						let item = this.entityStorage.findItemByItemId(itemData.id);
						if (!item)
						{
							pendingItemOperations.push(
								this.addItemToEntity(freshItem, parentRequests.get(itemData.id), null, false),
							);
							freshItems.set(freshItem.getId(), freshItem);

							return;
						}
						else if (item.isSubTask() !== freshItem.isSubTask())
						{
							pendingItemOperations.push(this.updateItem(freshItem, item, false, parentRequests.get(item.getId())));
							freshItems.set(freshItem.getId(), freshItem);

							return;
						}
						else
						{
							item.updateYourself(freshItem);
						}
						itemsToSort.set(item.getId(), item);
						freshItems.set(item.getId(), freshItem);
					})
				;
				itemsToSort.forEach((item: Item) => {
					if (item.isParentTask() && item.isShownSubTasks())
					{
						item.hideSubTasks();
					}
					const sourceEntity = this.entityStorage.findEntityByItemId(item.getId())
						?? this.entityStorage.findEntityByEntityId(item.getEntityId());
					if (sourceEntity)
					{
						let targetEntity = this.entityStorage.findEntityByEntityId(item.getEntityId());
						if (!targetEntity || sourceEntity.getId() === targetEntity.getId())
						{
							targetEntity = sourceEntity;
						}
						const focusSnapshot = this.itemMover.takeFocusedItemSnapshot(item, sourceEntity);
						this.itemMover.moveToPosition(sourceEntity, targetEntity, item);
						this.itemMover.restoreFocusAfterExternalChange(focusSnapshot);
					}

					const freshItem = freshItems.get(item.getId());
					if (item !== freshItem && freshItem.getSubTasksInfo())
					{
						item.setSubTasksInfo(freshItem.getSubTasksInfo());
					}
				});

				return Promise.all(pendingItemOperations).then(() => this.reconcileVisibleSubTasksBatch([...freshItems.values()], batch));
			})
			.catch((response) => {})
			.finally(() => {
				this.pendingSortHierarchyBatches.delete(batch);
				parentRequests.forEach((request, itemId) => this.finishParentDataRequest(itemId, request));
			})
		;
	}

	registerItemDataRequest(itemIds: Array<number>): number
	{
		const requestId = ++this.itemDataRequestCounter;
		itemIds.forEach((itemId) => this.itemDataRequestIds.set(Number(itemId), requestId));

		return requestId;
	}

	registerItemSortRequest(itemIds: Array<number>): number
	{
		const requestId = ++this.itemDataRequestCounter;
		itemIds.forEach((itemId) => this.itemSortRequestIds.set(Number(itemId), requestId));

		return requestId;
	}

	clearItemSortRequest(itemIds: Array<number>, requestId: number)
	{
		itemIds.forEach((itemId) => {
			const normalizedItemId = Number(itemId);
			if (this.itemSortRequestIds.get(normalizedItemId) === requestId)
			{
				this.itemSortRequestIds.delete(normalizedItemId);
			}
		});
	}

	isLatestItemDataRequest(itemId: number, requestId: number): boolean
	{
		return this.itemDataRequestIds.get(Number(itemId)) === requestId;
	}

	isLatestItemSortRequest(itemId: number, requestId: number): boolean
	{
		return this.itemSortRequestIds.get(Number(itemId)) === requestId;
	}

	onCommentAdd(params)
	{
		const participants = Type.isArray(params.participants) ? params.participants : [];

		if (participants.includes(this.currentUserId.toString()))
		{
			const xmlId = params.entityXmlId.split('_');
			if (xmlId)
			{
				const entityType = xmlId[0];
				const taskId = xmlId[1];
				const item = this.entityStorage.findItemBySourceId(taskId);
				if (entityType === 'TASK' && item)
				{
					this.requestSender.getCurrentState({
						taskId: item.getSourceId()
					}).then((response) => {
						const tmpItem = Item.buildItem(response.data.itemData);
						this.updateItem(tmpItem, item);
					}).catch((response) => {
						this.requestSender.showErrorAlert(response);
					});
				}
			}
		}
	}

	invalidateItemsLoad(entities: Array<?Entity>)
	{
		if (entities.length === 0 || entities.some((entity: ?Entity) => !entity))
		{
			this.planBuilder.invalidateAllItemsLoadRequests();

			return;
		}

		new Map(entities.map((entity: Entity) => [entity.getId(), entity]))
			.forEach((entity: Entity) => this.planBuilder.invalidateItemsLoadRequests(entity))
		;
	}

	getEntitiesAffectedBySort(itemsInfoToSort: Map<number, Object>): Array<?Entity>
	{
		const entities = [];

		itemsInfoToSort.forEach((info: Object, itemId: number) => {
			entities.push(this.entityStorage.findEntityByItemId(itemId));

			if (!Type.isUndefined(info.entityId))
			{
				entities.push(this.entityStorage.findEntityByEntityId(info.entityId));
			}
		});

		return entities;
	}

	addItemToEntity(
		item: Item,
		parentRequest = null,
		isOriginRequestCurrent = null,
		reconcileHierarchy: boolean = true,
	)
	{
		if (item.isSubTask())
		{
			const parentItem = this.entityStorage.findItemBySourceId(item.getParentTaskId());

			if (parentItem && !parentItem.isDecompositionMode())
			{
				parentItem.hideSubTasks();
				parentItem.cleanSubTasks();
			}
			else if (!parentItem)
			{
				return this.loadMissingParent(item, parentRequest, isOriginRequestCurrent);
			}

			return;
		}

		return this.requestSender.hasTaskInFilter({
			taskId: item.getSourceId()
		}).then((response) => {
			if (parentRequest && !this.isCurrentParentDataRequest(item.getId(), parentRequest))
			{
				return;
			}

			if (isOriginRequestCurrent && !isOriginRequestCurrent())
			{
				return;
			}

			if (!response.data.has)
			{
				return;
			}

			const entity = this.entityStorage.findEntityByEntityId(item.getEntityId());
			if (!entity)
			{
				return;
			}

			const existingItem = this.entityStorage.findItemBySourceId(item.getSourceId());
			if (existingItem)
			{
				this.updateEntityCounters(entity);
				return this.updateItem(item, existingItem, true, parentRequest);

				return;
			}

			entity.adjustNumberTasks(1);
			this.itemMover.moveToPosition(entity, entity, item);
			if (reconcileHierarchy)
			{
				return this.reconcileVisibleSubTasks(item);
			}
		}).catch((response) => {
			this.requestSender.showErrorAlert(response);
		});
	}

	loadMissingParent(item: Item, itemRequest = null, isOriginRequestCurrent = null): Promise
	{
		const parentTaskId = item.getParentTaskId();
		const isCurrentOrigin = () => (
			(!itemRequest || this.isCurrentParentDataRequest(item.getId(), itemRequest))
			&& (!isOriginRequestCurrent || isOriginRequestCurrent())
		);
		if (!isCurrentOrigin() || this.entityStorage.findItemBySourceId(parentTaskId))
		{
			return Promise.resolve();
		}

		const pendingRecovery = this.pendingFamilyRecoveries.get(parentTaskId);
		if (pendingRecovery)
		{
			pendingRecovery.origins.add(isCurrentOrigin);

			return pendingRecovery.promise;
		}

		const recovery = { origins: new Set([isCurrentOrigin]), promise: null };
		const hasCurrentOrigin = () => [...recovery.origins].some((isCurrent) => isCurrent());
		const requestId = this.itemDataRequestCounter;
		this.pendingFamilyRecoveries.set(parentTaskId, recovery);

		recovery.promise = Promise.resolve()
			.then(() => this.requestSender.getCurrentState({ taskId: parentTaskId }))
			.then((response) => {
				if (!hasCurrentOrigin())
				{
					return;
				}

				const parentData = response.data.itemData;
				if (
					!parentData
					|| parentData.sourceId !== parentTaskId
					|| parentData.groupId !== this.groupId
					|| this.entityStorage.findItemBySourceId(parentTaskId)
					|| (this.itemDataRequestIds.get(Number(parentData.id)) ?? 0) > requestId
					|| (this.itemSortRequestIds.get(Number(parentData.id)) ?? 0) > requestId
				)
				{
					return;
				}

				const parentEntity = this.entityStorage.findEntityByEntityId(parentData.entityId);
				if (!parentEntity || parentEntity.isCompleted())
				{
					return;
				}

				const parentItem = Item.buildItem(parentData);
				const parentRequest = this.beginParentDataRequest(parentData.id);
				const isCurrentRecovery = () => (
					this.isCurrentParentDataRequest(parentData.id, parentRequest) && hasCurrentOrigin()
				);

				return Promise.resolve(parentItem.isSubTask()
					? this.loadMissingParent(parentItem, parentRequest, isCurrentRecovery)
					: this.addItemToEntity(parentItem, parentRequest, isCurrentRecovery))
					.finally(() => this.finishParentDataRequest(parentData.id, parentRequest))
				;
			})
			.catch((response) => {})
			.finally(() => {
				if (this.pendingFamilyRecoveries.get(parentTaskId) === recovery)
				{
					this.pendingFamilyRecoveries.delete(parentTaskId);
				}
			})
		;

		return recovery.promise;
	}

	updateItem(tmpItem: Item, item?: Item, reconcileHierarchy: boolean = true, parentRequest = null)
	{
		if (parentRequest && !this.isCurrentParentDataRequest(tmpItem.getId(), parentRequest))
		{
			return;
		}

		if (!item)
		{
			item = this.entityStorage.findItemByItemId(tmpItem.getId());
		}

		if (item)
		{
			const isParentChangeAction = tmpItem.isSubTask() !== item.isSubTask();
			if (isParentChangeAction)
			{
				const entity = this.entityStorage.findEntityByItemId(item.getId());
				if (!entity)
				{
					return;
				}

				const focusSnapshot = this.itemMover.takeFocusedItemSnapshot(item, entity);
				if (tmpItem.isSubTask())
				{
					entity.removeItems([item], true);
					this.itemMover.restoreFocusAfterExternalChange(focusSnapshot);
					this.updateEntityCounters(entity);

					return this.addItemToEntity(tmpItem, parentRequest);
				}

				const parentItem = this.entityStorage.findItemBySourceId(item.getParentTaskId());
				if (parentItem && parentItem !== item && parentItem.isParentTask())
				{
					parentItem.getSubTasks()?.getList().delete(item.getId());
				}

				entity.removeItem(item);
				item.removeYourself();

				return Promise.resolve(this.addItemToEntity(tmpItem, parentRequest)).finally(() => {
					this.itemMover.restoreFocusAfterExternalChange(focusSnapshot);
					this.updateEntityCounters(entity);
				});
			}

			const targetEntityId = tmpItem.getEntityId();
			const sourceEntityId = item.getEntityId();
			const targetEntity = this.entityStorage.findEntityByEntityId(targetEntityId);
			const sourceEntity = this.entityStorage.findEntityByEntityId(sourceEntityId);
			const tmpItemSort = tmpItem.getSort();
			const sortChanged = Number.isFinite(tmpItemSort) && item.getSort() !== tmpItemSort;
			if (sortChanged)
			{
				item.setSort(tmpItemSort);
				if (item.isParentTask() && item.isShownSubTasks())
				{
					item.hideSubTasks();
				}
			}

			if (tmpItem.getEntityId() !== item.getEntityId())
			{
				if (targetEntity && sourceEntity)
				{
					const focusSnapshot = this.itemMover.takeFocusedItemSnapshot(item, sourceEntity);
					this.itemMover.moveToPosition(sourceEntity, targetEntity, item);
					this.itemMover.restoreFocusAfterExternalChange(focusSnapshot);
				}
			}
			else
			{
				if (sortChanged && !item.isSubTask() && sourceEntity && targetEntity)
				{
					const focusSnapshot = this.itemMover.takeFocusedItemSnapshot(item, sourceEntity);
					this.itemMover.moveToPosition(sourceEntity, targetEntity, item);
					this.itemMover.restoreFocusAfterExternalChange(focusSnapshot);
				}
				else
				{
					this.updateEntityCounters(targetEntity);
				}
			}

			const itemEntity = this.entityStorage.findEntityByItemId(item.getId());
			const listItems = itemEntity ? itemEntity.getListItems() : null;
			const focusSnapshot = listItems ? listItems.takeItemUpdateFocusSnapshot(item) : null;

			item.updateYourself(tmpItem);
			if (listItems)
			{
				listItems.restoreItemUpdateFocus(item, focusSnapshot);
			}
			if (tmpItem.getSubTasksInfo())
			{
				item.setSubTasksInfo(tmpItem.getSubTasksInfo());
			}
			if (reconcileHierarchy)
			{
				return this.reconcileVisibleSubTasks(tmpItem);
			}
		}
		else
		{
			if (tmpItem.isSubTask())
			{
				// Loaded subtasks belong to their parent, not to the root item index.
				const targetEntity = this.entityStorage.findEntityByEntityId(tmpItem.getEntityId());
				if (targetEntity)
				{
					this.updateEntityCounters(targetEntity);
				}

				if (!this.entityStorage.findItemBySourceId(tmpItem.getParentTaskId()))
				{
					return this.loadMissingParent(tmpItem, parentRequest);
				}
			}
			else
			{
				return this.addItemToEntity(tmpItem, parentRequest);
			}
		}
	}

	beginParentDataRequest(itemId: number)
	{
		const request = {};
		this.pendingParentDataRequests.set(String(itemId), request);

		return request;
	}

	isCurrentParentDataRequest(itemId: number, request): boolean
	{
		return this.pendingParentDataRequests.get(String(itemId)) === request;
	}

	finishParentDataRequest(itemId: number, request)
	{
		if (this.isCurrentParentDataRequest(itemId, request))
		{
			this.pendingParentDataRequests.delete(String(itemId));
		}
	}

	invalidatePendingHierarchyRequest(itemId: number)
	{
		this.pendingParentDataRequests.delete(String(itemId));

		if (this.pendingSortHierarchyBatches)
		{
			this.pendingSortHierarchyBatches.forEach((batch) => {
				batch.invalidatedItemIds.add(String(itemId));
			});
		}

		this.pendingHierarchyRequests.forEach((request, parentItemId) => {
			if (String(parentItemId) === String(itemId))
			{
				request.invalidated = true;
				request.nextParentItem = null;
			}
			else if (request.itemIds.some((id) => String(id) === String(itemId)))
			{
				request.invalidated = true;
			}
		});
	}

	reconcileVisibleSubTasks(parentItem: Item)
	{
		const parentItemId = parentItem.getId();
		const pendingRequest = this.pendingHierarchyRequests.get(parentItemId);
		if (pendingRequest)
		{
			pendingRequest.invalidated = true;
			pendingRequest.nextParentItem = parentItem;

			return;
		}

		const visibleParent = this.entityStorage.findItemByItemId(parentItemId);
		if (!visibleParent || visibleParent.getSourceId() !== parentItem.getSourceId())
		{
			return;
		}
		const parentEntity = this.entityStorage.findEntityByItemId(parentItemId);
		if (!parentEntity || parentEntity.isCompleted())
		{
			return;
		}

		const subTasksInfo = parentItem.getSubTasksInfo();
		if (!subTasksInfo)
		{
			return;
		}
		const childSourceIds = Object.keys(subTasksInfo);
		if (childSourceIds.length === 0)
		{
			return;
		}

		const itemIds = this.entityStorage.findRootItemIdsBySourceIds(
			new Set(childSourceIds)
		);

		if (itemIds.length === 0)
		{
			return;
		}

		const requestedItems = new Map(itemIds.map((itemId) => [
			String(itemId),
			this.entityStorage.findItemByItemId(itemId),
		]));
		const request = {
			itemIds,
			invalidated: false,
			nextParentItem: parentItem,
		};
		this.pendingHierarchyRequests.set(parentItemId, request);

		return this.requestSender.getItemData({ itemIds })
			.then((response) => {
				if (request.invalidated)
				{
					return;
				}

				const currentParent = this.entityStorage.findItemByItemId(parentItemId);
				if (currentParent !== visibleParent || currentParent.getSourceId() !== parentItem.getSourceId())
				{
					return;
				}
				const currentParentEntity = this.entityStorage.findEntityByItemId(parentItemId);
				if (currentParentEntity !== parentEntity || currentParentEntity.isCompleted())
				{
					return;
				}
				const currentSubTasksInfo = currentParent.getSubTasksInfo() || {};
				const removals = new Map();

				response.data.forEach((itemData: ItemParams) => {
					const requestedItem = requestedItems.get(String(itemData.id));
					if (!requestedItem || this.entityStorage.findItemByItemId(itemData.id) !== requestedItem)
					{
						return;
					}

					this.collectReconciledChild(removals, parentItem, currentSubTasksInfo, itemData);
				});
				this.removeReconciledChildren(removals);
			})
			.catch((response) => {})
			.finally(() => {
				if (this.pendingHierarchyRequests.get(parentItemId) !== request)
				{
					return;
				}

				this.pendingHierarchyRequests.delete(parentItemId);
				if (request.invalidated && request.nextParentItem)
				{
					return this.reconcileVisibleSubTasks(request.nextParentItem);
				}
			})
		;
	}

	reconcileVisibleSubTasksBatch(parentItems: Array<Item>, batch): Promise
	{
		const parentsById = new Map();
		const parentIdsByChildSourceId = new Map();
		parentItems.forEach((parentItem: Item) => {
			if (batch.invalidatedItemIds.has(String(parentItem.getId())))
			{
				return;
			}

			const subTasksInfo = parentItem.getSubTasksInfo();
			if (!subTasksInfo)
			{
				return;
			}
			Object.keys(subTasksInfo).forEach((childSourceId) => {
				if (!parentIdsByChildSourceId.has(childSourceId))
				{
					parentIdsByChildSourceId.set(childSourceId, new Set());
				}
				parentIdsByChildSourceId.get(childSourceId).add(parentItem.getId());
			});
			parentsById.set(parentItem.getId(), parentItem);
		});

		if (parentIdsByChildSourceId.size === 0)
		{
			return Promise.resolve();
		}

		const visibleParents = new Map();
		const visibleRoots = new Map();
		const visit = (item, entity) => {
			const parentItem = parentsById.get(item.getId());
			if (parentItem && item.getSourceId() === parentItem.getSourceId())
			{
				visibleParents.set(parentItem.getId(), { parentItem, item, entity });
			}

			const parentIds = parentIdsByChildSourceId.get(String(item.getSourceId()));
			if (parentIds && !item.isSubTask())
			{
				visibleRoots.set(String(item.getId()), { item, entity, parentIds });
			}
		};

		const backlog = this.entityStorage.backlog;
		backlog.getItems().forEach((item) => visit(item, backlog));
		this.entityStorage.sprints.forEach((sprint) => {
			if (!sprint.isCompleted())
			{
				sprint.getItems().forEach((item) => visit(item, sprint));
			}
		});

		const rootsToRefresh = new Map();
		visibleRoots.forEach((root, id) => {
			if ([...root.parentIds].some((parentId) => visibleParents.has(parentId)))
			{
				rootsToRefresh.set(id, root);
			}
		});
		if (rootsToRefresh.size === 0)
		{
			return Promise.resolve();
		}

		const itemIds = [...rootsToRefresh.values()].map(({ item }) => item.getId());
		return this.requestSender.getItemData({ itemIds }).then((response) => {
			const currentParentsByTaskId = new Map();
			visibleParents.forEach((parent, parentId) => {
				if (
					batch.invalidatedItemIds.has(String(parentId))
					|| parent.entity.isCompleted()
					|| !this.isEntityRegistered(parent.entity)
					|| parent.entity.getItems().get(parentId) !== parent.item
				)
				{
					return;
				}
				currentParentsByTaskId.set(String(parent.parentItem.getSourceId()), {
					...parent,
					subTasksInfo: parent.item.getSubTasksInfo() || {},
				});
			});

			const removals = new Map();
			response.data.forEach((itemData: ItemParams) => {
				const root = rootsToRefresh.get(String(itemData.id));
				if (
					!root
					|| batch.invalidatedItemIds.has(String(itemData.id))
					|| root.entity.isCompleted()
					|| !this.isEntityRegistered(root.entity)
					|| root.entity.getItems().get(root.item.getId()) !== root.item
				)
				{
					return;
				}
				const parent = currentParentsByTaskId.get(String(itemData.parentTaskId));
				if (parent && root.parentIds.has(parent.parentItem.getId()))
				{
					this.collectReconciledChild(
						removals,
						parent.parentItem,
						parent.subTasksInfo,
						itemData,
						root.item,
						root.entity
					);
				}
			});
			this.removeReconciledChildren(removals);
		});
	}

	isEntityRegistered(entity: Entity): boolean
	{
		return entity === this.entityStorage.backlog
			|| this.entityStorage.sprints.get(entity.getId()) === entity
		;
	}

	collectReconciledChild(
		removals: Map<Entity, Set<Item>>,
		parentItem: Item,
		subTasksInfo,
		itemData: ItemParams,
		rootItem?: Item,
		rootEntity?: Entity
	)
	{
		if (itemData.isSubTask !== 'Y' || itemData.parentTaskId !== parentItem.getSourceId())
		{
			return;
		}

		const item = rootItem || this.entityStorage.findItemByItemId(itemData.id);
		if (
			!item
			|| item.isSubTask()
			|| !Object.prototype.hasOwnProperty.call(subTasksInfo, item.getSourceId())
		)
		{
			return;
		}

		const entity = rootEntity || this.entityStorage.findEntityByItemId(item.getId());
		if (!entity || entity.isCompleted())
		{
			return;
		}

		if (!removals.has(entity))
		{
			removals.set(entity, new Set());
		}
		removals.get(entity).add(item);
	}

	removeReconciledChildren(removals: Map<Entity, Set<Item>>)
	{
		removals.forEach((items, entity) => {
			const itemsToRemove = [...items];
			const focusedItem = itemsToRemove.find((item) => {
				const node = item.getNode ? item.getNode() : null;

				return node && node.contains(document.activeElement);
			});
			const focusSnapshot = focusedItem
				? this.itemMover.takeFocusedItemSnapshot(focusedItem, entity)
				: null
			;
			if (entity.removeItems(itemsToRemove, true) > 0)
			{
				this.itemMover.restoreFocusAfterExternalChange(focusSnapshot);
				this.updateEntityCounters(entity);
			}
		});
	}

	updateEntityCounters(sourceEntity: Entity, endEntity?: Entity)
	{
		const entities = new Map();

		entities.set(sourceEntity.getId(), sourceEntity);
		if (endEntity)
		{
			entities.set(endEntity.getId(), endEntity);
		}

		this.entityCounters.updateCounters(entities);
	}

	onCalculateSort(baseEvent: BaseEvent)
	{
		const listSortInfo = baseEvent.getData();

		Object.entries(listSortInfo).forEach(([itemId, info]) => {
			if (Object.prototype.hasOwnProperty.call(info, 'tmpId'))
			{
				this.addTmpIdToSkipSorting(info.tmpId);
			}
		});
	}

	addTmpIdToSkipAdding(tmpId: string)
	{
		this.listIdsToSkipAdding.add(tmpId);
	}

	addIdToSkipUpdating(itemId: number)
	{
		this.listIdsToSkipUpdating.add(itemId);
		this.invalidatePendingHierarchyRequest(itemId);
		if (this.#pendingItemUpdates.has(itemId))
		{
			this.#pendingItemUpdates.set(itemId, this.increaseItemUpdateRevision(itemId));
		}
	}

	addRequestIdToSkipUpdating(itemId: number | string, requestId: string)
	{
		const itemKey = String(itemId);
		if (!this.itemRequestIdsToSkipUpdating.has(itemKey))
		{
			this.itemRequestIdsToSkipUpdating.set(itemKey, new Set());
		}

		this.itemRequestIdsToSkipUpdating.get(itemKey).add(requestId);
		setTimeout(
			() => this.cleanRequestIdToSkipUpdating(itemId, requestId),
			REQUEST_ID_TO_SKIP_UPDATE_TTL,
		);
	}

	cleanRequestIdToSkipUpdating(itemId: number | string, requestId: string)
	{
		const itemKey = String(itemId);
		const requestIds = this.itemRequestIdsToSkipUpdating.get(itemKey);
		if (!requestIds)
		{
			return;
		}

		requestIds.delete(requestId);
		if (requestIds.size === 0)
		{
			this.itemRequestIdsToSkipUpdating.delete(itemKey);
		}
	}

	getItemUpdateRevision(itemId: number | string): number
	{
		return this.itemUpdateRevisions.get(String(itemId)) ?? 0;
	}

	addIdToSkipRemoving(itemId: number)
	{
		this.listIdsToSkipRemoving.add(itemId);
	}

	addTmpIdToSkipSorting(tmpId: string)
	{
		this.listIdsToSkipSorting.add(tmpId);
	}

	externalAdd(itemId: number): Promise
	{
		return new Promise((resolve, reject) => {
			setTimeout(() => (this.isDelayedAdd(itemId) ? resolve() : reject()), 3000);
		});
	}

	isDelayedAdd(itemId: number): boolean
	{
		return this.listToAddAfterUpdate.has(itemId);
	}

	setDelayedAdd(itemId: number)
	{
		this.listToAddAfterUpdate.add(itemId);
	}

	cleanDelayedAdd(itemId: number)
	{
		this.listToAddAfterUpdate.delete(itemId);
	}

	needSkipAdd(tmpId: string): boolean
	{
		return this.listIdsToSkipAdding.has(tmpId);
	}

	cleanSkipAdd(tmpId: string)
	{
		this.listIdsToSkipAdding.delete(tmpId);
	}

	needSkipUpdate(item: Item): boolean
	{
		return this.listIdsToSkipUpdating.has(item.getId());
	}

	needSkipRequestUpdate(params: PushParams): boolean
	{
		if (!Type.isString(params.requestId))
		{
			return false;
		}

		const itemKey = String(params.id);
		const requestIds = this.itemRequestIdsToSkipUpdating.get(itemKey);
		if (!requestIds || !requestIds.has(params.requestId))
		{
			return false;
		}

		this.cleanRequestIdToSkipUpdating(params.id, params.requestId);

		return true;
	}

	increaseItemUpdateRevision(itemId: number | string): number
	{
		const revision = this.getItemUpdateRevision(itemId) + 1;
		this.itemUpdateRevisions.set(String(itemId), revision);

		return revision;
	}

	cleanSkipUpdate(item: Item)
	{
		this.listIdsToSkipUpdating.delete(item.getId());
	}

	needSkipRemove(itemId: number): boolean
	{
		return this.listIdsToSkipRemoving.has(itemId);
	}

	cleanSkipRemove(itemId: number)
	{
		this.listIdsToSkipRemoving.delete(itemId);
	}

	needSkipSort(tmpId: string): boolean
	{
		return this.listIdsToSkipSorting.has(tmpId);
	}

	cleanSkipSort(tmpId: string)
	{
		this.listIdsToSkipSorting.delete(tmpId);
	}
}
