import {Loc, Type, Text, Dom} from 'main.core';
import {BaseEvent, EventEmitter} from 'main.core.events';
import {Menu} from 'main.popup';
import {MessageBox, MessageBoxButtons} from 'ui.dialogs.messagebox';
import {Draggable} from 'ui.draganddrop.draggable';
import {Dialog} from 'ui.entity-selector';

import {PlanBuilder} from '../view/plan/plan.builder';

import {EntityStorage} from '../entity/entity.storage';
import {Entity} from '../entity/entity';
import {Sprint} from '../entity/sprint/sprint';

import {Item, ItemParams} from './item';

import {EntityCounters} from '../counters/entity.counters';

import {RequestSender} from '../utility/request.sender';
import {Scroller} from "../utility/scroller";
import {
	hasFocusInsidePopups,
	restoreFocusToTrigger as restoreTriggerFocus,
	setTriggerExpanded as setExpanded,
} from '../utility/trigger.focus';

const ITEM_NODE_SELECTOR = '.tasks-scrum__item[data-sort]';
const MOVE_TO_ITEM_ENTITY_ID = 'scrum-item';
const ITEM_SORT_STEP = 1024;
const MOVE_TO_ITEM_TAB_ID = 'recents';
const SORT_SYNC_RETRY_DELAY = 1000;

export type ItemsSortInfo = {
	[id: number]: {
		previousItemId?: number | null,
		nextItemId?: number | null,
		currentSort?: number,
		entityId?: number,
		tmpId?: string,
		updatedItemId?: number,
		normalized?: boolean,
		normalizationRequired?: boolean,
	}
}

type Params = {
	requestSender: RequestSender,
	planBuilder: PlanBuilder,
	entityStorage: EntityStorage,
	entityCounters: EntityCounters,
	groupId: number
}

export class ItemMover extends EventEmitter
{
	constructor(params: Params)
	{
		super(params);

		this.setEventNamespace('BX.Tasks.Scrum.ItemMover');

		this.requestSender = params.requestSender;
		this.planBuilder = params.planBuilder;
		this.entityStorage = params.entityStorage;
		this.entityCounters = params.entityCounters;
		this.groupId = parseInt(params.groupId, 10);

		this.scroller = new Scroller({
			planBuilder: this.planBuilder,
			entityStorage: this.entityStorage
		});

		this.dragItems = new Set();

		this.lastOutContainer = null;

		this.moveToItemDialog = null;

		this.operationSnapshot = null;
		this.sortRequests = new Map();

		this.creatingSprint = false;

		this.bindHandlers();
	}

	bindHandlers()
	{
		this.planBuilder.subscribe('setDraggable', this.onSetDraggable.bind(this));
		this.planBuilder.subscribe('createSprintNode', (baseEvent: BaseEvent) => {
			const sprint = baseEvent.getData();
			this.draggableItems.addContainer(sprint.getListItemsNode());
			this.draggableItems.addDropzone(sprint.getDropzone());
		});
	}

	onSetDraggable(baseEvent: BaseEvent)
	{
		const backlog = this.entityStorage.getBacklog();

		const containers = [
			backlog.getListItemsNode()
		];
		const dropZones = [
			backlog.getDropzone(),
			this.planBuilder.getSprintDropzone()
		];

		this.entityStorage.getSprints().forEach((sprint) => {
			if (!sprint.isDisabled())
			{
				containers.push(sprint.getListItemsNode());

				if (sprint.getDropzone())
				{
					dropZones.push(sprint.getDropzone());
				}
			}
		});

		this.draggableItems = new Draggable({
			container: containers,
			dropzone: dropZones,
			draggable: '.tasks-scrum__item--drag',
			dragElement: '.tasks-scrum__item',
			type: Draggable.CLONE,
			delay: 200
		});

		this.draggableItems.subscribe('beforeStart', this.onBeforeDragStart.bind(this));
		this.draggableItems.subscribe('start', this.onDragStart.bind(this));
		this.draggableItems.subscribe('end', this.onDragEnd.bind(this));

		this.draggableItems.subscribe('drop', this.onDropEnd.bind(this));
		this.draggableItems.subscribe('dropzone:enter', this.onDropZoneEnter.bind(this));
		this.draggableItems.subscribe('dropzone:out', this.onDropZoneOut.bind(this));
	}

	onBeforeDragStart(baseEvent: BaseEvent)
	{
		const dragBeforeStartEvent = baseEvent.getData();

		if (!dragBeforeStartEvent.source)
		{
			return;
		}

		const sourceContainer = dragBeforeStartEvent.sourceContainer;
		if (Type.isUndefined(sourceContainer))
		{
			baseEvent.preventDefault();

			return;
		}

		const sourceEntityId = parseInt(sourceContainer.dataset.entityId, 10);
		const sourceEntity = this.entityStorage.findEntityByEntityId(sourceEntityId);
		const itemId = this.getSavedItemId(sourceEntity, dragBeforeStartEvent.source.dataset.id);
		const item = (sourceEntity && Type.isInteger(itemId) ? sourceEntity.getItems().get(itemId) : null);

		if (!item || item.isSubTask() || item.isDisabled())
		{
			baseEvent.preventDefault();

			return;
		}

		const itemIdsToMove = this.getItemIdsToMove(sourceEntity, item);
		if (!this.areItemIdsSaved(sourceEntity, itemIdsToMove))
		{
			baseEvent.preventDefault();
			this.announceMoveDeniedNotSaved();

			return;
		}

		if (item.isShownSubTasks())
		{
			item.hideSubTasks();
		}

		this.dragItems.clear();

		sourceEntity.getGroupModeItems()
			.forEach((selectedItem: Item) => {
				if (selectedItem.getId() !== item.getId())
				{
					this.dragItems.add(selectedItem);
				}
			})
		;

		const isMultipleDrag = (this.dragItems.size > 0);
		if (isMultipleDrag)
		{
			this.addMultipleMode(item, this.dragItems);
		}

		this.entityStorage.getAllEntities()
			.forEach((entity: Entity) => {
				entity.deactivateGroupMode();
				entity.getItems()
					.forEach((entityItem: Item) => {
						if (entityItem.isShownSubTasks())
						{
							entityItem.hideSubTasks();
						}
					})
				;
			})
		;

		this.emit('dragStart');
	}

	onDragStart(baseEvent: BaseEvent)
	{
		this.planBuilder.blockScrumContainerSelect();

		const dragStartEvent = baseEvent.getData();

		const sourceContainer = dragStartEvent.sourceContainer;
		const sourceEntityId = parseInt(sourceContainer.dataset.entityId, 10);

		const sourceEntity = this.entityStorage.findEntityByEntityId(sourceEntityId);

		this.entityStorage
			.getAllEntities()
			.forEach((entity: Entity) => {
				if (!entity.isCompleted() && sourceEntity.getId() !== entity.getId())
				{
					if (entity.isEmpty())
					{
						entity.showDropzone();
						entity.hideEmptySearchStub();
						entity.hideBlank();
					}
				}
			})
		;
	}

	onDragEnd(baseEvent: BaseEvent)
	{
		const dragEndEvent = baseEvent.getData();

		const itemNode = dragEndEvent.source;
		const itemId = parseInt(itemNode.dataset.id, 10);

		const item = this.entityStorage.findItemByItemId(itemId);

		if (!item)
		{
			return;
		}

		const isMultipleDrag = (this.dragItems.size > 0);
		if (isMultipleDrag)
		{
			this.removeMultipleMode(item, this.dragItems);
		}

		this.planBuilder.unblockScrumContainerSelect();

		const sourceContainer = dragEndEvent.sourceContainer;
		let endContainer = dragEndEvent.endContainer;
		if (!endContainer)
		{
			if (this.isDropToZone)
			{
				this.isDropToZone = false;
			}
			else
			{
				endContainer = this.lastOutContainer;
			}
		}

		this.lastOutContainer = null;

		if (!endContainer)
		{
			baseEvent.preventDefault();

			return;
		}

		const sourceEntityId = parseInt(sourceContainer.dataset.entityId, 10);
		const endEntityId = parseInt(endContainer.dataset.entityId, 10);

		const sourceEntity = this.entityStorage.findEntityByEntityId(sourceEntityId);
		const endEntity = this.entityStorage.findEntityByEntityId(endEntityId);

		if (sourceEntity && endEntity)
		{
			this.onItemMove(item, sourceEntity, endEntity)
				.then(() => {
					const isMultipleDrag = (this.dragItems.size > 0);
					if (isMultipleDrag)
					{
						this.dragGroupItems(item, this.dragItems, sourceEntity, endEntity);
					}
				})
			;

			sourceEntity.adjustListItemsWidth();
			endEntity.adjustListItemsWidth();
		}

		if (sourceEntity)
		{
			this.entityStorage
				.getAllEntities()
				.forEach((entity: Entity) => {
					if (!entity.isCompleted() && sourceEntity.getId() !== entity.getId())
					{
						if (entity.isEmpty())
						{
							if (entity.getNumberTasks() > 0 && entity.isExactSearchApplied())
							{
								entity.showEmptySearchStub();
								entity.hideDropzone();
							}
							else
							{
								entity.showDropzone();
								entity.hideEmptySearchStub();
							}
						}
					}
				})
			;
		}

		this.planBuilder.adjustSprintListWidth();
	}

