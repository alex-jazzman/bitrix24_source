import { EventEmitter, type BaseEvent } from 'main.core.events';
import { Loc, Dom, Tag, Type, Text, Event, Runtime } from 'main.core';

import { PULL as Pull } from 'pull.client';

import { PullItem, type UpdateParams } from './pull.item';

import { KanbanComponent, type AjaxComponentParams } from './kanban.component';
import { FinishMoveController, createScrumKanbanGrid } from './finish.move.controller';

import './css/base.css';

type Column = {
	id: number,
	name: string,
	sort: number,
	color: string,
	total: number,
	type: string
}

type Item = {
	id: number,
	parentId: number,
	columnId: number
}

type ParentTask = {
	id: number,
	name: string,
	completed: 'Y' | 'N',
	storyPoints: string,
	isVisibilitySubtasks: 'Y' | 'N',
	parentId: number,
	columnId: number,
	columns: Array<Column>,
	items: Array<Item>
}

type Params = {
	signedParameters: string,
	filterId: string,
	defaultPresetId: string,
	ajaxComponentPath: string,
	ajaxComponentParams: AjaxComponentParams,
	siteTemplateId: string,
	sprintSelected: boolean,
	isActiveSprint: boolean,
	parentTasks: {
		[id: number]: ParentTask
	}
}

type BulkActionOption = {
	value: string | number,
	text: string,
}

type BulkActionParameter = {
	name: string,
	type: string,
	options?: Array<BulkActionOption>,
}

type BulkAction = {
	id: string,
	text: string,
	parameters: Array<BulkActionParameter>,
}

type BulkActions = {
	enabled: boolean,
	items: Array<BulkAction>,
}

type KanbanParams = {
	columns: Object,
	items: Object,
	bulkActions: BulkActions,
	customSectionsFields: Object,
	pathToTask: string,
	pathToTaskCreate: string,
	pathToUser: string,
	addItemInSlider: boolean,
	newTaskOrder: string,
	setClientDate: boolean,
	admins: Object,
	ownerId: number,
	currentUserId: number,
	groupId: number,
	kanbanHeader: boolean,
	parentTaskId?: number,
	parentTaskName?: string,
	parentTaskCompleted?: boolean
}

type Response = {
	columns: Object,
	items: Object,
	parentTasks: {
		[id: number]: ParentTask
	}
}

export class KanbanManager
{
	constructor(params: Params)
	{
		this.groupId = parseInt(params.groupId, 10);
		this.filterId = params.filterId;
		this.siteTemplateId = params.siteTemplateId;
		this.ajaxComponentPath = params.ajaxComponentPath;
		this.ajaxComponentParams = params.ajaxComponentParams;
		this.sprintSelected = params.sprintSelected;
		this.isActiveSprint = params.isActiveSprint;

		this.kanbanHeader = null;
		this.kanban = null;
		this.kanbanGroupedByParentTasks = new Map();
		this.parentHeaderRequestIds = new Map();
		this.boardGeneration = 0;
		this.resyncPromise = null;
		this.resyncRequested = false;

		this.parentTasks = params.parentTasks;

		this.kanbanComponent = new KanbanComponent({
			filterId: params.filterId,
			defaultPresetId: params.defaultPresetId,
			ajaxComponentPath: params.ajaxComponentPath,
			ajaxComponentParams: params.ajaxComponentParams,
		});

		this.finishMoveController = new FinishMoveController({
			groupId: params.ajaxComponentParams?.GROUP_ID,
		});

		this.pullItem = new PullItem({
			groupId: this.groupId,
		});
		this.pullItem.subscribe('itemUpdated', this.onItemUpdated.bind(this));

		EventEmitter.subscribe('BX.Main.Filter:apply', (event: BaseEvent) => {
			this.requestResync();
		});

		EventEmitter.subscribe('tasks:kanban:resyncRequest', this.onResyncRequest.bind(this));

		EventEmitter.subscribe('onTasksGroupSelectorChange', this.onChangeSprint.bind(this));

		EventEmitter.subscribe('tasks-kanban-settings-fields-view', () => this.kanban.showFieldsSelectPopup());

		Pull.subscribe(this.pullItem);
	}

