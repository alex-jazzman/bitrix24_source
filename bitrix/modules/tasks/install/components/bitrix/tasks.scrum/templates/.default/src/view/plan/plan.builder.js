import {Dom, Event, Loc, Tag, Text, Type} from 'main.core';
import {BaseEvent, EventEmitter} from 'main.core.events';

import {EntityStorage} from '../../entity/entity.storage';
import {Entity} from '../../entity/entity';
import {Sprint, SprintParams} from '../../entity/sprint/sprint';
import {Item, ItemParams} from '../../item/item';

import {RequestSender} from '../../utility/request.sender';
import {Scroller} from '../../utility/scroller';

import {CompletedSprints} from './completed.sprints';
import {
	PlannedSprintPaginationState,
	type RefreshCommit,
} from './planned.sprint.pagination.state';

const LOAD_ITEMS_REPEAT_LIMIT = 2;

type Params = {
	requestSender: RequestSender,
	entityStorage: EntityStorage,
	defaultSprintDuration: number,
	pageNumberToCompletedSprints: number,
	displayPriority: string,
	isShortView: 'Y' | 'N',
	mandatoryExists: 'Y' | 'N',
	isExactSearchApplied: 'Y' | 'N',
	pageSize: number
}

export class PlanBuilder extends EventEmitter
{
	constructor(params: Params)
	{
		super(params);

		this.setEventNamespace('BX.Tasks.Scrum.DomBuilder');

		this.requestSender = params.requestSender;
		this.entityStorage = params.entityStorage;
		this.defaultSprintDuration = params.defaultSprintDuration;
		this.pageNumberToCompletedSprints = params.pageNumberToCompletedSprints;
		this.displayPriority = params.displayPriority;
		this.isShortView = params.isShortView;
		this.mandatoryExists = params.mandatoryExists;
		this.isExactSearchApplied = params.isExactSearchApplied === 'Y';
		this.pageSize = parseInt(params.pageSize, 10);

		this.scroller = new Scroller({
			planBuilder: this,
			entityStorage: this.entityStorage
		});

		this.loadItemsRepeatCounter = new Map();
		this.allItemsLoadedEntityIds = new Set();
		this.loadAllItemsRequests = new Map();
		this.loadItemsGenerations = new Map();
		this.entityLoadGenerations = new Map();
		this.plannedSprintPagination = new Map();
	}

	getPlannedSprintPagination(sprint: Sprint): PlannedSprintPaginationState
	{
		if (!sprint.isPlanned())
		{
			throw new Error('Pagination state is available only for planned sprints');
		}

		if (!this.plannedSprintPagination.has(sprint.getId()))
		{
			this.plannedSprintPagination.set(sprint.getId(), new PlannedSprintPaginationState({
				pageSize: this.pageSize,
				currentPage: sprint.getPageNumberItems(),
			}));
		}

		return this.plannedSprintPagination.get(sprint.getId());
	}

	renderTo(container: HTMLElement)
	{
		this.scrumContainer = container;

		this.setWidthPriority(this.displayPriority);

		Dom.append(this.entityStorage.getBacklog().render(), this.scrumContainer);
		this.entityStorage.getBacklog().onAfterAppend();

		Dom.append(this.renderSprintsContainer(), this.scrumContainer);
		this.entityStorage.getSprints().forEach((sprint: Sprint) => {
			if (!sprint.isCompleted())
			{
				sprint.onAfterAppend();
			}
		});

		this.emit('setDraggable');

		this.adjustSprintListWidth();
	}