	onDropEnd(baseEvent: BaseEvent)
	{
		const dragDropEvent = baseEvent.getData();

		const dropzone = dragDropEvent.dropzone;

		const sourceContainer = dragDropEvent.sourceContainer;

		const sourceEntityId = parseInt(sourceContainer.dataset.entityId, 10);
		const endEntityId = parseInt(dropzone.dataset.entityId, 10);

		const sourceEntity = this.entityStorage.findEntityByEntityId(sourceEntityId);
		const endEntity = this.entityStorage.findEntityByEntityId(endEntityId);

		const itemNode = dragDropEvent.source;
		const itemId = parseInt(itemNode.dataset.id, 10);

		const item = this.entityStorage.findItemByItemId(itemId);

		if (this.planBuilder.isSprintDropzone(dropzone))
		{
			this.planBuilder.createSprint()
				.then((sprint: Sprint) => {
					this.addSprintContainers(sprint);
					this.moveTo(sourceEntity, sprint, item);
					const isMultipleDrag = (this.dragItems.size > 0);
					if (isMultipleDrag)
					{
						this.dragGroupItems(item, this.dragItems, sourceEntity, sprint);
					}
				})
				.catch(() => {})
			;
		}
		else
		{
			if (sourceEntity && endEntity)
			{
				const itemNode = dragDropEvent.source;
				const itemId = parseInt(itemNode.dataset.id, 10);

				const item = this.entityStorage.findItemByItemId(itemId);
				if (item)
				{
					this.onItemMove(item, sourceEntity, endEntity, true)
						.then(() => {
							const isMultipleDrag = (this.dragItems.size > 0);
							if (isMultipleDrag)
							{
								this.dragGroupItems(item, this.dragItems, sourceEntity, endEntity);
							}

							sourceEntity.adjustListItemsWidth();
							endEntity.adjustListItemsWidth();

							this.planBuilder.adjustSprintListWidth();
						})
					;
				}
			}
		}

		this.entityStorage
			.getAllEntities()
			.forEach((entity: Entity) => {
				if (!entity.isCompleted() && sourceEntity.getId() !== entity.getId())
				{
					if (entity.isEmpty())
					{
						if (entity.getNumberTasks() > 0 && entity.isExactSearchApplied())
						{
							entity.showEmptySearchStub();
							entity.hideDropzone();
						}
						else
						{
							entity.showDropzone();
							entity.hideEmptySearchStub();
						}
					}
				}
			})
		;
	}

	onDropZoneEnter()
	{
		this.isDropToZone = true;
	}

	onDropZoneOut()
	{
		this.isDropToZone = false;
	}

	onItemMove(item: Item, sourceEntity: Entity, endEntity: Entity, insertDom: false): Promise
	{
		if (sourceEntity.getId() === endEntity.getId())
		{
			return this.moveInCurrentContainer(new Set([item.getId()]), sourceEntity);
		}
		else
		{
			const message = Loc.getMessage('TASKS_SCRUM_CONFIRM_TEXT_MOVE_TASK_FROM_ACTIVE');

			return this.onMoveConfirm(sourceEntity, message)
				.then(() => {
					if (insertDom)
					{
						Dom.insertBefore(item.getNode(), endEntity.getLoaderNode());
					}
					this.moveItemFromEntityToEntity(item, sourceEntity, endEntity);
					this.moveInAnotherContainer(new Set([item.getId()]), sourceEntity, endEntity);
				})
				.catch(() => {
					Dom.insertBefore(
						item.getNode(),
						sourceEntity.getListItemsNode().children[item.getSort() - 1]
					);
				})
			;
		}
	}

	onMoveItemUpdate(entityFrom: Entity, entityTo: Entity, item: Item)
	{
		this.enqueueSortRequest([entityFrom, entityTo], {
			entityId: entityTo.getId(),
			itemIds: [item.getId()],
			sortInfo: this.calculateSort(entityTo.getListItemsNode(), new Set([item.getId()]), true),
		})
			.then(() => {
				this.updateEntityCounters(entityFrom, entityTo);
			})
			.catch((response) => {
				this.requestSender.showErrorAlert(response);
			})
		;
	}

	onMoveConfirm(entity: Entity, message: string): Promise
	{
		return new Promise((resolve, reject) => {
			if (!entity.isActive())
			{
				resolve();

				return;
			}

			let buttonPressed = false;

			const messageBox = MessageBox.create({
				message,
				okCaption: Loc.getMessage('TASKS_SCRUM_BUTTON_TEXT_MOVE'),
				buttons: MessageBoxButtons.OK_CANCEL,
				popupOptions: {
					closeByEsc: true,
					focusTrap: true,
				},
				onOk: (box) => {
					buttonPressed = true;
					box.close();
					resolve();
				},
				onCancel: (box) => {
					buttonPressed = true;
					box.close();
					reject();
				},
			});

			messageBox.getPopupWindow().subscribe('onClose', () => {
				if (!buttonPressed)
				{
					setTimeout(reject, 0);
				}
			});

			messageBox.show();
		});
	}

	dragGroupItems(dragItem: Item, dragItems: Set<Item>, entityFrom: Entity, entityTo: Entity)
	{
		const isMoveInCurrentContainer = (entityFrom.getId() === entityTo.getId());

		const sortedDragItems = [...dragItems.values()]
			.sort((first: Item, second: Item) => {
				if (first.getSort() < second.getSort()) return 1;
				if (first.getSort() > second.getSort()) return -1;
			})
		;

		const dragItemIds = new Set();
		sortedDragItems
			.forEach((groupedItem: Item) => {
				dragItemIds.add(groupedItem.getId());
				entityTo.appendNodeAfterItem(groupedItem.getNode(), dragItem.getNode());
				if (!isMoveInCurrentContainer)
				{
					this.moveItemFromEntityToEntity(groupedItem, entityFrom, entityTo);
				}
			})
		;

		if (isMoveInCurrentContainer)
		{
			this.moveInCurrentContainer(dragItemIds, entityFrom);
		}
		else
		{
			this.moveInAnotherContainer(dragItemIds, entityFrom, entityTo);
		}
	}

	addMultipleMode(item: Item, dragItems: Set<Item>)
	{

		Dom.addClass(item.getNode(), (dragItems.size > 1 ? '--multiple-drag-many' : '--multiple-drag'));

		dragItems
			.forEach((dragItem: Item) => {
				Dom.addClass(dragItem.getNode(), '--multiple-drag-shadow');
			})
		;
	}

	removeMultipleMode(item: Item, dragItems: Set<Item>)
	{

		Dom.removeClass(item.getNode(), '--multiple-drag');
		Dom.removeClass(item.getNode(), '--multiple-drag-many');

		dragItems
			.forEach((dragItem: Item) => {
				Dom.removeClass(dragItem.getNode(), '--multiple-drag-shadow');
			})
		;
	}

	addSprintContainers(sprint: Sprint)
	{
		if (!sprint.isDisabled())
		{
			this.draggableItems.addContainer(sprint.getListItemsNode());
			this.draggableItems.addDropzone(sprint.getDropzone());
		}
	}