	drawKanban(renderTo: HTMLElement, params: KanbanParams)
	{
		if (!this.sprintSelected)
		{
			this.showNotSprintMessage(renderTo);

			return;
		}

		this.inputRenderTo = renderTo;
		this.inputKanbanParams = params;

		this.drawKanbanHeader(renderTo, params);
		this.drawKanbanWithoutGrouping(renderTo, params);
		this.drawKanbanInGroupingMode(renderTo, params);
		this.fillNeighborKanbans();
		this.updateHeaderColumns();

		this.adjustGroupHeadersWidth();
		EventEmitter.subscribe(this.kanbanHeader, 'Kanban.Grid:onColumnAddedAsync', () => {
			this.adjustGroupHeadersWidth();
		});
		EventEmitter.subscribe(this.kanbanHeader, 'Kanban.Grid:onColumnRemovedAsync', () => {
			setTimeout(() => {
				this.adjustGroupHeadersWidth();
			}, 200);
		});
	}

	getKanbanHeader()
	{
		return this.kanbanHeader;
	}

	getKanban()
	{
		return this.kanban;
	}

	getKanbansGroupedByParentTasks(): Map
	{
		return this.kanbanGroupedByParentTasks;
	}

	drawKanbanInGroupingMode(renderTo: HTMLElement, params: KanbanParams)
	{
		Dom.addClass(renderTo, 'tasks-scrum-kanban');

		if (this.isParentTaskGrouping())
		{
			for (const parentTaskId of Object.keys(this.parentTasks))
			{
				if (this.parentTasks[parentTaskId].isVisibilitySubtasks === 'N')
				{
					delete this.parentTasks[parentTaskId];

					if (!this.kanban.getItem(parentTaskId))
					{
						this.kanban.refreshTask(parentTaskId);
					}

					continue;
				}

				const kanbanNode = this.createParentTaskKanbanNode(this.parentTasks[parentTaskId]);
				const parentTaskCompleted = (this.parentTasks[parentTaskId].completed === 'Y');
				if (parentTaskCompleted)
				{
					this.setTextDecorationToParentTaskName(kanbanNode);
				}
				Dom.append(kanbanNode, renderTo);

				const tickButtonNode = kanbanNode.querySelector('.tasks-scrum-kanban-group-header-tick');
				Event.bind(tickButtonNode, 'click', () => {
					this.toggleGroupingVisibility(kanbanNode);
				});

				const container = kanbanNode.querySelector('.tasks-scrum-kanban-container');
				this.drawKanbanGroupedByParentTasks(this.parentTasks[parentTaskId], container, params);
			}
		}
	}

	drawKanbanHeader(renderTo: HTMLElement, params: KanbanParams)
	{
		const headerParams = Runtime.clone(params);

		headerParams.kanbanHeader = true;
		headerParams.items = [];

		this.kanbanHeader = createScrumKanbanGrid(
			this.finishMoveController,
			this.getKanbanParams(renderTo, headerParams),
		);

		this.kanbanHeader.draw();
	}

	drawKanbanWithoutGrouping(renderTo: HTMLElement, params: KanbanParams)
	{
		this.kanban = createScrumKanbanGrid(
			this.finishMoveController,
			this.getKanbanParams(renderTo, params),
		);

		this.bindSelectionCoordination(this.kanban);

		EventEmitter.subscribe(
			this.kanban,
			'Kanban.Grid:onAddParentTask',
			(baseEvent: BaseEvent) => {
				const parentTask: ParentTask = baseEvent.getData();
				this.createParentTaskKanban(parentTask);
				this.fillNeighborKanbans();
				this.adjustGroupHeadersWidth();
				this.kanban.addItemsFromQueue();
			},
		);

		this.kanban.draw();
	}