	renderSprintsContainer(): HTMLElement
	{
		this.completedSprints = new CompletedSprints({
			requestSender: this.requestSender,
			entityStorage: this.entityStorage,
			pageNumber: this.pageNumberToCompletedSprints,
			isShortView: this.isShortView
		});
		this.completedSprints.subscribe('createSprint', (baseEvent: BaseEvent) => {
			this.emit('createSprint', baseEvent.getData());
		});
		this.completedSprints.subscribe('adjustWidth', () => this.adjustSprintListWidth());

		const activeSprint = this.entityStorage.getActiveSprint();
		const plannedSprints = this.entityStorage.getPlannedSprints();

		this.sprintsNode = Tag.render`
			<div
				class="tasks-scrum__sprints --scrollbar"
				role="region"
				aria-label="${Text.encode(Loc.getMessage('TASKS_SCRUM_A11Y_SPRINTS_ZONE_LABEL'))}"
			>
				<div class="tasks-scrum__visually-hidden" role="heading" aria-level="2">
					${Loc.getMessage('TASKS_SCRUM_A11Y_SPRINTS_ZONE_LABEL')}
				</div>
				<div
					class="tasks-scrum__sprints--active"
					role="group"
					aria-label="${Text.encode(Loc.getMessage('TASKS_SCRUM_A11Y_ACTIVE_SPRINT_GROUP_LABEL'))}"
				>
					${activeSprint ? activeSprint.render() : ''}
				</div>
				<div
					class="tasks-scrum__sprints--planned"
					role="group"
					aria-label="${Text.encode(Loc.getMessage('TASKS_SCRUM_A11Y_PLANNED_SPRINTS_GROUP_LABEL'))}"
				>
					${[...plannedSprints.values()].map((sprint) => sprint.render())}
				</div>
				${this.renderSprintDropzone()}
				${this.entityStorage.existCompletedSprint() ? this.completedSprints.render() : ''}
			</div>
		`;

		this.#updateSprintGroupEmptiness(
			this.sprintsNode.querySelector('.tasks-scrum__sprints--active'),
			!activeSprint,
			'TASKS_SCRUM_A11Y_ACTIVE_SPRINT_GROUP_EMPTY'
		);
		this.#updateSprintGroupEmptiness(
			this.sprintsNode.querySelector('.tasks-scrum__sprints--planned'),
			plannedSprints.size === 0,
			'TASKS_SCRUM_A11Y_PLANNED_SPRINTS_GROUP_EMPTY'
		);

		this.updatePlannedSprints(plannedSprints, !Type.isUndefined(activeSprint));

		if (this.isExactSearchApplied)
		{
			const filteredCompletedSprints = this.entityStorage.getFilteredCompletedSprints();
			if (filteredCompletedSprints.size)
			{
				this.showFilteredCompletedSprints(filteredCompletedSprints);
			}
			else
			{
				this.showEmptySearchStub();
			}
		}

		Event.bind(this.sprintsNode, 'scroll', this.onSprintsScroll.bind(this));

		return this.sprintsNode;
	}

	renderSprintDropzone(): HTMLElement
	{
		this.sprintDropzone = Tag.render`
			<div class="tasks-scrum__content">
				<button type="button" class="tasks-scrum__sprints--new-sprint" data-testid="tasks-scrum-new-sprint-btn">
					${Loc.getMessage('TASKS_SCRUM_PLAN_SPRINT_DROPZONE')}
				</button>
			</div>
		`;

		Event.bind(this.sprintDropzone, 'click', () => {
			this.createSprint().catch(() => {});
		});

		return this.sprintDropzone;
	}

	setWidthPriority(value: string)
	{
		if (value === 'backlog')
		{
			Dom.addClass(this.scrumContainer, '--width-priority-backlog');
		}
		else
		{
			Dom.removeClass(this.scrumContainer, '--width-priority-backlog');
		}
	}

	setShortView(value: 'Y' | 'N')
	{
		this.isShortView = value;
	}

	getSprintsContainer(): HTMLElement
	{
		return this.sprintsNode;
	}

	getSprintDropzone(): HTMLElement
	{
		return this.sprintDropzone;
	}

	isSprintDropzone(container: HTMLElement): boolean
	{
		if (container.firstElementChild)
		{
			return Dom.hasClass(container.firstElementChild, 'tasks-scrum__sprints--new-sprint');
		}
		else
		{
			return false;
		}
	}

	createSprint(): Promise
	{
		const dateStart = Math.floor(Date.now() / 1000);
		const dateEnd = (Math.floor(Date.now() / 1000) + parseInt(this.defaultSprintDuration, 10));
		const sort = this.entityStorage.getPlannedSprints().size + 1;

		const requestData = {
			tmpId: Text.getRandom(),
			sort: sort + 1,
			dateStart: dateStart,
			dateEnd: dateEnd
		};

		this.emit('beforeCreateSprint', requestData);

		return this.requestSender.createSprint(requestData)
			.then((response) => {
				const sprintParams: SprintParams = response.data;
				sprintParams.isShortView = this.isShortView;
				sprintParams.mandatoryExists = this.mandatoryExists;
				sprintParams.isExactSearchApplied = this.isExactSearchApplied ? 'Y' : 'N';

				const sprint = Sprint.buildSprint(sprintParams);

				this.entityStorage.addSprint(sprint);

				this.appendToPlannedContainer(sprint);

				this.updateVisibilitySprints(sprint).then(() => {
					this.scroller.scrollToSprint(sprint);

					this.emit('createSprint', sprint);
				});

				return sprint;
			})
			.catch((response) => {
				this.requestSender.showErrorAlert(response);

				throw response;
			})
		;
	}

	createSprintNode(sprint: Sprint)
	{
		sprint.setShortView(this.isShortView);
		sprint.setMandatory(this.mandatoryExists);

		this.entityStorage.addSprint(sprint);

		this.appendToPlannedContainer(sprint);

		this.emit('createSprintNode', sprint);
	}

	appendToPlannedContainer(sprint: Sprint)
	{
		const container = this.getSprintsContainer().querySelector('.tasks-scrum__sprints--planned');

		Dom.append(sprint.render(), container);

		this.#updateSprintGroupEmptiness(container, false, 'TASKS_SCRUM_A11Y_PLANNED_SPRINTS_GROUP_EMPTY');

		sprint.onAfterAppend();

		this.adjustSprintListWidth();

		this.updatePlannedSprints(
			this.entityStorage.getPlannedSprints(),
			!Type.isUndefined(this.entityStorage.getActiveSprint())
		);
	}

	moveSprintToActiveListNode(sprint: Sprint)
	{
		const container = this.getSprintsContainer().querySelector('.tasks-scrum__sprints--active');

		Dom.append(sprint.getNode(), container);

		this.#updateSprintGroupEmptiness(container, false, 'TASKS_SCRUM_A11Y_ACTIVE_SPRINT_GROUP_EMPTY');
	}

	moveSprintToCompletedListNode(sprint: Sprint)
	{
		sprint.removeNode();

		this.entityStorage.removeSprint(sprint.getId());

		if (this.completedSprints.isSprintsUploaded())
		{
			this.completedSprints.addSprint(sprint);
		}

		this.adjustSprintListWidth();
	}

	appendItemAfterItem(newItemNode: HTMLElement, bindItemNode: HTMLElement)
	{
		if (bindItemNode.nextElementSibling)
		{
			Dom.insertBefore(newItemNode, bindItemNode.nextElementSibling);
		}
		else
		{
			Dom.append(newItemNode, bindItemNode.parentElement);
		}
	}

	onSprintsScroll()
	{
		this.emit('sprintsScroll');
	}

	adjustSprintListWidth()
	{
		this.updateSprintContainers();

		const hasScroll = this.getSprintsContainer().scrollHeight > this.getSprintsContainer().clientHeight;

		if (hasScroll)
		{
			Dom.addClass(this.getSprintsContainer(), '--scrollbar');
		}
		else
		{
			Dom.removeClass(this.getSprintsContainer(), '--scrollbar');
		}
	}

	updateSprintContainers()
	{
		const activeSprint = this.entityStorage.getActiveSprint();
		const activeContainer = this.getSprintsContainer().querySelector('.tasks-scrum__sprints--active');
		this.#updateSprintGroupEmptiness(
			activeContainer,
			!activeSprint,
			'TASKS_SCRUM_A11Y_ACTIVE_SPRINT_GROUP_EMPTY'
		);

		const plannedSprints = this.entityStorage.getPlannedSprints();
		const plannedContainer = this.getSprintsContainer().querySelector('.tasks-scrum__sprints--planned');
		this.#updateSprintGroupEmptiness(
			plannedContainer,
			plannedSprints.size === 0,
			'TASKS_SCRUM_A11Y_PLANNED_SPRINTS_GROUP_EMPTY'
		);
	}

	#updateSprintGroupEmptiness(container: HTMLElement, isEmpty: boolean, emptyMessageId: string)
	{
		Dom.toggleClass(container, '--empty', isEmpty);

		const emptyTextNode = container.querySelector(':scope > .tasks-scrum__sprints--empty-text');

		if (isEmpty && !emptyTextNode)
		{
			Dom.prepend(
				Tag.render`
					<div class="tasks-scrum__sprints--empty-text tasks-scrum__visually-hidden">
						${Loc.getMessage(emptyMessageId)}
					</div>
				`,
				container
			);
		}
		else if (!isEmpty && emptyTextNode)
		{
			Dom.remove(emptyTextNode);
		}
	}

	#announceLoadedItems(entity: Entity, count: number)
	{
		if (count <= 0)
		{
			return;
		}

		entity.emit('a11yAnnounce', {
			message: Loc.getMessagePlural('TASKS_SCRUM_A11Y_ITEMS_LOADED', count, {
				'#count#': count,
			}),
			politeness: 'polite',
		});
	}

	updatePlannedSprints(plannedSprints: Set<Sprint>, existActiveSprint: boolean)
	{
		if (existActiveSprint)
		{
			plannedSprints.forEach((plannedSprint: Sprint) => {
				plannedSprint.disableHeaderButton();
			});
		}
		else
		{
			plannedSprints.forEach((plannedSprint: Sprint) => {
				plannedSprint.unDisableHeaderButton();
			});
		}
	}

	getScrumContainer(): HTMLElement
	{
		return this.scrumContainer;
	}

	blockScrumContainerSelect()
	{
		Dom.addClass(this.scrumContainer, '--select-none');
	}

	unblockScrumContainerSelect()
	{
		setTimeout(() => {
			Dom.removeClass(this.scrumContainer, '--select-none');
		}, 500);
	}

	showEmptySearchStub()
	{
		if (this.entityStorage.existCompletedSprint())
		{
			this.completedSprints.showEmptySearchStub();
		}
	}

	hideEmptySearchStub()
	{
		if (this.entityStorage.existCompletedSprint())
		{
			this.completedSprints.hideEmptySearchStub();
		}
	}

	showFilteredCompletedSprints(completedSprints: Map<Sprint>)
	{
		if (this.entityStorage.existCompletedSprint())
		{
			this.completedSprints.showFilteredSprints(completedSprints);
		}
	}

	hideFilteredCompletedSprints()
	{
		if (this.entityStorage.existCompletedSprint())
		{
			this.completedSprints.hideFilteredSprints();
		}
	}

	loadItems(entity: Entity, rejectOnError: boolean = false): Promise
	{
		if (entity instanceof Sprint && entity.isPlanned())
		{
			return this.#loadPlannedSprintNextPage(entity, rejectOnError);
		}

		if (this.isAllItemsLoaded(entity))
		{
			entity.unbindItemsLoader();

			return Promise.resolve(true);
		}

		if (!this.loadItemsRepeatCounter.has(entity.getId()))
		{
			this.loadItemsRepeatCounter.set(entity.getId(), 0);
		}

		if (this.isLoadItemsRepeatLimitReached(entity))
		{
			entity.unbindItemsLoader();

			return;
		}

		entity.setActiveLoadItems(true);
		const loadGeneration = this.getEntityLoadGeneration(entity);

		if (entity.getNumberRootItems() >= this.pageSize)
		{
			entity.getListItems().addScrollbar();
		}

		const requestData = {
			entityId: entity.getId(),
			pageNumber: entity.getPageNumberItems() + 1,
			pageSize: this.pageSize
		};

		const loadingToken = entity.beginItemsLoading();
		let request = null;
		try
		{
			request = this.requestSender.getItems(requestData);
		}
		catch (error)
		{
			entity.finishItemsLoading(loadingToken);

			throw error;
		}

		return request
			.then((response) => {
				entity.finishItemsLoading(loadingToken);

				const items = response.data;

				if (this.getEntityLoadGeneration(entity) !== loadGeneration)
				{
					return;
				}

				entity.setActiveLoadItems(false);

				if (entity.isHideContent())
				{
					return;
				}

				if (Type.isArray(items) && items.length)
				{
					entity.incrementPageNumberItems();

					const numberItemsBefore = entity.getNumberItems();

					this.createItemsInEntity(entity, items);

					this.#announceLoadedItems(entity, entity.getNumberItems() - numberItemsBefore);

					if (entity.isGroupMode())
					{
						entity.activateGroupMode();
					}

					if (this.canLoadMoreItems(entity, loadGeneration))
					{
						entity.bindItemsLoader();
					}
					else
					{
						entity.setInsertLoadedItemsBySort(false);
						entity.unbindItemsLoader();
					}
				}
				else
				{
					if (this.canLoadMoreItems(entity, loadGeneration))
					{
						this.loadItemsRepeatCounter.set(
							entity.getId(),
							this.loadItemsRepeatCounter.get(entity.getId()) + 1
						);

						entity.decrementPageNumberItems();

						return this.loadItems(entity, rejectOnError);
					}
					else
					{
						this.allItemsLoadedEntityIds.add(entity.getId());
						entity.setInsertLoadedItemsBySort(false);
						entity.unbindItemsLoader();
					}
				}

				return true;
			})
			.catch((response) => {
				entity.finishItemsLoading(loadingToken);

				if (this.getEntityLoadGeneration(entity) !== loadGeneration)
				{
					return;
				}

				entity.setActiveLoadItems(false);
				this.requestSender.showErrorAlert(response);
				if (rejectOnError)
				{
					throw response;
				}
			})
		;
	}

	#loadPlannedSprintNextPage(sprint: Sprint, rejectOnError: boolean): Promise
	{
		const pagination = this.getPlannedSprintPagination(sprint);
		const pageToken = pagination.beginNextPage();
		if (!pageToken)
		{
			sprint.unbindItemsLoader();

			return Promise.resolve(true);
		}

		sprint.setActiveLoadItems(true);
		const loadingToken = sprint.beginItemsLoading();
		let request = null;
		try
		{
			request = this.requestSender.getItems({
				entityId: sprint.getId(),
				pageNumber: pageToken.pageNumber,
				pageSize: this.pageSize,
			});
		}
		catch (error)
		{
			sprint.finishItemsLoading(loadingToken);
			pagination.failNextPage(pageToken);
			throw error;
		}

		return request
			.then((response) => {
				sprint.finishItemsLoading(loadingToken);
				const items = Type.isArray(response.data) ? response.data : [];
				if (!pagination.completeNextPage(pageToken, {
					pageNumber: pageToken.pageNumber,
					rawItemCount: items.length,
				}))
				{
					return false;
				}

				sprint.setActiveLoadItems(false);
				sprint.setPageNumberItems(pagination.currentPage);
				this.createItemsInEntity(sprint, items);
				if (pagination.hasMore)
				{
					sprint.bindItemsLoader();
				}
				else
				{
					sprint.unbindItemsLoader();
				}

				return true;
			})
			.catch((error) => {
				sprint.finishItemsLoading(loadingToken);
				if (!pagination.failNextPage(pageToken))
				{
					return;
				}

				sprint.setActiveLoadItems(false);
				this.requestSender.showErrorAlert(error);
				if (rejectOnError)
				{
					throw error;
				}
			})
		;
	}

	isLoadItemsRepeatLimitReached(entity: Entity): boolean
	{
		return (this.loadItemsRepeatCounter.get(entity.getId()) ?? 0) >= LOAD_ITEMS_REPEAT_LIMIT;
	}

	isAllItemsLoaded(entity: Entity): boolean
	{
		return this.allItemsLoadedEntityIds.has(entity.getId());
	}

	clearLoadItemsRepeatCounter(): void
	{
		this.entityStorage.getAllEntities().forEach((entity: Entity) => entity.resetItemsLoading());
		this.plannedSprintPagination.forEach((pagination) => pagination.invalidate());

		this.loadItemsRepeatCounter.clear();
		this.allItemsLoadedEntityIds.clear();
		this.invalidateAllItemsLoadRequests();
	}

	invalidateItemsLoadRequests(entity: Entity): void
	{
		if (entity instanceof Sprint && entity.isPlanned())
		{
			const pagination = this.getPlannedSprintPagination(entity);
			if (pagination.isRefreshing())
			{
				pagination.markMutation();
			}
			else
			{
				pagination.invalidate();
			}

			return;
		}

		this.invalidateItemsLoadRequestsByEntityId(entity.getId());
	}

	invalidateAllItemsLoadRequests(): void
	{
		this.plannedSprintPagination.forEach((pagination: PlannedSprintPaginationState) => {
			if (pagination.isRefreshing())
			{
				pagination.markMutation();
			}
			else
			{
				pagination.invalidate();
			}
		});

		const entityIds = new Set([...this.loadAllItemsRequests.keys(), ...this.loadItemsGenerations.keys()]);

		entityIds.forEach((entityId: number) => this.invalidateItemsLoadRequestsByEntityId(entityId));
	}

	invalidateItemsLoadRequestsByEntityId(entityId: number): void
	{
		this.loadAllItemsRequests.delete(entityId);
		this.loadItemsGenerations.set(entityId, this.getItemsLoadGeneration(entityId) + 1);
	}

	getItemsLoadGeneration(entityId: number): number
	{
		return this.loadItemsGenerations.get(entityId) ?? 0;
	}

	getEntityLoadGeneration(entity: Entity): number
	{
		return this.entityLoadGenerations.get(entity.getId()) || 0;
	}

	canLoadMoreItems(entity: Entity, loadGeneration: number): boolean
	{
		return (
			this.getEntityLoadGeneration(entity) === loadGeneration
			&& entity.getNumberRootItems() < entity.getNumberTasks()
		);
	}

	markAllItemsLoaded(entity: Entity): void
	{
		entity.resetItemsLoading();

		this.entityLoadGenerations.set(entity.getId(), this.getEntityLoadGeneration(entity) + 1);

		entity.setInsertLoadedItemsBySort(false);
		entity.unbindItemsLoader();
	}

	rewindItemsAfterSort(entity: Entity, movedItemsCount: number): void
	{
		if (!entity.isWaitingLoadItems())
		{
			return;
		}

		entity.resetItemsLoading();

		this.entityLoadGenerations.set(entity.getId(), this.getEntityLoadGeneration(entity) + 1);
		this.loadItemsRepeatCounter.set(entity.getId(), 0);

		const pagesToReload = Math.ceil(movedItemsCount / entity.getPageSize());
		entity.rewindPageNumberItems(pagesToReload);
		entity.setInsertLoadedItemsBySort(true);
		entity.setActiveLoadItems(false);
		entity.unbindItemsLoader();
		entity.bindItemsLoader();
	}

	loadAllItems(entity: Entity): Promise
	{
		if (entity instanceof Sprint && entity.isPlanned())
		{
			return this.#loadAllPlannedSprintItems(entity);
		}

		const entityId = entity.getId();
		const generation = this.getItemsLoadGeneration(entityId);

		const isFullyLoaded = (
			this.isAllItemsLoaded(entity)
			|| (!entity.isWaitingLoadItems() && !this.isLoadItemsRepeatLimitReached(entity))
		);

		if (isFullyLoaded)
		{
			return Promise.resolve(true);
		}

		if (this.loadAllItemsRequests.has(entityId))
		{
			return this.loadAllItemsRequests.get(entityId);
		}

		const requestData = {
			entityId,
			withoutNav: 'Y'
		};

		const request = this.requestSender.getItems(requestData)
			.then(
				(response) => {
					if (generation !== this.getItemsLoadGeneration(entityId))
					{
						return this.loadAllItems(entity);
					}

					const items = response.data;

					if (Type.isArray(items) && items.length)
					{
						this.createItemsInEntity(entity, items);
					}

					this.allItemsLoadedEntityIds.add(entityId);
					this.markAllItemsLoaded(entity);

					return true;
				},
				(response) => {
					if (generation !== this.getItemsLoadGeneration(entityId))
					{
						return this.loadAllItems(entity);
					}

					entity.setActiveLoadItems(false);
					this.requestSender.showErrorAlert(response);

					throw response;
				},
			)
		;

		const clearRequest = () => {
			if (this.loadAllItemsRequests.get(entityId) === request)
			{
				this.loadAllItemsRequests.delete(entityId);
			}
		};

		this.loadAllItemsRequests.set(entityId, request);
		request.then(clearRequest, clearRequest);

		return request;
	}

	#loadAllPlannedSprintItems(sprint: Sprint): Promise
	{
		const pagination = this.getPlannedSprintPagination(sprint);
		if (pagination.allItemsLoaded)
		{
			return Promise.resolve(true);
		}
		if (pagination.loadAllRequest)
		{
			return pagination.loadAllRequest;
		}

		const request = this.requestSender.getItems({ entityId: sprint.getId(), withoutNav: 'Y' });
		const token = pagination.beginLoadAll(request);
		const handledRequest = request.then(
			(response) => {
				if (!pagination.completeLoadAll(token))
				{
					return false;
				}

				const items = Type.isArray(response.data) ? response.data : [];
				this.createItemsInEntity(sprint, items);
				sprint.setActiveLoadItems(false);
				sprint.unbindItemsLoader();

				return true;
			},
			(error) => {
				if (pagination.completeLoadAll(token))
				{
					pagination.allItemsLoaded = false;
					pagination.hasMore = true;
					this.requestSender.showErrorAlert(error);
					throw error;
				}
			},
		);
		pagination.loadAllRequest = handledRequest;

		return handledRequest;
	}

	async refreshPlannedSprintWindow(sprint: Sprint, operationId: number): Promise<RefreshCommit>
	{
		const pagination = this.getPlannedSprintPagination(sprint);
		const token = pagination.beginRefresh(operationId);
		sprint.resetItemsLoading();
		sprint.setActiveLoadItems(true);
		sprint.unbindItemsLoader();

		try
		{
			for (let pageNumber = 1; pageNumber <= pagination.desiredWindowDepth; pageNumber++)
			{
				// eslint-disable-next-line no-await-in-loop
				const response = await this.requestSender.getItems({
					entityId: sprint.getId(),
					pageNumber,
					pageSize: this.pageSize,
				});
				const items = Type.isArray(response.data) ? response.data : [];
				pagination.acceptPage(token, { pageNumber, rawItemCount: items.length, items });
				if (items.length < this.pageSize)
				{
					break;
				}
			}

			const commit = pagination.completeRefresh(token);
			if (!commit)
			{
				return null;
			}

			if (commit.retry)
			{
				return this.refreshPlannedSprintWindow(sprint, operationId);
			}

			if (commit.error)
			{
				throw new Error('Planned sprint changed during refresh');
			}

			return commit;
		}
		catch (error)
		{
			pagination.failRefresh(token);
			sprint.setActiveLoadItems(false);
			sprint.unbindItemsLoader();
			throw error;
		}
	}

	async commitPlannedSprintRefresh(sprint: Sprint, commit: RefreshCommit): Promise<void>
	{
		const pagination = this.getPlannedSprintPagination(sprint);
		const items = commit.items.map((itemParams: ItemParams) => Item.buildItem(itemParams));
		const validatedCommit = pagination.validateRefreshCommit(commit);
		if (validatedCommit.retry)
		{
			const retryCommit = await this.refreshPlannedSprintWindow(sprint, commit.operationId);
			await this.commitPlannedSprintRefresh(sprint, retryCommit);

			return;
		}

		if (validatedCommit.error)
		{
			throw new Error('Planned sprint changed before refresh commit');
		}

		sprint.replacePlannedItems(items);
		pagination.commitRefresh(commit);
		sprint.setPageNumberItems(commit.currentPage);
		sprint.setActiveLoadItems(false);
		if (commit.hasMore)
		{
			sprint.bindItemsLoader();
		}
		else
		{
			sprint.unbindItemsLoader();
		}
	}

	failPlannedSprintRefresh(sprint: Sprint, operationId: number): void
	{
		const pagination = this.getPlannedSprintPagination(sprint);
		if (!pagination.failRefreshOperation(operationId))
		{
			return;
		}

		sprint.setActiveLoadItems(false);
		sprint.unbindItemsLoader();
	}

	createItemsInEntity(entity: Entity, items: Array)
	{
		const newItems = [];
		const newItemIds = new Set();

		items.forEach((itemData: ItemParams) => {
			const item = Item.buildItem(itemData);
			const itemId = String(item.getId());

			if (!this.entityStorage.findItemByItemId(item.getId()) && !newItemIds.has(itemId))
			{
				newItemIds.add(itemId);

				if (entity.shouldInsertLoadedItemsBySort())
				{
					item.setShortView(entity.getShortView());
					entity.insertItemToListBySort(item);
					entity.setItem(item);
				}
				else
				{
					newItems.push(item);
				}
			}
		});

		entity.appendItems(newItems);
	}

	updateVisibilitySprints(sprint: Sprint): Promise
	{
		const results = [];

		this.entityStorage.getSprintsAvailableForFilling(sprint)
			.forEach((anotherSprint: Sprint) => {
				if (!anotherSprint.isHideContent() && anotherSprint.isWaitingLoadItems())
				{
					results.push(anotherSprint.hideContent(anotherSprint.getContentContainer()));
				}
			})
		;

		if (sprint.isHideContent())
		{
			results.push(sprint.showContent(sprint.getContentContainer()));
		}

		return Promise.all(results);
	}
}