	moveItem(item: Item, button)
	{
		if (!Type.isInteger(item.getId()))
		{
			this.announceMoveDeniedNotSaved();

			return;
		}

		const entity = this.entityStorage.findEntityByItemId(item.getId());
		if (!entity || !this.areItemIdsSaved(entity, this.getItemIdsToMove(entity, item)))
		{
			this.announceMoveDeniedNotSaved();

			return;
		}

		const listToMove = [];

		if (!entity.isFirstItem(item))
		{
			listToMove.push({
				text: Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_MOVE_ONE_UP'),
				attrs: {
					'data-testid': 'tasks-scrum-move-menu-one-up'
				},
				onclick: (event, menuItem) => {
					menuItem.getMenuWindow().close();

					this.moveItemOnePositionUp(item);
				}
			});
		}
		if (this.canMoveItemDown(entity, item))
		{
			listToMove.push({
				text: Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_MOVE_ONE_DOWN'),
				attrs: {
					'data-testid': 'tasks-scrum-move-menu-one-down'
				},
				onclick: (event, menuItem) => {
					menuItem.getMenuWindow().close();

					this.moveItemOnePositionDown(item);
				}
			});
		}

		if (!entity.isFirstItem(item))
		{
			listToMove.push({
				text: Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_MOVE_UP'),
				attrs: {
					'data-testid': 'tasks-scrum-move-menu-to-top'
				},
				onclick: (event, menuItem) => {
					const groupModeItems = entity.getGroupModeItems();

					const sortedItems = [...groupModeItems.values()].sort((first: Item, second: Item) => {
						if (first.getSort() < second.getSort()) return 1;
						if (first.getSort() > second.getSort()) return -1;
					});
					const sortedItemsIds = new Set();

					sortedItems.forEach((groupModeItem: Item) => {
						sortedItemsIds.add(groupModeItem.getId());
						if (groupModeItem.isParentTask() && groupModeItem.isShownSubTasks())
						{
							groupModeItem.hideSubTasks();
						}
						this.moveItemToUp(groupModeItem, entity.getListItemsNode(), false, false);
						groupModeItem.activateBlinking();
					});
					this.emit('itemPositionChanged');

					this.scroller.scrollToItem(sortedItems.values().next().value);

					this.enqueueSortRequest([entity], {
						sortInfo: this.calculateSort(entity.getListItemsNode(), sortedItemsIds),
					}).then(() => {
						this.announceItemPosition(entity, item);
					}).catch((response) => {
						this.handleMoveRequestFailed(response);
					});

					menuItem.getMenuWindow().close();

					entity.deactivateGroupMode();
				}
			});
		}
		if (this.canMoveItemDown(entity, item))
		{
			listToMove.push({
				text: Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_MOVE_DOWN'),
				attrs: {
					'data-testid': 'tasks-scrum-move-menu-to-bottom'
				},
				onclick: (event, menuItem) => {
					const groupModeItems = entity.getGroupModeItems();

					const sortedItems = [...groupModeItems.values()].sort((first: Item, second: Item) => {
						if (first.getSort() > second.getSort()) return 1;
						if (first.getSort() < second.getSort()) return -1;
					});

					this.fadeOutEntity(entity);

					menuItem.getMenuWindow().close();

					this.loadEntityList(entity, !this.hasUnloadedItems(entity))
						.then(() => {
							this.fadeInEntity(entity);

							const sortedItemsIds = new Set();
							sortedItems.forEach((groupModeItem: Item) => {
								sortedItemsIds.add(groupModeItem.getId());
								if (groupModeItem.isParentTask() && groupModeItem.isShownSubTasks())
								{
									groupModeItem.hideSubTasks();
								}
								this.moveItemToDown(groupModeItem, entity.getListItemsNode(), false, false);
								groupModeItem.activateBlinking();
							});
							this.emit('itemPositionChanged');

							this.scroller.scrollToItem(sortedItems.values().next().value);

							const containerPosition = Dom.getPosition(this.planBuilder.getScrumContainer());
							window.scrollTo({ top: containerPosition.top, behavior: 'smooth' });

							this.enqueueSortRequest([entity], {
								sortInfo: this.calculateSort(entity.getListItemsNode(), sortedItemsIds),
							}).then(() => {
								this.announceItemPosition(entity, item);
							}).catch((response) => {
								this.handleMoveRequestFailed(response);
							});

							entity.deactivateGroupMode();
						})
						.catch(() => {
							this.fadeInEntity(entity);
							this.restoreFocusToTrigger(button);
							this.handleMoveFailed();
						})
					;
				}
			});
		}

		listToMove.push({
			text: Loc.getMessage('TASKS_SCRUM_ITEM_ACTIONS_MOVE_TO_ITEM'),
			attrs: {
				'aria-haspopup': 'dialog',
				'data-testid': 'tasks-scrum-move-menu-to-item'
			},
			onclick: (event, menuItem) => {
				menuItem.getMenuWindow().close();

				this.moveToItem(item, button);
			}
		});

		this.showMoveItemMenu(item, button, listToMove);
	}

	moveItemOnePositionUp(item: Item): ?Promise
	{
		if (!Type.isInteger(item.getId()))
		{
			this.announceMoveDeniedNotSaved();

			return;
		}

		const entity = this.entityStorage.findEntityByItemId(item.getId());

		if (!entity || !this.areItemIdsSaved(entity, this.getItemIdsToMove(entity, item)))
		{
			this.announceMoveDeniedNotSaved();

			return;
		}

		const movedItemIds = this.getItemIdsToMove(entity, item);

		this.hideSubTasksInEntity(entity);

		const itemNodes = this.getItemNodes(entity);
		const movedNodes = this.filterMovedNodes(itemNodes, movedItemIds);

		if (movedNodes.length === 0 || itemNodes.indexOf(movedNodes[0]) === 0)
		{
			this.announce(Loc.getMessage('TASKS_SCRUM_A11Y_AT_LIST_START'));

			return;
		}

		movedNodes.forEach((movedNode: HTMLElement) => {
			Dom.insertBefore(movedNode, this.getPreviousItemNode(movedNode));
		});
		this.emit('itemPositionChanged');

		this.scrollItemIntoView(item);

		return this.updateItemsOrder(entity, movedItemIds, () => this.announceItemPosition(entity, item));
	}

	moveItemOnePositionDown(item: Item): ?Promise
	{
		if (!Type.isInteger(item.getId()))
		{
			this.announceMoveDeniedNotSaved();

			return;
		}

		const entity = this.entityStorage.findEntityByItemId(item.getId());

		if (!entity || !this.areItemIdsSaved(entity, this.getItemIdsToMove(entity, item)))
		{
			this.announceMoveDeniedNotSaved();

			return;
		}

		const movedItemIds = this.getItemIdsToMove(entity, item);

		this.hideSubTasksInEntity(entity);

		const itemNodes = this.getItemNodes(entity);
		const movedNodes = this.filterMovedNodes(itemNodes, movedItemIds);

		const lastMovedNode = movedNodes[movedNodes.length - 1];

		if (movedNodes.length === 0)
		{
			this.announce(Loc.getMessage(
				this.#isEntityListFullyLoaded(entity)
					? 'TASKS_SCRUM_A11Y_AT_LIST_END'
					: 'TASKS_SCRUM_A11Y_AT_LOADED_END'
			));

			return;
		}

		if (itemNodes.indexOf(lastMovedNode) === itemNodes.length - 1)
		{
			if (!this.hasUnloadedItems(entity))
			{
				this.announce(Loc.getMessage('TASKS_SCRUM_A11Y_AT_LIST_END'));

				return;
			}

			const loadedItemsCount = entity.getNumberRootItems();

			this.fadeOutEntity(entity);

			return this.loadNextEntityItems(entity)
				.then(() => {
					this.fadeInEntity(entity);

					if (entity.getNumberRootItems() <= loadedItemsCount)
					{
						this.announce(Loc.getMessage('TASKS_SCRUM_A11Y_AT_LIST_END'));

						return;
					}

					return this.moveItemOnePositionDown(item);
				}, () => {
					this.fadeInEntity(entity);
					this.announce(Loc.getMessage('TASKS_SCRUM_A11Y_MOVE_FAILED'), 'assertive');
				})
			;
		}

		[...movedNodes].reverse().forEach((movedNode: HTMLElement) => {
			entity.appendNodeAfterItem(movedNode, this.getNextItemNode(movedNode));
		});
		this.emit('itemPositionChanged');

		this.scrollItemIntoView(item);

		return this.updateItemsOrder(entity, movedItemIds, () => this.announceItemPosition(entity, item));
	}