	drawKanbanGroupedByParentTasks(parentTask: ParentTask, renderTo: HTMLElement, params: KanbanParams)
	{
		const parentTaskId = parseInt(parentTask.id, 10);

		const headerParams = Runtime.clone(params);

		headerParams.columns = parentTask.columns;
		headerParams.items = parentTask.items;
		headerParams.parentTaskId = parentTaskId;
		headerParams.parentTaskName = parentTask.name;
		headerParams.parentTaskCompleted = (parentTask.completed === 'Y');

		const kanban = createScrumKanbanGrid(
			this.finishMoveController,
			this.getKanbanParams(renderTo, headerParams),
		);

		this.bindSelectionCoordination(kanban);

		kanban.draw();

		if (headerParams.parentTaskCompleted && !kanban.hasItemInProgress())
		{
			const container = kanban.getRenderToContainer().closest('.tasks-scrum-parent-task-kanban');
			this.downGroupingVisibility(container);
		}

		EventEmitter.subscribe(
			kanban,
			'Kanban.Grid:onCompleteParentTask',
			() => {
				this.onCompleteParentTask(kanban);
			},
		);

		EventEmitter.subscribe(
			kanban,
			'Kanban.Grid:onRenewParentTask',
			() => {
				this.onRenewParentTask(kanban);
			},
		);

		EventEmitter.subscribe(
			kanban,
			'Kanban.Grid:onProceedParentTask',
			() => {
				this.onProceedParentTask(kanban);
			},
		);

		EventEmitter.subscribe(
			kanban,
			'Kanban.Grid:onAddItemInProgress',
			(baseEvent: BaseEvent) => {
				const container = kanban.getRenderToContainer().closest('.tasks-scrum-parent-task-kanban');
				this.upGroupingVisibility(container);
			},
		);

		this.kanbanGroupedByParentTasks.set(parentTaskId, kanban);
	}

	/**
	 * Grouped sprint draws a separate grid per parent task, and each grid owns its selection and its
	 * action panel. Without coordination several panels stay visible at once while an action applies
	 * only to the grid the pressed panel belongs to.
	 */
	bindSelectionCoordination(kanban)
	{
		EventEmitter.subscribe(kanban, 'Kanban.Item:select', () => {
			this.keepSelectionInSingleKanban(kanban);
		});
	}

	keepSelectionInSingleKanban(activeKanban)
	{
		this.getSelectableKanbans().forEach((kanban) => {
			if (kanban === activeKanban)
			{
				return;
			}

			if (kanban.getSelectedItems().length > 0)
			{
				kanban.clearSelection();
			}

			kanban.destroyActionPanel();
		});
	}

	getSelectableKanbans(): Array
	{
		return [this.kanban, ...this.kanbanGroupedByParentTasks.values()].filter(Boolean);
	}

	fillNeighborKanbans()
	{
		this.addNeighborKanban(this.kanbanHeader);

		this.addNeighborKanban(this.kanban);

		this.kanbanGroupedByParentTasks.forEach((parentTaskKanban) => {
			this.addNeighborKanban(parentTaskKanban);
		});
	}

	cleanNeighborKanbans()
	{
		this.kanbanHeader.cleanNeighborGrids();

		this.kanban.cleanNeighborGrids();

		this.kanbanGroupedByParentTasks
			.forEach((parentTaskKanban) => {
				this.removeParentTaskKanban(parentTaskKanban);
				parentTaskKanban.cleanNeighborGrids();
			})
		;

		this.kanbanGroupedByParentTasks.clear();
	}

	updateHeaderColumns()
	{
		this.kanbanHeader.updateTotals();
	}

	addNeighborKanban(kanban)
	{
		this.kanbanHeader.addNeighborGrid(kanban);

		this.kanban.addNeighborGrid(kanban);

		this.kanbanGroupedByParentTasks.forEach((parentTaskKanban) => {
			parentTaskKanban.addNeighborGrid(kanban);
		});
	}