	scrollItemIntoView(item: Item)
	{
		const itemNode = this.findItemNode(item.getId());

		if (!itemNode)
		{
			return;
		}

		itemNode.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
	}

	updateItemsOrder(entity: Entity, movedItemIds: Set, announceSuccess: Function, snapshot: ?Object = null): Promise
	{
		const sortInfo = this.calculateSort(entity.getListItemsNode(), movedItemIds);

		return this.enqueueSortRequest([entity], { sortInfo })
			.then(
				() => {
					this.restoreFocus(snapshot, 'success');

					announceSuccess();
				},
				(response) => this.handleMoveRequestFailed(response, snapshot),
			)
		;
	}

	canMoveItemDown(entity: Entity, item: Item): boolean
	{
		return !entity.isLastItem(item) || this.hasUnloadedItems(entity);
	}

	hasUnloadedItems(entity: Entity): boolean
	{
		return entity.getNumberRootItems() < entity.getNumberTasks();
	}

	enqueueSortRequest(entities: Array<Entity>, data: Object): Promise
	{
		const entityIds = [...new Set(entities.map((entity: Entity) => entity.getId()))];
		const previousRequests = entityIds.map((entityId) => (
			this.sortRequests.get(entityId) ?? Promise.resolve()
		));
		const request = Promise.all(previousRequests)
			.then(() => this.updateItemSort(data))
		;
		const queuedRequest = request.catch(() => {});

		entityIds.forEach((entityId) => this.sortRequests.set(entityId, queuedRequest));

		queuedRequest.then(() => {
			entityIds.forEach((entityId) => {
				if (this.sortRequests.get(entityId) === queuedRequest)
				{
					this.sortRequests.delete(entityId);
				}
			});
		});

		return request;
	}

	getItemIdsToMove(entity: Entity, item: Item): Set
	{
		const itemIds = new Set();

		entity.getGroupModeItems().forEach((groupModeItem: Item) => {
			itemIds.add(groupModeItem.getId());
		});

		itemIds.add(item.getId());

		return itemIds;
	}

	hideSubTasksInEntity(entity: Entity)
	{
		entity.getItems().forEach((entityItem: Item) => {
			if (entityItem.isParentTask() && entityItem.isShownSubTasks())
			{
				entityItem.hideSubTasks();
			}
		});
	}

	getItemNodes(entity: Entity): Array<HTMLElement>
	{
		return this.getItemNodesInContainer(entity.getListItemsNode());
	}

	getItemNodesInContainer(container: ?HTMLElement): Array<HTMLElement>
	{
		if (!container)
		{
			return [];
		}

		return [...container.children].filter((node: HTMLElement) => node.matches(ITEM_NODE_SELECTOR));
	}

	getSavedItemId(entity: ?Entity, itemId: number | string): ?number
	{
		if (!entity)
		{
			return null;
		}

		const normalizedId = (Type.isInteger(itemId) ? itemId : Number(itemId));
		if (!Type.isInteger(normalizedId) || String(normalizedId) !== String(itemId))
		{
			return null;
		}

		const item = entity.getItems().get(normalizedId);

		return (item && Type.isInteger(item.getId()) ? normalizedId : null);
	}

	areItemIdsSaved(entity: Entity, itemIds: Set): boolean
	{
		return [...itemIds].every((itemId: number | string) => (
			Type.isInteger(itemId) && entity.getItems().has(itemId)
		));
	}

	filterMovedNodes(itemNodes: Array<HTMLElement>, movedItemIds: Set): Array<HTMLElement>
	{
		const movedIds = new Set([...movedItemIds].map((itemId: number | string) => String(itemId)));

		return itemNodes.filter((node: HTMLElement) => movedIds.has(node.dataset.id));
	}

	getPreviousItemNode(itemNode: HTMLElement): ?HTMLElement
	{
		let node = itemNode.previousElementSibling;

		while (node && !node.matches(ITEM_NODE_SELECTOR))
		{
			node = node.previousElementSibling;
		}

		return node;
	}

	getNextItemNode(itemNode: HTMLElement): ?HTMLElement
	{
		let node = itemNode.nextElementSibling;

		while (node && !node.matches(ITEM_NODE_SELECTOR))
		{
			node = node.nextElementSibling;
		}

		return node;
	}

	announceItemPosition(entity: Entity, item: Item)
	{
		const itemNodes = this.getItemNodes(entity);

		const position = itemNodes.findIndex((node: HTMLElement) => node.dataset.id === String(item.getId()));

		if (position < 0)
		{
			return;
		}

		const positionPhraseCode = (
			this.#isEntityListFullyLoaded(entity)
				? 'TASKS_SCRUM_A11Y_POSITION'
				: 'TASKS_SCRUM_A11Y_POSITION_LOADED'
		);

		this.announce(Loc.getMessage(positionPhraseCode, {
			'#num#': position + 1,
			'#total#': itemNodes.length,
		}));
	}

	announce(message: string, politeness: string = 'polite')
	{
		this.emit('a11yAnnounce', {message, politeness});
	}

	announceMoveSuccess(snapshot: ?Object, entityTo: Entity)
	{
		const entityName = this.getEntityName(entityTo);

		if (snapshot && snapshot.selectedCount > 1)
		{
			this.announce(Loc.getMessage('TASKS_SCRUM_A11Y_MOVED_GROUP', {
				'#count#': snapshot.selectedCount,
				'#name#': entityName,
			}));

			return;
		}

		if (entityTo.isBacklog())
		{
			this.announce(Loc.getMessage('TASKS_SCRUM_A11Y_MOVED_TO_BACKLOG'));

			return;
		}

		this.announce(Loc.getMessage('TASKS_SCRUM_A11Y_MOVED_TO_SPRINT', {
			'#name#': entityName,
		}));
	}

	handleMoveCanceled(snapshot: ?Object)
	{
		this.restoreFocus(snapshot, 'confirmCanceled');

		this.announce(Loc.getMessage('TASKS_SCRUM_A11Y_MOVE_CANCELED'), 'assertive');
	}

	handleMoveFailed(snapshot: ?Object = null)
	{
		this.restoreFocus(snapshot, 'serverFailure');

		this.announce(Loc.getMessage('TASKS_SCRUM_A11Y_MOVE_FAILED'), 'assertive');
	}

	handleMoveRequestFailed(response: Object, snapshot: ?Object = null)
	{
		this.handleMoveFailed(snapshot);
		this.requestSender.showErrorAlert(response);
	}

	announceMoveDenied()
	{
		this.announce(Loc.getMessage('TASKS_SCRUM_A11Y_MOVE_DENIED'), 'assertive');
	}

	announceMoveDeniedNotSaved()
	{
		this.announce(Loc.getMessage('TASKS_SCRUM_A11Y_MOVE_DENIED_NOT_SAVED'), 'assertive');
	}

	getEntityName(entity: Entity): string
	{
		return (entity.isBacklog() ? Loc.getMessage('TASKS_SCRUM_BACKLOG_TITLE') : entity.getName());
	}

	takeOperationSnapshot(entityFrom: Entity, item: Item, triggerButton: ?HTMLElement): Object
	{
		const focusedItemId = this.getFocusedItemId();
		const movedItemIds = [...this.getItemIdsToMove(entityFrom, item)];

		this.operationSnapshot = {
			focusedItemId,
			neighbourItemIds: this.getNeighbourItemIds(entityFrom, focusedItemId),
			entityFromId: entityFrom.getId(),
			entityToId: null,
			movedItemIds,
			selectedCount: movedItemIds.length,
			invokedFrom: (triggerButton ? 'panelButton' : 'card'),
			triggerButton,
			focusOrigin: (Type.isElementNode(document.activeElement) ? document.activeElement : null),
		};

		return this.operationSnapshot;
	}

	updateOperationSnapshotTarget(snapshot: ?Object, entityTo: Entity, itemsInTargetOrder: Array<Item>)
	{
		if (!snapshot)
		{
			return;
		}

		snapshot.entityToId = entityTo.getId();
		snapshot.movedItemIds = itemsInTargetOrder.map((movedItem: Item) => movedItem.getId());
		snapshot.selectedCount = itemsInTargetOrder.length;
	}

	dropOperationSnapshot(snapshot: ?Object)
	{
		if (!snapshot || this.operationSnapshot === snapshot)
		{
			this.operationSnapshot = null;
		}
	}