	getKanbanParams(renderTo: HTMLElement, params: KanbanParams): Object
	{
		return {
			isGroupingMode: true,
			gridHeader: params.kanbanHeader,
			multiSelect: this.isActiveSprint && params.bulkActions.enabled === true,
			parentTaskId: params.parentTaskId || 0,
			parentTaskName: params.parentTaskName || '',
			parentTaskCompleted: params.parentTaskCompleted || false,
			renderTo,
			itemType: 'BX.Tasks.Kanban.Item',
			columnType: 'BX.Tasks.Kanban.Column',
			canAddColumn: this.isActiveSprint,
			canEditColumn: this.isActiveSprint,
			canRemoveColumn: this.isActiveSprint,
			canSortColumn: this.isActiveSprint,
			canAddItem: (!params.addItemInSlider && this.isActiveSprint),
			canSortItem: this.isActiveSprint,
			bgColor: this.siteTemplateId,
			columns: params.columns,
			items: params.items,
			addItemTitleText: Loc.getMessage('KANBAN_QUICK_TASK'),
			addDraftItemInfo: Loc.getMessage('KANBAN_QUICK_TASK_ITEM_INFO'),
			data: {
				kanbanType: 'K',
				ajaxHandlerPath: this.ajaxComponentPath,
				bulkActions: params.bulkActions,
				pathToTask: params.pathToTask,
				pathToTaskCreate: params.pathToTaskCreate,
				pathToUser: params.pathToUser,
				addItemInSlider: params.addItemInSlider,
				params: this.ajaxComponentParams,
				gridId: this.filterId,
				newTaskOrder: params.newTaskOrder,
				setClientDate: params.setClientDate,
				clientDate: BX.date.format(BX.date.convertBitrixFormat(Loc.getMessage('FORMAT_DATE'))),
				clientTime: BX.date.format(BX.date.convertBitrixFormat(Loc.getMessage('FORMAT_DATETIME'))),
				rights: {
					canAddColumn: this.isActiveSprint,
					canEditColumn: this.isActiveSprint,
					canRemoveColumn: this.isActiveSprint,
					canSortColumn: this.isActiveSprint,
					canAddItem: this.isActiveSprint,
					canSortItem: this.isActiveSprint,
				},
				admins: params.admins,
				customSectionsFields: params.customSectionsFields || {},
			},
			messages: {
				ITEM_TITLE_PLACEHOLDER: Loc.getMessage('KANBAN_ITEM_TITLE_PLACEHOLDER'),
				COLUMN_TITLE_PLACEHOLDER: Loc.getMessage('KANBAN_COLUMN_TITLE_PLACEHOLDER'),
			},
			ownerId: params.ownerId,
			currentUserId: params.currentUserId,
			groupId: params.groupId,
			isSprintView: 'Y',
		};
	}

	onClickSort(item: HTMLElement, order?: string)
	{
		this.kanbanComponent.onClickSort(item, order);
	}

	onResyncRequest(event: BaseEvent)
	{
		const { grid, promises, allowStaleChild, groupId, onlyAfterCurrent } = event.getData();
		const isCurrentGrid = grid === this.kanban
			|| grid === this.kanbanHeader
			|| this.kanban?.getNeighborGrids().includes(grid)
		;
		const isStaleChildGrid = allowStaleChild === true
			&& Type.isFunction(grid?.isChildScrumGrid)
			&& grid.isChildScrumGrid()
			&& Number(groupId) === this.groupId
		;
		if (!isCurrentGrid && !isStaleChildGrid)
		{
			return Promise.resolve();
		}

		if (onlyAfterCurrent === true && !this.resyncPromise)
		{
			return Promise.resolve(false);
		}

		const resyncPromise = this.requestResync();
		if (Array.isArray(promises))
		{
			promises.push(resyncPromise);
		}

		return resyncPromise;
	}

	requestResync()
	{
		this.boardGeneration += 1;

		if (this.resyncPromise)
		{
			this.resyncRequested = true;
		}
		else
		{
			const runResync = () => {
				this.resyncRequested = false;

				return Promise.resolve(this.onApplyFilter())
					.catch(() => false)
					.then((result) => (this.resyncRequested ? runResync() : result))
				;
			};
			const resyncPromise = runResync().finally(() => {
				if (this.resyncPromise === resyncPromise)
				{
					this.resyncPromise = null;
					this.resyncRequested = false;
				}
			});
			this.resyncPromise = resyncPromise;
		}

		return this.resyncPromise;
	}

	getAppliedPresetId(): ?string
	{
		const filter = BX.Main?.filterManager?.getById(this.filterId);
		const presetId = filter?.getPreset?.()?.getCurrentPresetId();

		return Type.isStringFilled(presetId) ? presetId : null;
	}