	isItemInOperation(itemId: number | string): boolean
	{
		if (!this.operationSnapshot)
		{
			return false;
		}

		return this.operationSnapshot.movedItemIds
			.some((movedItemId: number | string) => String(movedItemId) === String(itemId))
		;
	}

	takeFocusedItemSnapshot(item: Item, entity: ?Entity): ?Object
	{
		if (!entity || this.isItemInOperation(item.getId()))
		{
			return null;
		}

		const itemNode = item.getNode();

		if (!itemNode || !itemNode.contains(document.activeElement))
		{
			return null;
		}

		return {
			focusedItemId: item.getId(),
			neighbourItemIds: this.getNeighbourItemIds(entity, item.getId()),
			entityFromId: entity.getId(),
			entityToId: null,
			movedItemIds: [item.getId()],
			selectedCount: 0,
			invokedFrom: 'card',
			triggerButton: null,
			focusOrigin: document.activeElement,
		};
	}

	restoreFocusAfterExternalChange(snapshot: ?Object)
	{
		if (!snapshot)
		{
			return;
		}

		const listNode = this.getEntityListNode(snapshot.entityFromId);
		const itemNode = this.findItemNode(snapshot.focusedItemId, listNode);

		if (itemNode)
		{
			const focusOrigin = snapshot.focusOrigin;
			const focusTarget = (
				Type.isElementNode(focusOrigin)
				&& focusOrigin.isConnected
				&& itemNode.contains(focusOrigin)
					? focusOrigin
					: itemNode
			);

			if (this.canMoveFocus(snapshot))
			{
				focusTarget.focus({ preventScroll: true });
			}

			return;
		}

		const focusTarget = this.restoreFocus(snapshot, 'itemLeftList');

		if (!focusTarget)
		{
			return;
		}

		this.announce(Loc.getMessage('TASKS_SCRUM_A11Y_ITEM_LEFT_LIST', {
			'#name#': focusTarget.getAttribute('aria-label') ?? '',
		}));
	}

	restoreFocus(snapshot: ?Object, outcome: string): ?HTMLElement
	{
		if (!snapshot)
		{
			return null;
		}

		const focusTarget = this.getFocusTarget(snapshot, outcome);

		if (focusTarget && this.canMoveFocus(snapshot))
		{
			focusTarget.focus({ preventScroll: true });
		}

		this.dropOperationSnapshot(snapshot);

		return focusTarget;
	}

	getFocusTarget(snapshot: Object, outcome: string): ?HTMLElement
	{
		if (outcome === 'success')
		{
			return this.findItemNode(snapshot.movedItemIds[0]) ?? this.findNeighbourNode(snapshot);
		}

		if (outcome === 'itemLeftList')
		{
			return this.findNeighbourNode(snapshot);
		}

		const button = snapshot.triggerButton;

		if (snapshot.invokedFrom === 'panelButton' && button && button.isConnected)
		{
			return button;
		}

		return this.findItemNode(snapshot.focusedItemId);
	}

	canMoveFocus(snapshot: Object): boolean
	{
		const activeElement = document.activeElement;

		if (!Type.isElementNode(activeElement) || activeElement === document.body)
		{
			return true;
		}

		const isCaretInTextField = (activeElement.matches('input, textarea') || activeElement.isContentEditable);

		if (isCaretInTextField || activeElement.closest('.popup-window'))
		{
			return false;
		}

		return activeElement === snapshot.focusOrigin || activeElement === snapshot.triggerButton;
	}

	keepFocusOnMovedItem(item: Item)
	{
		if (!this.operationSnapshot || document.activeElement !== document.body)
		{
			return;
		}

		const itemNode = this.findItemNode(item.getId());

		if (itemNode)
		{
			itemNode.focus({ preventScroll: true });
		}
	}

	getFocusedItemId(): ?string
	{
		const activeElement = document.activeElement;

		if (!Type.isElementNode(activeElement))
		{
			return null;
		}

		const itemNode = activeElement.closest(ITEM_NODE_SELECTOR);

		return (itemNode ? itemNode.dataset.id : null);
	}

	getNeighbourItemIds(entity: Entity, itemId: ?number | ?string): Array<string>
	{
		if (!itemId)
		{
			return [];
		}

		const itemNodes = this.getItemNodes(entity);

		const position = itemNodes.findIndex((node: HTMLElement) => node.dataset.id === String(itemId));

		if (position < 0)
		{
			return [];
		}

		return [itemNodes[position + 1], itemNodes[position - 1]]
			.filter((node: ?HTMLElement) => Boolean(node))
			.map((node: HTMLElement) => node.dataset.id)
		;
	}

	findNeighbourNode(snapshot: Object): ?HTMLElement
	{
		const listNode = this.getEntityListNode(snapshot.entityFromId);

		if (!listNode)
		{
			return null;
		}

		const neighbourNode = snapshot.neighbourItemIds
			.map((itemId: string) => this.findItemNode(itemId, listNode))
			.find((node: ?HTMLElement) => Boolean(node))
		;

		return neighbourNode ?? listNode;
	}

	findItemNode(itemId: ?number | ?string, container: ?HTMLElement): ?HTMLElement
	{
		const searchNode = container ?? this.planBuilder.getScrumContainer();

		if (!itemId || !searchNode)
		{
			return null;
		}

		return searchNode.querySelector(`.tasks-scrum__item[data-id="${CSS.escape(String(itemId))}"]`);
	}

	getEntityListNode(entityId: number): ?HTMLElement
	{
		const entity = this.entityStorage.findEntityByEntityId(entityId);

		return (entity ? entity.getListItemsNode() : null);
	}

	moveItemToUp(item: Item, listItemsNode, updateSort = true, notifyPositionChanged = true)
	{
		Dom.insertBefore(item.getNode(), listItemsNode.firstElementChild);
		if (notifyPositionChanged)
		{
			this.emit('itemPositionChanged');
		}

		if (updateSort)
		{
			this.updateItemsSort(item, listItemsNode);
		}
	}

	moveItemToDown(item, listItemsNode, updateSort = true, notifyPositionChanged = true)
	{
		Dom.insertBefore(item.getNode(), listItemsNode.lastElementChild);
		if (notifyPositionChanged)
		{
			this.emit('itemPositionChanged');
		}

		if (updateSort)
		{
			this.updateItemsSort(item, listItemsNode);
		}
	}

	updateItemsSort(item: Item, listItemsNode: HTMLElement)
	{
		if (!Type.isInteger(item.getId()))
		{
			this.announceMoveDeniedNotSaved();

			return;
		}

		const entity = this.entityStorage.findEntityByItemId(item.getId());
		if (!entity || !this.areItemIdsSaved(entity, new Set([item.getId()])))
		{
			this.announceMoveDeniedNotSaved();

			return;
		}

		this.enqueueSortRequest([entity], {
			itemIds: [item.getId()],
			sortInfo: this.calculateSort(listItemsNode, new Set([item.getId()])),
		}).catch((response) => {
			this.requestSender.showErrorAlert(response);
		});
	}

	moveInCurrentContainer(itemIds: Set<Item>, entity: Entity)
	{
		if (!this.areItemIdsSaved(entity, itemIds))
		{
			this.announceMoveDeniedNotSaved();

			return Promise.resolve(false);
		}

		return this.enqueueSortRequest([entity], {
			sortInfo: this.calculateSort(entity.getListItemsNode(), itemIds),
		}).catch((response) => {
			this.requestSender.showErrorAlert(response);
		});
	}