	onApplyFilter(filterId, values, filterInstance, promise, params)
	{
		this.boardGeneration += 1;

		const presetId = this.getAppliedPresetId();
		const requestData = (presetId === null ? {} : { presetId });

		return this.kanban.ajax('applyFilter', requestData).then(
			(response) => {
				const data = response.data;
				this.fadeOutKanbans();

				if (this.kanban.differentColumnCount(data))
				{
					this.kanbanHeader.getColumns().forEach((column) => this.kanbanHeader.removeColumn(column));
					this.kanban.getColumns().forEach((column) => this.kanban.removeColumn(column));
					this.refreshKanban(this.kanbanHeader, data);
				}

				this.refreshKanban(this.kanban, data);
				this.cleanNeighborKanbans();
				if (this.existsTasksGroupedBySubTasks(data))
				{
					Object.entries(data.parentTasks)
						.forEach((parentTask) => {
							const [, parentTaskData] = parentTask;
							this.createParentTaskKanban(parentTaskData);
						})
					;
				}
				this.fillNeighborKanbans();
				this.adjustGroupHeadersWidth();
				this.fadeInKanbans();

				return true;
			},
			() => false,
		);
	}

	onChangeSprint(baseEvent: BaseEvent)
	{
		this.boardGeneration += 1;

		const [currentGroup] = baseEvent.getCompatData();

		const gridData = this.kanban.getData();
		gridData.params.SPRINT_ID = currentGroup.sprintId;

		this.kanban.setData(gridData);

		void this.kanban.ajax('changeSprint', {}).then((response) => {
			const data = response.data;
			this.cleanNeighborKanbans();
			this.kanbanHeader.getColumns().forEach((column) => this.kanbanHeader.removeColumn(column));
			this.kanban.getColumns().forEach((column) => this.kanban.removeColumn(column));

			this.refreshKanban(this.kanbanHeader, data);
			this.refreshKanban(this.kanban, data);

			if (this.existsTasksGroupedBySubTasks(data))
			{
				Object.entries(data.parentTasks)
					.forEach((parentTask) => {
						const [, parentTaskData] = parentTask;
						this.createParentTaskKanban(parentTaskData);
					})
				;
			}
			this.fillNeighborKanbans();
			this.adjustGroupHeadersWidth();
		}, (error) => {});
	}

	onItemUpdated(baseEvent: BaseEvent)
	{
		const data: UpdateParams = baseEvent.getData();

		return this.groupId === data.groupId ? this.refreshUpdatedItem(data) : undefined;
	}

	refreshUpdatedItem(data: UpdateParams)
	{
		const taskId = data.sourceId;
		const updates = [];

		if (this.kanbanGroupedByParentTasks.has(Number(taskId)))
		{
			updates.push(this.refreshParentTaskHeader(Number(taskId)));
		}

		if (this.kanban.hasItem(taskId))
		{
			updates.push(this.kanban.refreshTask(taskId).then((response) => {
				if (
					response
					&& Type.isArray(response.data)
					&& response.data.length === 0
					&& response.errors.length === 0
				)
				{
					this.requestResync();
				}
			}));
		}
		else
		{
			this.kanbanGroupedByParentTasks.forEach(
				(parentTaskKanban) => {
					if (parentTaskKanban.hasItem(taskId))
					{
						updates.push(parentTaskKanban.refreshTask(taskId));
					}
				},
			);
		}

		return Promise.allSettled(updates);
	}

	async refreshParentTaskHeader(parentTaskId: number): Promise<boolean>
	{
		const kanban = this.kanban;
		const groupId = this.groupId;
		const sprintId = kanban.getData().params.SPRINT_ID;
		const requestId = (this.parentHeaderRequestIds.get(parentTaskId) ?? 0) + 1;
		this.parentHeaderRequestIds.set(parentTaskId, requestId);

		if (this.resyncPromise)
		{
			try
			{
				await this.resyncPromise;
			}
			catch
			{
				return false;
			}
		}

		if (
			this.groupId !== groupId
			|| this.kanban !== kanban
			|| kanban.getData().params.SPRINT_ID !== sprintId
			|| this.parentHeaderRequestIds.get(parentTaskId) !== requestId
			|| !this.kanbanGroupedByParentTasks.has(parentTaskId)
		)
		{
			return false;
		}

		const parentTaskKanban = this.kanbanGroupedByParentTasks.get(parentTaskId);
		const boardGeneration = this.boardGeneration;

		let response = null;
		try
		{
			response = await kanban.ajax('parentTaskHeader', { taskId: parentTaskId });
		}
		catch
		{
			return false;
		}

		if (
			this.boardGeneration !== boardGeneration
			|| this.groupId !== groupId
			|| this.kanban !== kanban
			|| this.kanbanGroupedByParentTasks.get(parentTaskId) !== parentTaskKanban
			|| kanban.getData().params.SPRINT_ID !== sprintId
			|| this.parentHeaderRequestIds.get(parentTaskId) !== requestId
			|| this.resyncPromise
			|| response?.errors?.length > 0
		)
		{
			return false;
		}

		const parentTask = response?.data;
		const cachedParentTask = this.parentTasks[parentTaskId];
		const container = parentTaskKanban.getInnerContainer()?.closest('.tasks-scrum-parent-task-kanban');
		const nameNode = container?.querySelector('.tasks-scrum-kanban-group-header-name a');
		const storyPointsNode = container?.querySelector('.tasks-scrum-kanban-group-header-story-points');

		if (
			Array.isArray(parentTask)
			|| Number(parentTask?.id) !== parentTaskId
			|| parentTask?.isVisibilitySubtasks !== 'Y'
			|| !Type.isString(parentTask?.name)
			|| !Object.hasOwn(parentTask, 'storyPoints')
			|| !Object.hasOwn(parentTask, 'completed')
			|| !cachedParentTask
			|| !nameNode
			|| !storyPointsNode
		)
		{
			return this.requestResync();
		}

		const completed = parentTask.completed === true || parentTask.completed === 'Y';
		const storyPoints = parentTask.storyPoints ?? '';
		nameNode.textContent = parentTask.name;
		Dom.attr(
			container.querySelector('.tasks-scrum-kanban-group-header-tick .ui-btn'),
			'aria-label',
			Loc.getMessage('KANBAN_GROUP_SUBTASKS_TOGGLE_ARIA', {
				'#NAME#': parentTask.name,
				'#ID#': parentTaskId,
			}),
		);
		storyPointsNode.textContent = storyPoints;
		if (completed)
		{
			this.setTextDecorationToParentTaskName(container);
		}
		else
		{
			this.unsetTextDecorationToParentTaskName(container);
		}

		cachedParentTask.name = parentTask.name;
		cachedParentTask.storyPoints = storyPoints;
		cachedParentTask.completed = completed ? 'Y' : 'N';
		parentTaskKanban.parentTaskName = parentTask.name;
		parentTaskKanban.parentTaskCompleted = completed;

		return true;
	}

	refreshKanban(kanban, data)
	{
		kanban.resetPaginationPage();
		kanban.removeItems();
		kanban.loadData(data);
	}

	refreshParentTasksKanbans(data: Response)
	{
		const parentTasksToRefresh = [];
		const parentTasksToCreate = [];

		Object.entries(data.parentTasks).forEach((parentTask) => {
			const [parentTaskId, parentTaskData] = parentTask;
			if (this.kanbanGroupedByParentTasks.has(parseInt(parentTaskId, 10)))
			{
				parentTasksToRefresh.push(parentTaskData);
			}
			else
			{
				parentTasksToCreate.push(parentTaskData);
			}
		});

		this.kanbanGroupedByParentTasks.forEach((parentTaskKanban, parentTaskId) => {
			if (!data.parentTasks[parentTaskId])
			{
				this.hideParentTaskKanban(parentTaskKanban);
			}
		});

		parentTasksToRefresh.forEach((parentTaskData: ParentTask) => {
			const parentTaskKanban = this.kanbanGroupedByParentTasks.get(parseInt(parentTaskData.id, 10));
			this.refreshParentTaskKanban(parentTaskKanban, parentTaskData);
		});

		parentTasksToCreate.forEach((parentTaskData: ParentTask) => {
			this.createParentTaskKanban(parentTaskData);
		});
	}