	moveInAnotherContainer(itemIds: Set<Item>, sourceEntity: Entity, endEntity: Entity)
	{
		if (!this.areItemIdsSaved(endEntity, itemIds))
		{
			this.announceMoveDeniedNotSaved();

			return Promise.resolve(false);
		}

		return this.enqueueSortRequest([sourceEntity, endEntity], {
			entityId: endEntity.getId(),
			itemIds: [...itemIds],
			sortInfo: this.calculateSort(endEntity.getListItemsNode(), itemIds, true),
		})
			.then(() => this.updateEntityCounters(sourceEntity, endEntity))
			.catch((response) => this.requestSender.showErrorAlert(response))
		;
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

	calculateSort(container, updatedItemsIds?: Set, moveToAnotherEntity = false): ItemsSortInfo
	{
		const listSortInfo = {};
		const entity = this.entityStorage.findEntityByEntityId(container.dataset.entityId);
		const itemIdsByNode = new Map();
		const items = this.getItemNodesInContainer(container).filter((itemNode: HTMLElement) => {
			const itemId = this.getSavedItemId(entity, itemNode.dataset.id);
			if (!Type.isInteger(itemId))
			{
				return false;
			}

			itemIdsByNode.set(itemNode, itemId);

			return true;
		});

		const currentValues = new Map();
		items.forEach((itemNode) => {
			const itemId = itemIdsByNode.get(itemNode);
			const sortValue = parseFloat(itemNode.dataset.sort) || 0;
			currentValues.set(itemId, sortValue);
		});

		if (updatedItemsIds && updatedItemsIds.size > 0)
		{
			const updatedItemIds = new Set([...updatedItemsIds].filter((itemId: number | string) => (
				Type.isInteger(itemId) && entity && entity.getItems().has(itemId)
			)));

			const newSortValues = new Map();
			let currentIndex = 0;
			while (currentIndex < items.length)
			{
				if (!updatedItemIds.has(itemIdsByNode.get(items[currentIndex])))
				{
					currentIndex++;

					continue;
				}

				const groupStartIndex = currentIndex;
				while (
					currentIndex < items.length
					&& updatedItemIds.has(itemIdsByNode.get(items[currentIndex]))
				)
				{
					currentIndex++;
				}

				const groupEndIndex = currentIndex - 1;
				const groupSize = groupEndIndex - groupStartIndex + 1;
				const previousItemId = (
					groupStartIndex > 0 ? itemIdsByNode.get(items[groupStartIndex - 1]) : null
				);
				const nextItemId = (
					currentIndex < items.length ? itemIdsByNode.get(items[currentIndex]) : null
				);
				const previousSort = (
					previousItemId === null ? null : (currentValues.get(previousItemId) || null)
				);
				const nextSort = (
					nextItemId === null ? null : (currentValues.get(nextItemId) || null)
				);

				let sortStep = ITEM_SORT_STEP;
				let firstSort = ITEM_SORT_STEP;
				if (previousSort !== null && nextSort !== null && nextSort > previousSort)
				{
					sortStep = (nextSort - previousSort) / (groupSize + 1);
					firstSort = previousSort + sortStep;
				}
				else if (previousSort !== null)
				{
					firstSort = previousSort + ITEM_SORT_STEP;
				}
				else if (nextSort !== null)
				{
					sortStep = nextSort / (groupSize + 1);
					firstSort = sortStep;
				}

				for (let index = groupStartIndex; index <= groupEndIndex; index++)
				{
					const itemId = itemIdsByNode.get(items[index]);
					const itemPreviousId = (index > 0 ? itemIdsByNode.get(items[index - 1]) : null);
					const itemNextId = (
						index < items.length - 1 ? itemIdsByNode.get(items[index + 1]) : null
					);

					newSortValues.set(itemId, firstSort + sortStep * (index - groupStartIndex));

					listSortInfo[itemId] = {
						previousItemId: itemPreviousId,
						nextItemId: itemNextId,
						tmpId: Text.getRandom(),
						updatedItemId: itemId,
					};

					if (moveToAnotherEntity)
					{
						listSortInfo[itemId].entityId = parseInt(container.dataset.entityId, 10);
					}
				}
			}

			newSortValues.forEach((newSort: number, itemId: number) => {
				const item = (entity ? entity.getItems().get(itemId) : null);
				if (item)
				{
					item.setSort(newSort);
				}
			});
		}

		this.emit('calculateSort', listSortInfo);

		return listSortInfo;
	}

	updateItemSort(data): Promise
	{
		return this.requestSender.updateItemSort(data)
			.then((response) => {
				const itemsSortInfo = (
					Type.isPlainObject(response.data) ? response.data.items : null
				);
				if (Type.isPlainObject(itemsSortInfo))
				{
					Object.entries(itemsSortInfo).forEach(([itemId, sortInfo]) => {
						const item = this.entityStorage.findItemByItemId(parseInt(itemId, 10));
						const sort = parseFloat(sortInfo.sort);
						if (item && Number.isFinite(sort))
						{
							item.setSort(sort);
						}
					});
				}

				return response;
			})
		;
	}

	moveToAnotherEntity(entityFrom: Entity, item: Item, targetEntity: ?Entity, bindButton?: HTMLElement): Promise
	{
		if (!this.areItemIdsSaved(entityFrom, this.getItemIdsToMove(entityFrom, item)))
		{
			this.announceMoveDeniedNotSaved();

			return Promise.resolve(false);
		}

		const isMoveToSprint = (Type.isNull(targetEntity));

		const sprints = (isMoveToSprint ? this.entityStorage.getSprintsAvailableForFilling(entityFrom) : null);

		const needsNewSprint = (isMoveToSprint && sprints.size === 0);

		if (needsNewSprint && this.creatingSprint)
		{
			return Promise.resolve(false);
		}

		const snapshot = this.takeOperationSnapshot(entityFrom, item, bindButton);

		if (isMoveToSprint)
		{
			if (sprints.size > 1)
			{
				this.showListSprintsToMove(entityFrom, item, bindButton, snapshot);

				return Promise.resolve(false);
			}

			if (needsNewSprint)
			{
				this.creatingSprint = true;

				return this.planBuilder.createSprint()
					.then((sprint: ?Sprint) => {
						if (!sprint)
						{
							this.handleMoveFailed(snapshot);

							return false;
						}

						this.moveToWithGroupMode(entityFrom, sprint, item, true, false, snapshot);

						return true;
					})
					.finally(() => {
						this.creatingSprint = false;
					})
				;
			}

			this.moveToWithGroupMode(
				entityFrom,
				sprints.values().next().value,
				item,
				true,
				false,
				snapshot,
			);

			return Promise.resolve(true);
		}

		const message = Loc.getMessage('TASKS_SCRUM_CONFIRM_TEXT_MOVE_TASKS_FROM_ACTIVE');

		return this.onMoveConfirm(entityFrom, message)
			.then(
				() => {
					this.moveToWithGroupMode(entityFrom, targetEntity, item, false, false, snapshot);

					return true;
				},
				() => {
					this.handleMoveCanceled(snapshot);

					return false;
				},
			)
		;
	}

	moveToWithGroupMode(
		entityFrom: Entity,
		entityTo: Entity,
		item?: Item,
		moveToEnd = true,
		update = true,
		snapshot: ?Object = null,
	)
	{
		const groupModeItems = entityFrom.getGroupModeItems();

		if (item && !groupModeItems.has(item.getId()))
		{
			groupModeItems.set(item.getId(), item);
		}

		const sortedItems = [...groupModeItems.values()].sort((first: Item, second: Item) => {
			if (moveToEnd)
			{
				if (first.getSort() > second.getSort()) return 1;
				if (first.getSort() < second.getSort()) return -1;
			}
			else
			{
				if (first.getSort() < second.getSort()) return 1;
				if (first.getSort() > second.getSort()) return -1;
			}
		});

		const itemsInTargetOrder = (moveToEnd ? sortedItems : [...sortedItems].reverse());

		this.updateOperationSnapshotTarget(snapshot, entityTo, itemsInTargetOrder);

		const updateVisibilitySprints = (
			entityTo.isBacklog()
				? Promise.resolve()
				: this.planBuilder.updateVisibilitySprints(entityTo)
		);

		updateVisibilitySprints
			.then(() => {
				this.fadeOutEntity(entityTo);

				const immediately = (!moveToEnd || !entityTo.isWaitingLoadItems());

				return this.loadEntityList(entityTo, immediately)
					.then(() => {
						this.fadeInEntity(entityTo);

						const sortedItemsIds = new Set();

						sortedItems.forEach((groupModeItem: Item) => {
							this.moveTo(entityFrom, entityTo, groupModeItem, moveToEnd, update);
							sortedItemsIds.add(groupModeItem.getId());
							groupModeItem.activateBlinking();
						});

						this.scroller.scrollToItem(sortedItems.values().next().value);

						this.enqueueSortRequest([entityFrom, entityTo], {
							entityId: entityTo.getId(),
							itemIds: [...sortedItemsIds],
							sortInfo: this.calculateSort(entityTo.getListItemsNode(), sortedItemsIds, true),
						})
							.then(() => {
								this.updateEntityCounters(entityFrom, entityTo);

								if (snapshot)
								{
									this.restoreFocus(snapshot, 'success');

									this.announceMoveSuccess(snapshot, entityTo);
								}
							})
							.catch((response) => this.handleMoveRequestFailed(response, snapshot))
						;

						entityFrom.deactivateGroupMode();
						entityTo.deactivateGroupMode();
					})
				;
			})
			.catch(() => {
				this.fadeInEntity(entityTo);

				this.handleMoveFailed(snapshot);
			})
		;
	}

	moveTo(
		entityFrom: Entity,
		entityTo: Entity,
		item: Item,
		moveToEnd = true,
		update = true,
		notifyPositionChanged = true
	)
	{
		const itemNode = item.getNode();
		const entityListNode = entityTo.getListItemsNode();

		if (item.isParentTask() && item.isShownSubTasks())
		{
			item.hideSubTasks();
		}

		if (moveToEnd)
		{
			Dom.insertBefore(itemNode, entityListNode.lastElementChild);
		}
		else
		{
			Dom.insertBefore(itemNode, entityListNode.firstElementChild);
		}

		this.moveItemFromEntityToEntity(item, entityFrom, entityTo);
		if (notifyPositionChanged)
		{
			this.emit('itemPositionChanged');
		}

		this.keepFocusOnMovedItem(item);

		if (update)
		{
			this.onMoveItemUpdate(entityFrom, entityTo, item);
		}
	}

	moveToPosition(entityFrom: Entity, entityTo: Entity, item: Item)
	{
		const itemNode = item.getNode() ?? item.render();
		const itemSort = item.getSort();

		const entityListNode = entityTo.getListItemsNode();
		if (entityFrom.getId() === entityTo.getId() && itemNode.parentNode === entityListNode)
		{
			Dom.remove(itemNode);
		}

		const bindItemNode = this.#findInsertionPosition(entityListNode, itemSort);
		const loaderNode = entityTo.getLoaderNode();

		if (Dom.hasClass(bindItemNode, 'tasks-scrum__item'))
		{
			const bindItem = this.entityStorage.findItemByItemId(parseInt(bindItemNode.dataset.id, 10));
			if (bindItem.isParentTask() && bindItem.isShownSubTasks())
			{
				bindItem.hideSubTasks();
			}

			Dom.insertBefore(itemNode, bindItemNode);
		}
		else if (loaderNode)
		{
			Dom.insertBefore(itemNode, loaderNode);
		}
		else
		{
			Dom.append(itemNode, entityListNode);
		}

		this.moveItemFromEntityToEntity(item, entityFrom, entityTo);
		this.emit('itemPositionChanged');

		this.updateEntityCounters(entityFrom, entityTo);
	}

	#findInsertionPosition(container: HTMLElement, targetSort: number): ?HTMLElement
	{
		const items = [...container.children]
			.filter((itemNode) => Dom.hasClass(itemNode, 'tasks-scrum__item') && !Type.isUndefined(itemNode.dataset.sort))
		;
		if (items.length === 0)
		{
			return null;
		}

		let left = 0;
		let right = items.length - 1;
		let result = null;

		while (left <= right)
		{
			const mid = Math.floor((left + right) / 2);
			const midSort = parseFloat(items[mid].dataset.sort) || 0;

			if (midSort >= targetSort)
			{
				result = items[mid];
				right = mid - 1;
			}
			else
			{
				left = mid + 1;
			}
		}

		return result;
	}

	moveItemFromEntityToEntity(item: Item, entityFrom: Entity, entityTo: Entity)
	{
		if (entityFrom.getId() !== entityTo.getId() && !item.isSubTask())
		{
			entityFrom.adjustNumberTasks(-1);
			entityTo.adjustNumberTasks(1);
		}

		entityFrom.removeItem(item);

		item.setParentEntity(entityTo.getId(), entityTo.getEntityType());

		entityTo.setItem(item);

		entityFrom.getListItems()?.refreshFocusZone();
		entityTo.getListItems()?.refreshFocusZone();
	}

	showListSprintsToMove(entityFrom: Entity, item: Item, button: HTMLElement, snapshot: Object)
	{
		const id = `item-sprint-action-${entityFrom.getEntityType() + entityFrom.getId() + item.getId()}`;

		if (this.moveToSprintMenu)
		{
			this.moveToSprintMenu.getPopupWindow().close();

			return;
		}

		this.moveToSprintMenu = new Menu({
			id: id,
			bindElement: button,
			offsetTop: 12,
			offsetLeft: -32,
			ariaLabel: Loc.getMessage('TASKS_SCRUM_A11Y_SPRINT_MENU_LABEL'),
			focusTrap: true
		});

		this.setMenuTriggerState(button, true);

		let sprintSelected = false;

		this.entityStorage.getSprints().forEach((sprint) => {
			if (!sprint.isCompleted() && !this.isSameSprint(entityFrom, sprint))
			{
				this.moveToSprintMenu.addMenuItem({
					text: sprint.getName(),
					onclick: (event, menuItem) => {
						let message = Loc.getMessage('TASKS_SCRUM_CONFIRM_TEXT_MOVE_TASK_FROM_ACTIVE');
						if (entityFrom.isGroupMode())
						{
							message = Loc.getMessage('TASKS_SCRUM_CONFIRM_TEXT_MOVE_TASKS_FROM_ACTIVE');
						}

						sprintSelected = true;

						this.onMoveConfirm(entityFrom, message)
							.then(
								() => {
									this.moveToWithGroupMode(entityFrom, sprint, item, true, false, snapshot);
								},
								() => {
									this.handleMoveCanceled(snapshot);
								},
							)
						;
						menuItem.getMenuWindow().close();
					}
				});
			}
		});

		this.moveToSprintMenu.getPopupWindow().subscribe('onClose', () => {
			const menuContainer = this.moveToSprintMenu.getPopupWindow().getPopupContainer();

			this.moveToSprintMenu.destroy();
			this.moveToSprintMenu = null;
			this.setMenuTriggerState(button, false);

			if (!sprintSelected)
			{
				this.restoreFocusToTrigger(button, menuContainer);
				this.dropOperationSnapshot(snapshot);
			}

			this.emit('moveToSprintMenuClose');
		});

		this.moveToSprintMenu.show();
	}

	isSameSprint(first: Sprint, second: Sprint): boolean
	{
		return (first.getEntityType() === 'sprint' && first.getId() === second.getId());
	}

	showMoveItemMenu(item, button, listToMove)
	{
		const id = `item-move-${item.getId()}`;

		if (this.moveItemMenu)
		{
			this.moveItemMenu.getPopupWindow().close();

			return;
		}

		this.moveItemMenu = new Menu({
			id: id,
			bindElement: button,
			offsetTop: 12,
			offsetLeft: -28,
			ariaLabel: Loc.getMessage('TASKS_SCRUM_A11Y_MOVE_MENU_LABEL'),
			focusTrap: true
		});

		this.setMenuTriggerState(button, true);

		listToMove.forEach((item) => {
			this.moveItemMenu.addMenuItem(item);
		});

		this.moveItemMenu.getPopupWindow().subscribe('onClose', () => {
			const menuContainer = this.moveItemMenu.getPopupWindow().getPopupContainer();

			this.moveItemMenu.destroy();
			this.moveItemMenu = null;
			this.setMenuTriggerState(button, false);
			this.restoreFocusToTrigger(button, menuContainer);
			this.emit('moveMenuClose');
		});

		this.moveItemMenu.show();
	}

	setMenuTriggerState(button: ?HTMLElement, expanded: boolean)
	{
		if (!button)
		{
			return;
		}

		Dom.attr(button, 'aria-haspopup', 'menu');

		setExpanded(button, expanded);
	}

	restoreFocusToTrigger(button: ?HTMLElement, closingContainer: ?HTMLElement = null)
	{
		restoreTriggerFocus(button, document, closingContainer);
	}

	moveToItem(item: Item, button: HTMLElement)
	{
		const entity = this.entityStorage.findEntityByItemId(item.getId());

		if (!entity)
		{
			return;
		}

		const snapshot = this.takeOperationSnapshot(entity, item, button);

		if (this.#isEntityListFullyLoaded(entity))
		{
			this.showMoveToItemDialog(entity, item, button, snapshot);

			return;
		}

		this.announce(Loc.getMessage('TASKS_SCRUM_A11Y_LIST_LOADING'));

		this.fadeOutEntity(entity);

		this.loadEntityList(entity, false)
			.then(() => {
				this.fadeInEntity(entity);

				if (!this.isMoveToItemRequestActual(item, button, snapshot))
				{
					this.dropOperationSnapshot(snapshot);

					return;
				}

				this.showMoveToItemDialog(entity, item, button, snapshot);
			})
			.catch(() => {
				this.fadeInEntity(entity);

				if (!this.isMoveToItemRequestActual(item, button, snapshot))
				{
					this.dropOperationSnapshot(snapshot);

					return;
				}

				this.handleMoveFailed(snapshot);
			})
		;
	}

	isMoveToItemRequestActual(item: Item, button: HTMLElement, snapshot: Object): boolean
	{
		const itemNode = item.getNode();

		return Boolean(
			this.operationSnapshot === snapshot
			&& snapshot.movedItemIds.every((movedItemId: number | string) => {
				const movedItemEntity = this.entityStorage.findEntityByItemId(movedItemId);

				return Boolean(movedItemEntity && movedItemEntity.getId() === snapshot.entityFromId);
			})
			&& button.isConnected
			&& Dom.isShown(button)
			&& itemNode
			&& itemNode.isConnected
		);
	}

	#isEntityListFullyLoaded(entity: Entity): boolean
	{
		return (
			this.planBuilder.isAllItemsLoaded(entity)
			|| (!entity.isWaitingLoadItems() && !this.planBuilder.isLoadItemsRepeatLimitReached(entity))
		);
	}

	showMoveToItemDialog(entity: Entity, item: Item, button: HTMLElement, snapshot: Object)
	{
		if (this.moveToItemDialog)
		{
			this.dropOperationSnapshot(snapshot);

			return;
		}

		if (!this.isMoveToItemRequestActual(item, button, snapshot))
		{
			this.dropOperationSnapshot(snapshot);

			return;
		}

		const targets = this.getMoveToItemTargets(entity, snapshot);

		if (targets.length === 0)
		{
			this.announceMoveDenied();
			this.dropOperationSnapshot(snapshot);

			return;
		}

		let neighbourSelected = false;

		this.moveToItemDialog = new Dialog({
			targetNode: button,
			enableSearch: true,
			ariaLabel: Loc.getMessage('TASKS_SCRUM_A11Y_MOVE_TO_ITEM_DIALOG_LABEL'),
			items: targets,
			events: {
				'Item:onSelect': (baseEvent: BaseEvent) => {
					const selectedItem = baseEvent.getData().item;

					neighbourSelected = true;

					this.moveToItemDialog.hide();

					this.moveItemBeforeItem(
						entity,
						item,
						selectedItem.getId(),
						selectedItem.getTitle(),
						snapshot,
					);
				},
				onHide: () => {
					const dialogContainer = this.moveToItemDialog.getPopup().getPopupContainer();

					this.moveToItemDialog.destroy();
					this.moveToItemDialog = null;

					this.restoreFocusToTrigger(button, dialogContainer);

					if (!neighbourSelected)
					{
						this.dropOperationSnapshot(snapshot);
					}
				}
			}
		});

		this.moveToItemDialog.show();
	}

	getMoveToItemTargets(entity: Entity, snapshot: Object): Array<Object>
	{
		const excludedItemIds = new Set(snapshot.movedItemIds);

		const itemNodes = this.getItemNodes(entity);

		const itemsByNodeId = new Map();

		entity.getItems().forEach((entityItem: Item) => {
			itemsByNodeId.set(String(entityItem.getId()), entityItem);
		});

		const targets = [];

		itemNodes.forEach((node: HTMLElement, index: number) => {
			const targetItem = itemsByNodeId.get(node.dataset.id);

			if (!targetItem || !Type.isInteger(targetItem.getId()) || excludedItemIds.has(targetItem.getId()))
			{
				return;
			}

			targets.push({
				id: targetItem.getId(),
				entityId: MOVE_TO_ITEM_ENTITY_ID,
				tabs: MOVE_TO_ITEM_TAB_ID,
				title: targetItem.getName().getValue(),
				subtitle: Loc.getMessage('TASKS_SCRUM_A11Y_POSITION', {
					'#num#': index + 1,
					'#total#': itemNodes.length,
				}),
			});
		});

		return targets;
	}

	moveItemBeforeItem(
		entity: Entity,
		item: Item,
		neighbourId: number | string,
		neighbourName: string,
		snapshot: ?Object,
	)
	{
		const movedItemIds = (
			snapshot
				? new Set(snapshot.movedItemIds)
				: this.getItemIdsToMove(entity, item)
		);

		this.hideSubTasksInEntity(entity);

		const itemNodes = this.getItemNodes(entity);

		const neighbourNode = itemNodes.find((node: HTMLElement) => node.dataset.id === String(neighbourId));

		if (!neighbourNode)
		{
			this.restoreFocus(snapshot, 'clientDenied');

			this.announce(Loc.getMessage('TASKS_SCRUM_A11Y_MOVE_FAILED'), 'assertive');

			return;
		}

		this.filterMovedNodes(itemNodes, movedItemIds).forEach((movedNode: HTMLElement) => {
			Dom.insertBefore(movedNode, neighbourNode);
		});
		this.emit('itemPositionChanged');

		this.updateItemsOrder(
			entity,
			movedItemIds,
			() => {
				this.announce(Loc.getMessage('TASKS_SCRUM_A11Y_MOVED_BEFORE_ITEM', {
					'#name#': neighbourName,
				}));
			},
			snapshot,
		);
	}

	retryLoadedItemsSortSync(entity: Entity): Promise
	{
		return new Promise((resolve, reject) => {
			setTimeout(() => {
				this.syncLoadedItemsSort(entity).then(resolve, reject);
			}, SORT_SYNC_RETRY_DELAY);
		});
	}

	syncLoadedItemsSort(entity: Entity): Promise
	{
		const itemIds = this.getItemNodes(entity)
			.map((node: HTMLElement) => parseInt(node.dataset.id, 10))
			.filter((itemId: number) => itemId > 0)
		;

		if (itemIds.length === 0)
		{
			return Promise.resolve();
		}

		return this.requestSender.getItemData({itemIds})
			.then((response) => {
				response.data.forEach((itemData: ItemParams) => {
					const loadedItem = this.entityStorage.findItemByItemId(itemData.id);
					if (loadedItem && !Type.isUndefined(itemData.sort))
					{
						loadedItem.setSort(itemData.sort);
					}
				});
			})
		;
	}

	hasActionPanelDialog(): boolean
	{
		return Boolean(this.moveItemMenu || this.moveToSprintMenu || this.moveToItemDialog);
	}

	hasFocusInsideActionPanelDialog(): boolean
	{
		return hasFocusInsidePopups(this.getActionPanelDialogPopups(), document);
	}

	getActionPanelDialogPopups(): Array<Object>
	{
		return [
			(this.moveItemMenu ? this.moveItemMenu.getPopupWindow() : null),
			(this.moveToSprintMenu ? this.moveToSprintMenu.getPopupWindow() : null),
			(this.moveToItemDialog ? this.moveToItemDialog.getPopup() : null),
		].filter((popup: ?Object) => Boolean(popup));
	}

	closeActionPanelDialogs()
	{
		if (this.moveItemMenu)
		{
			this.moveItemMenu.getPopupWindow().close();
		}

		if (this.moveToSprintMenu)
		{
			this.moveToSprintMenu.getPopupWindow().close();
		}

		if (this.moveToItemDialog)
		{
			this.moveToItemDialog.hide();
		}
	}

	cancelPendingOperation()
	{
		this.closeActionPanelDialogs();

		this.dropOperationSnapshot();
	}

	loadEntityList(entity: Entity, immediately: boolean = false): Promise
	{
		if (immediately)
		{
			return Promise.resolve();
		}

		return this.planBuilder.loadAllItems(entity);
	}

	loadNextEntityItems(entity: Entity): Promise
	{
		return Promise.resolve(this.planBuilder.loadItems(entity, true));
	}

	fadeOutEntity(entity: Entity)
	{
		entity.fadeOut();

		entity.showListLoader();
	}

	fadeInEntity(entity: Entity)
	{
		entity.hideListLoader();

		entity.fadeIn();
	}
}