	refreshParentTaskKanban(kanban, data: ParentTask)
	{
		kanban.resetPaginationPage();
		kanban.removeItems();

		const container = kanban.getInnerContainer().closest('.tasks-scrum-parent-task-kanban');
		this.showElement(container);
		this.upGroupingVisibility(container);

		kanban.loadData(data);

		if (data.completed === 'Y')
		{
			this.downGroupingVisibility(container);
		}
	}

	createParentTaskKanban(parentTaskData: ParentTask)
	{
		if (parentTaskData.isVisibilitySubtasks === 'N')
		{
			if (!this.kanban.getItem(parentTaskData.id))
			{
				this.kanban.refreshTask(parentTaskData.id);
			}

			return;
		}

		this.parentTasks[parentTaskData.id] = parentTaskData;

		const kanbanNode = this.createParentTaskKanbanNode(parentTaskData);
		const parentTaskCompleted = (parentTaskData.completed === 'Y');
		if (parentTaskCompleted)
		{
			this.setTextDecorationToParentTaskName(kanbanNode);
		}
		Dom.append(kanbanNode, this.inputRenderTo);

		const tickButtonNode = kanbanNode.querySelector('.tasks-scrum-kanban-group-header-tick');
		Event.bind(tickButtonNode, 'click', () => {
			this.toggleGroupingVisibility(kanbanNode);
		});

		const container = kanbanNode.querySelector('.tasks-scrum-kanban-container');
		this.drawKanbanGroupedByParentTasks(parentTaskData, container, this.inputKanbanParams);
	}

	hideParentTaskKanban(kanban)
	{
		kanban.removeItems();

		const container = kanban.getInnerContainer().closest('.tasks-scrum-parent-task-kanban');

		this.hideElement(container);
	}

	removeParentTaskKanban(kanban)
	{
		const container = kanban.getInnerContainer().closest('.tasks-scrum-parent-task-kanban');

		kanban.destroy();
		Dom.remove(container);
	}

	fadeOutKanbans()
	{
		this.kanban.fadeOut();

		this.kanbanGroupedByParentTasks.forEach((parentTaskKanban) => {
			parentTaskKanban.fadeOut();
		});
	}

	fadeInKanbans()
	{
		this.kanban.fadeIn();

		this.kanbanGroupedByParentTasks.forEach((parentTaskKanban) => {
			parentTaskKanban.fadeIn();
		});
	}

	showNotSprintMessage(renderTo: HTMLElement)
	{
		const message = this.isActiveSprint
			? Loc.getMessage('KANBAN_NO_ACTIVE_SPRINT')
			: Loc.getMessage('KANBAN_NO_COMPLETED_SPRINT')
		;

		Dom.append(Tag.render`
			<div class="tasks-kanban__start">
					${message}
			</div>
		`, renderTo);
	}

	isParentTaskGrouping(): boolean
	{
		return (!Type.isArray(this.parentTasks));
	}

	existsTasksGroupedBySubTasks(response: Response): boolean
	{
		return (!Type.isArray(response.parentTasks));
	}

	showElement(element: HTMLElement)
	{
		Dom.style(element, 'display', 'block');
	}

	hideElement(element: HTMLElement)
	{
		Dom.style(element, 'display', 'none');
	}

	createParentTaskKanbanNode(parentTaskData: ParentTask): HTMLElement
	{
		const containerId = `tasks-scrum-kanban-group-${Text.getRandom()}`;
		const node = Tag.render`
			<div class="tasks-scrum-parent-task-kanban">
				<div class="tasks-scrum-kanban-group-header" style="background-color: #eaeaea;">
					<div class="tasks-scrum-kanban-group-header-tick">
						<button type="button" class="ui-btn ui-btn-sm ui-btn-light ui-btn-icon-angle-up"
							aria-controls="${containerId}" aria-expanded="true"></button>
					</div>
					<div class="tasks-scrum-kanban-group-header-name">
						<a href="${this.getTaskUrl(parentTaskData.id)}">${Text.encode(parentTaskData.name)}</a>
					</div>
					<div class="tasks-scrum-kanban-group-header-story-points" title="Story Points">
						${Text.encode(parentTaskData.storyPoints)}
					</div>
				</div>
				<div id="${containerId}" class="tasks-scrum-kanban-container"></div>
			</div>
		`;
		Dom.attr(
			node.querySelector('.tasks-scrum-kanban-group-header-tick .ui-btn'),
			'aria-label',
			Loc.getMessage('KANBAN_GROUP_SUBTASKS_TOGGLE_ARIA', {
				'#NAME#': parentTaskData.name,
				'#ID#': parentTaskData.id,
			}),
		);

		return node;
	}

	adjustGroupHeadersWidth()
	{
		const groupHeaders = this.inputRenderTo.querySelectorAll('.tasks-scrum-kanban-group-header');
		groupHeaders.forEach((groupHeader) => {
			Dom.style(groupHeader, 'width', this.kanbanHeader.getColumnsWidth());
		});
	}

	upGroupingVisibility(baseContainer: HTMLElement)
	{
		const tickButtonNode = baseContainer.querySelector('.tasks-scrum-kanban-group-header-tick');
		const container = baseContainer.querySelector('.tasks-scrum-kanban-container');

		Dom.removeClass(tickButtonNode.firstElementChild, 'ui-btn-icon-angle-down');
		Dom.addClass(tickButtonNode.firstElementChild, 'ui-btn-icon-angle-up');
		Dom.attr(tickButtonNode.firstElementChild, 'aria-expanded', 'true');

		this.showElement(container);
	}

	downGroupingVisibility(baseContainer: HTMLElement)
	{
		const tickButtonNode = baseContainer.querySelector('.tasks-scrum-kanban-group-header-tick');
		const container = baseContainer.querySelector('.tasks-scrum-kanban-container');

		Dom.removeClass(tickButtonNode.firstElementChild, 'ui-btn-icon-angle-up');
		Dom.addClass(tickButtonNode.firstElementChild, 'ui-btn-icon-angle-down');
		Dom.attr(tickButtonNode.firstElementChild, 'aria-expanded', 'false');

		this.hideElement(container);
	}

	toggleGroupingVisibility(baseContainer: HTMLElement)
	{
		const tickButtonNode = baseContainer.querySelector('.tasks-scrum-kanban-group-header-tick');
		const container = baseContainer.querySelector('.tasks-scrum-kanban-container');

		Dom.toggleClass(tickButtonNode.firstElementChild, 'ui-btn-icon-angle-up');
		Dom.toggleClass(tickButtonNode.firstElementChild, 'ui-btn-icon-angle-down');

		if (Dom.style(container, 'display') === 'none')
		{
			this.showElement(container);
			Dom.attr(tickButtonNode.firstElementChild, 'aria-expanded', 'true');
		}
		else
		{
			this.hideElement(container);
			Dom.attr(tickButtonNode.firstElementChild, 'aria-expanded', 'false');
		}

		const gridContainer = baseContainer.querySelector('.main-kanban-grid');
		gridContainer.scrollLeft = this.kanban.getGridContainer().scrollLeft;
	}

	onCompleteParentTask(kanban)
	{
		const container = kanban.getRenderToContainer().closest('.tasks-scrum-parent-task-kanban');

		this.setTextDecorationToParentTaskName(container);
	}

	onRenewParentTask(kanban)
	{
		const container = kanban.getRenderToContainer().closest('.tasks-scrum-parent-task-kanban');

		this.unsetTextDecorationToParentTaskName(container);
	}

	onProceedParentTask(kanban)
	{
		if (this.kanbanGroupedByParentTasks.has(kanban.getParentTaskId()))
		{
			this.removeParentTaskKanban(kanban);

			this.kanbanGroupedByParentTasks.delete(kanban.getParentTaskId());
		}
	}

	setTextDecorationToParentTaskName(kanbanNode: HTMLElement)
	{
		const parentTaskNameNode = kanbanNode.querySelector('.tasks-scrum-kanban-group-header-name');
		Dom.style(parentTaskNameNode, 'text-decoration', 'line-through');
	}

	unsetTextDecorationToParentTaskName(kanbanNode: HTMLElement)
	{
		const parentTaskNameNode = kanbanNode.querySelector('.tasks-scrum-kanban-group-header-name');
		Dom.style(parentTaskNameNode, 'text-decoration', null);
	}

	getTaskUrl(taskId: number): string
	{
		return this.inputKanbanParams.pathToTask.replace('#task_id#', taskId);
	}
}
