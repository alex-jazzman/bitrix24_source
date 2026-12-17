import {Type, Dom, Event, Loc} from 'main.core';
import {Loader} from 'main.loader';
import {EventEmitter} from 'main.core.events';
import {
	FocusNavigator,
	InteractivityChecker,
	LiveAnnouncer,
	RESTORE_FOCUS_EVENT,
} from 'ui.a11y';
import {MessageBox} from 'ui.dialogs.messagebox';

import {Filter} from '../service/filter';

import {PlanBuilder} from '../view/plan/plan.builder';

import {Entity} from '../entity/entity';
import {EntityStorage} from '../entity/entity.storage';
import {Sprint, SprintParams} from '../entity/sprint/sprint';

import {RequestSender} from './request.sender';

import {Item, ItemParams} from '../item/item';

type Params = {
	filter: Filter,
	requestSender: RequestSender,
	entityStorage: EntityStorage,
	planBuilder: PlanBuilder,
	pageSize: number,
	cancelGroupActions: Function
}

type ApplyFilterResponse = {
	data: {
		isExactSearchApplied: 'Y' | 'N',
		completedSprints: Array<SprintParams>,
		items: Array<ItemParams>,
		totalCount: number
	}
}

type FocusSnapshot = {
	sourceId: number,
	kind: 'card' | 'epic' | 'tag',
	value?: number | string
}

type FocusObservation = {
	movedByUser: boolean,
	markMovedByUser: () => void,
	stop: () => void,
	clear: () => void
}

type FocusContext = {
	snapshot: ?FocusSnapshot,
	observation: FocusObservation
}

type CompatibleError = {
	errors?: Array<mixed>,
	message?: string
}

type A11yOperation = {
	id: number,
	resolve: (outcome: boolean) => void,
	settled: boolean,
	success: boolean,
	resultCount: number
}

const A11Y_OPERATION_STARTED_EVENT = 'BX.Tasks.Scrum.Filter:a11yOperationStarted';

export class FilterHandler
{
	// Only the latest apply owns the plan: a superseded one leaves every shared resource to it.
	#applyGeneration: number = 0;
	#focusContext: ?FocusContext = null;
	#loader: ?Loader = null;

	// Accessibility bookkeeping runs for every apply, superseded ones included, so an overlap taints the
	// whole group and nothing is announced. Only the latest apply holds the plan busy, though: a
	// superseded one is released as soon as it loses ownership, whatever its request does afterwards.
	#a11yOperationId: number = 0;
	#a11yBusyOperations: Set<number> = new Set();
	#a11yGroupOverlapped: boolean = false;
	#a11yGroupOperations: Array<A11yOperation> = [];

	constructor(params: Params)
	{
		this.filter = params.filter;
		this.requestSender = params.requestSender;
		this.entityStorage = params.entityStorage;
		this.planBuilder = params.planBuilder;
		this.pageSize = params.pageSize;
		this.cancelGroupActions = params.cancelGroupActions;

		this.filter.subscribe('applyFilter', this.onApplyFilter.bind(this));
		Event.bind(this.filter.getSearchInput(), 'input', this.#onSearchInput.bind(this));
	}

	#onSearchInput(): void
	{
		this.#focusContext?.observation.markMovedByUser();
	}

	async onApplyFilter(event: BaseEvent): Promise<void>
	{
		const pendingApplyFocusOrigin = this.filter.consumeApplyFocusOrigin();
		this.cancelGroupActions();

		const applyGeneration = ++this.#applyGeneration;
		const refreshOperationId = event?.getData?.().intent?.id ?? applyGeneration;
		const focusOrigin = pendingApplyFocusOrigin ?? FocusNavigator.getActiveElement();
		let focusContext = this.#focusContext;
		const focusSnapshot = Type.isNil(focusContext)
			? this.#captureCardFocus(focusOrigin)
			: focusContext.snapshot;
		let resultCount = 0;
		let rebuildCompleted = false;
		let operationError = null;
		const plannedSprints = [...(this.entityStorage.getPlannedSprints?.() ?? [])];

		const a11yOperation = this.#startA11yOperation();

		try
		{
			if (Type.isNil(focusContext))
			{
				LiveAnnouncer.announce(Loc.getMessage('TASKS_SCRUM_A11Y_FILTER_LOADING'));
			}

			this.fadeOutAll();

			if (Type.isNil(focusContext))
			{
				focusContext = {
					snapshot: focusSnapshot,
					observation: this.#observeFocusAfterFade(),
				};
				this.#focusContext = focusContext;
			}

			if (Type.isNil(this.#loader))
			{
				this.#loader = this.#createLoader();
				this.#loader.show();
			}

			this.planBuilder.clearLoadItemsRepeatCounter();

			const [response, ...plannedCommits] = await Promise.all([
				this.requestSender.applyFilter({ pageSize: this.pageSize }),
				...plannedSprints.map((sprint: Sprint) => (
					this.planBuilder.refreshPlannedSprintWindow(sprint, refreshOperationId)
				)),
			]);

			if (!this.#isLatestApply(applyGeneration))
			{
				return;
			}

			this.#rebuildPlan(response);
			await Promise.all(plannedSprints.map((sprint: Sprint, index: number) => {
				return this.planBuilder.commitPlannedSprintRefresh(sprint, plannedCommits[index]);
			}));
			resultCount = response.data.totalCount;
			rebuildCompleted = true;
		}
		catch (error)
		{
			operationError = error;
			plannedSprints.forEach((sprint: Sprint) => {
				this.planBuilder.failPlannedSprintRefresh(sprint, refreshOperationId);
			});
		}
		finally
		{
			let announceableResultCount = 0;
			let generalOutcomeSucceeded = false;

			if (this.#isLatestApply(applyGeneration))
			{
				let firstCleanupError = null;
				const performedSteps: Array<boolean> = [];
				const rememberCleanupError = (error) => {
					if (Type.isNull(firstCleanupError))
					{
						firstCleanupError = error;
					}
				};
				const runCleanupStep = (step: () => mixed): boolean => {
					let completed;
					try
					{
						completed = step() !== false;
					}
					catch (error)
					{
						rememberCleanupError(error);
						completed = false;
					}

					performedSteps.push(completed);

					return completed;
				};

				runCleanupStep(() => focusContext?.observation.stop());
				const fadeInCompleted = runCleanupStep(() => this.fadeInAll());
				runCleanupStep(() => this.#hideLoaderAndCheckState());
				runCleanupStep(() => this.#restoreFocus(
					focusContext?.snapshot,
					resultCount,
					rebuildCompleted,
					fadeInCompleted,
					focusContext?.observation.movedByUser,
				));
				runCleanupStep(() => {
					focusContext?.observation.clear();
					if (this.#focusContext === focusContext)
					{
						this.#focusContext = null;
					}
					focusContext = null;
				});

				const cleanupCompleted = performedSteps.every((completed) => completed);

				if (!Type.isNull(operationError) || !cleanupCompleted)
				{
					// Protected like the cleanup steps: an error escaping the dialog would skip the closing
					// of the operation and leave the plan busy for the rest of the page session.
					runCleanupStep(() => this.#showCompatibleErrorAlert(operationError ?? firstCleanupError));
				}
				else if (rebuildCompleted)
				{
					generalOutcomeSucceeded = true;
					announceableResultCount = resultCount;
				}
			}

			this.#finishA11yOperation(a11yOperation, generalOutcomeSucceeded, announceableResultCount);
		}
	}

	#isLatestApply(applyGeneration: number): boolean
	{
		return this.#applyGeneration === applyGeneration;
	}

	/**
	 * Announces the start of an accessible operation and marks the plan busy. The identifier joins the
	 * busy set before the event, so a consumer that reacts synchronously already sees the group.
	 */
	#startA11yOperation(): number
	{
		const id = ++this.#a11yOperationId;
		let settleOutcome = () => {};
		const generalOutcomeReady = new Promise((resolve) => {
			settleOutcome = resolve;
		});

		// An overlap taints the whole group for good: neither the general nor the local outcome of any
		// operation in it may be announced, even if a later one succeeds on its own.
		if (this.#a11yBusyOperations.size > 0)
		{
			this.#a11yGroupOverlapped = true;
		}

		this.#a11yBusyOperations.add(id);
		this.#a11yGroupOperations.push({
			id,
			resolve: settleOutcome,
			settled: false,
			success: false,
			resultCount: 0,
		});

		// The announcement side-channel must never break filtering: EventEmitter runs the consumers without
		// isolation, so an exception thrown by one of them would otherwise reject the apply.
		try
		{
			EventEmitter.emit(
				this.planBuilder.getScrumContainer(),
				A11Y_OPERATION_STARTED_EVENT,
				{
					operationId: id,
					generalOutcomeReady,
				},
			);
		}
		catch
		{
			// The operation stays in the group and settles through the finishing block as usual.
		}

		// Outside the guard above: a throwing consumer must not leave the plan rebuilding without aria-busy.
		this.#setPlanBusy(true);

		// Released only now: the consumer must still see the superseded ones while it handles the event
		// above, otherwise it would not recognise the overlap.
		this.#releaseSupersededA11yOperations(id);

		return id;
	}

	/**
	 * Releases every operation the newest one supersedes. Their outcome is void anyway, so the group must
	 * not wait for their requests: one that never settles would keep the plan busy for the rest of the
	 * page session and grow the group with every later apply.
	 */
	#releaseSupersededA11yOperations(currentId: number): void
	{
		for (const item of this.#a11yGroupOperations)
		{
			if (item.id === currentId || item.settled)
			{
				continue;
			}

			this.#a11yBusyOperations.delete(item.id);
			item.settled = true;
			item.success = false;
			item.resultCount = 0;
			item.resolve(false);
		}
	}

	/**
	 * Closes one operation. While the busy set is not empty the plan stays busy and nothing settles;
	 * the last operation clears busy first, then announces and settles the whole group.
	 */
	#finishA11yOperation(operationId: number, success: boolean, resultCount: number): void
	{
		// A superseded operation is already released, so its late request must not reopen the group.
		if (!this.#a11yBusyOperations.has(operationId))
		{
			return;
		}

		const own = this.#a11yGroupOperations.find((item: A11yOperation) => item.id === operationId);
		if (own)
		{
			own.success = success;
			own.resultCount = resultCount;
		}

		this.#a11yBusyOperations.delete(operationId);

		if (this.#a11yBusyOperations.size > 0)
		{
			return;
		}

		const operations = this.#a11yGroupOperations;
		const overlapped = this.#a11yGroupOverlapped;

		this.#a11yGroupOperations = [];
		this.#a11yGroupOverlapped = false;

		try
		{
			this.#setPlanBusy(false);

			if (!overlapped && operations[0]?.success === true)
			{
				this.#announceResult(operations[0].resultCount);
			}
		}
		catch
		{
			// The announcement side-channel must never break filtering: an escaping exception would reject
			// the apply and hide the error dialog already shown by its finishing block.
		}
		finally
		{
			for (const item of operations)
			{
				if (item.settled)
				{
					continue;
				}

				item.settled = true;
				item.resolve(!overlapped && item.success);
			}
		}
	}

	#createLoader(): Loader
	{
		const scrumContainer = this.planBuilder.getScrumContainer();
		const containerPosition = Dom.getPosition(scrumContainer);

		return new Loader({
			target: scrumContainer,
			offset: {
				top: `${containerPosition.top / 2}px`,
			},
		});
	}

	#rebuildPlan(response: ApplyFilterResponse): void
	{
		const filteredItemsData = response.data.items;
		const completedSprintIds = new Set(
			response.data.completedSprints.map((sprintParams: SprintParams) => sprintParams.id),
		);

		this.entityStorage.getAllItems().forEach((item: Item) => {
			const entity = this.entityStorage.findEntityByEntityId(item.getEntityId());
			if (entity?.isPlanned?.())
			{
				return;
			}
			entity.removeItem(item);
			if (item.isShownSubTasks())
			{
				item.hideSubTasks();
			}
			item.removeYourself();
		});

		const completedSprints = new Map();

		filteredItemsData.forEach((itemParams: ItemParams) => {
			const item = Item.buildItem(itemParams, {
				allowSubTasksToggle: !completedSprintIds.has(itemParams.entityId ?? 0),
			});
			const entity = this.entityStorage.findEntityByEntityId(item.getEntityId());
			if (response.data.completedSprints.length)
			{
				response.data.completedSprints
					.forEach((sprintParams: SprintParams) => {
						if (item.getEntityId() === sprintParams.id)
						{
							if (completedSprints.has(item.getEntityId()))
							{
								completedSprints.get(item.getEntityId()).setItem(item);
							}
							else
							{
								const completedSprint = Sprint.buildSprint(sprintParams);
								completedSprint.setItem(item);
								completedSprint.setShortView('Y');

								completedSprints.set(completedSprint.getId(), completedSprint);
							}
						}
					})
				;
			}

			if (entity && !entity.isCompleted() && !entity.isPlanned?.())
			{
				item.setShortView(entity.getShortView());

				entity.appendItemToList(item);
				entity.setItem(item);

				entity.setActiveLoadItems(false);
			}
		});

		const isExactSearchApplied = response.data.isExactSearchApplied === 'Y';

		const entities = [...this.entityStorage.getAllEntities().values()];
		entities.forEach((entity: Entity) => entity.setExactSearchApplied(response.data.isExactSearchApplied));
		entities
			.filter((entity: Entity) => !entity.isPlanned?.())
			.forEach((entity: Entity) => {
				if (!entity.isCompleted() && entity.isEmpty())
				{
					if (entity.getNumberTasks() > 0 && entity.isExactSearchApplied())
					{
						entity.showEmptySearchStub();
						entity.hideDropzone();
					}
					else
					{
						if (this.entityStorage.existsAtLeastOneItem())
						{
							entity.showDropzone();
						}
						entity.hideEmptySearchStub();
					}
				}
				if (!entity.isBacklog() && !entity.isCompleted())
				{
					entity.setPageNumberItems(Math.ceil((entity.getNumberRootItems() / entity.getPageSize())));
				}
				if (!entity.isCompleted())
				{
					if (entity.getNumberItems() >= entity.getPageSize())
					{
						entity.bindItemsLoader();
					}
					else
					{
						entity.unbindItemsLoader();
					}
				}
			})
		;

		this.planBuilder.hideEmptySearchStub();

		if (completedSprints.size)
		{
			this.planBuilder.showFilteredCompletedSprints(completedSprints);
		}
		else
		{
			this.planBuilder.hideFilteredCompletedSprints();

			if (isExactSearchApplied)
			{
				this.planBuilder.showEmptySearchStub();
			}
		}
	}

	#captureCardFocus(activeElement: ?HTMLElement): ?FocusSnapshot
	{
		if (!Type.isElementNode(activeElement))
		{
			return null;
		}

		const cardNode = activeElement.closest('.tasks-scrum__item[role="listitem"]');
		if (!cardNode || !this.planBuilder.getScrumContainer().contains(cardNode))
		{
			return null;
		}

		const item = this.#findItemByItemId(parseInt(cardNode.dataset.id, 10));
		if (!item)
		{
			return null;
		}

		const snapshot: FocusSnapshot = {
			sourceId: item.getSourceId(),
			kind: 'card',
		};
		const epic = item.getEpic();
		if (this.#nodeContains(epic.getNode(), activeElement))
		{
			return {
				...snapshot,
				kind: 'epic',
				value: epic.getValue().id,
			};
		}

		const tagNodes = this.#normalizeTagNodes(item.getTags().getNode());
		const tagValues = this.#normalizeTagValues(item.getTags().getValue());
		const tagIndex = tagNodes.findIndex((node) => this.#nodeContains(node, activeElement));
		if (tagIndex >= 0 && !Type.isUndefined(tagValues[tagIndex]))
		{
			return {
				...snapshot,
				kind: 'tag',
				value: tagValues[tagIndex],
			};
		}

		return snapshot;
	}

	#findItemByItemId(itemId: number): ?Item
	{
		const item = this.entityStorage.findItemByItemId(itemId);
		if (item)
		{
			return item;
		}

		for (const sprint of this.entityStorage.filteredCompletedSprints.values())
		{
			const filteredItem = sprint.getItems().get(itemId);
			if (filteredItem)
			{
				return filteredItem;
			}
		}

		return null;
	}

	#observeFocusAfterFade(): FocusObservation
	{
		let movedByUser = false;
		let pendingRestoreTarget = null;
		let pendingRestoreToken = 0;
		let stopped = false;
		const markMovedByUser = () => {
			pendingRestoreTarget = null;
			pendingRestoreToken++;
			movedByUser = true;
		};

		const onRestoreFocus = (event) => {
			pendingRestoreTarget = event.target;
			const restoreToken = ++pendingRestoreToken;

			Promise.resolve().then(() => {
				if (restoreToken === pendingRestoreToken)
				{
					pendingRestoreTarget = null;
				}
			});
		};
		const onFocusIn = (event) => {
			if (pendingRestoreTarget === event.target)
			{
				pendingRestoreTarget = null;
				pendingRestoreToken++;

				return;
			}

			if (event.target?.isConnected === true)
			{
				markMovedByUser();

				return;
			}

			pendingRestoreTarget = null;
			pendingRestoreToken++;
		};

		document.addEventListener('focusin', onFocusIn);
		document.addEventListener(RESTORE_FOCUS_EVENT, onRestoreFocus);

		return {
			get movedByUser(): boolean
			{
				return movedByUser;
			},
			markMovedByUser,
			stop: () => {
				if (stopped)
				{
					return;
				}

				let stopError = null;
				try
				{
					document.removeEventListener('focusin', onFocusIn);
				}
				catch (error)
				{
					stopError = error;
				}

				try
				{
					document.removeEventListener(RESTORE_FOCUS_EVENT, onRestoreFocus);
				}
				catch (error)
				{
					stopError = stopError ?? error;
				}

				stopped = true;
				if (!Type.isNull(stopError))
				{
					throw stopError;
				}
			},
			clear: () => {
				pendingRestoreTarget = null;
				pendingRestoreToken++;
			},
		};
	}

	#restoreFocus(
		snapshot: ?FocusSnapshot,
		resultCount: number,
		rebuildCompleted: boolean,
		fadeInCompleted: boolean,
		movedByUser?: boolean,
	): ?HTMLElement | void
	{
		if (!snapshot || !rebuildCompleted || !fadeInCompleted || movedByUser)
		{
			return;
		}

		const item = this.#findItemBySourceId(snapshot.sourceId);
		let candidate = null;

		if (item && snapshot.kind === 'tag')
		{
			candidate = this.#findTagByValue(item, snapshot.value);
		}
		if (item && snapshot.kind === 'epic')
		{
			candidate = this.#findEpicByValue(item, snapshot.value);
		}
		if (!this.#isEligible(candidate) && item)
		{
			candidate = item.getNode();
		}
		if (!this.#isEligible(candidate) && resultCount === 0)
		{
			candidate = this.filter.getSearchInput();
		}
		if (!this.#isEligible(candidate))
		{
			candidate = this.#findFirstEligibleCard();
		}
		if (this.#isEligible(candidate))
		{
			return FocusNavigator.focusTarget(candidate);
		}
	}

	#findItemBySourceId(sourceId: number): ?Item
	{
		let item = this.#findItemInEntity(this.entityStorage.getBacklog(), sourceId);
		if (item)
		{
			return item;
		}

		for (const sprint of this.entityStorage.getSprints().values())
		{
			if (sprint.isCompleted())
			{
				continue;
			}

			item = this.#findItemInEntity(sprint, sourceId);
			if (item)
			{
				return item;
			}
		}

		for (const sprint of this.entityStorage.filteredCompletedSprints.values())
		{
			item = this.#findItemInEntity(sprint, sourceId);
			if (item)
			{
				return item;
			}
		}

		return null;
	}

	#findItemInEntity(entity: Entity, sourceId: number): ?Item
	{
		for (const item of entity.getItems().values())
		{
			if (item.getSourceId() === sourceId)
			{
				return item;
			}
		}

		return null;
	}

	#findTagByValue(item: Item, value: string): ?HTMLElement
	{
		const tagNodes = this.#normalizeTagNodes(item.getTags().getNode());
		const tagValues = this.#normalizeTagValues(item.getTags().getValue());
		const tagIndex = tagValues.findIndex((tagValue) => tagValue === value);

		return tagNodes[tagIndex] ?? null;
	}

	#findEpicByValue(item: Item, value: number): ?HTMLElement
	{
		const epic = item.getEpic();

		return epic.getValue().id === value ? epic.getNode() : null;
	}

	#findFirstEligibleCard(): ?HTMLElement
	{
		const cards = this.planBuilder.getScrumContainer()
			.querySelectorAll('.tasks-scrum__item[role="listitem"]');

		return [...cards].find((card) => this.#isEligible(card)) ?? null;
	}

	#isEligible(node: ?HTMLElement): boolean
	{
		return InteractivityChecker.isFocusable(node);
	}

	#normalizeTagNodes(value: ?HTMLElement | Array<HTMLElement>): Array<HTMLElement>
	{
		if (Type.isArray(value))
		{
			return value;
		}

		return Type.isNil(value) ? [] : [value];
	}

	#normalizeTagValues(value: ?string | Array<string>): Array<string>
	{
		if (Type.isArray(value))
		{
			return value;
		}

		return Type.isNil(value) ? [] : [value];
	}

	#nodeContains(container: ?HTMLElement, node: HTMLElement): boolean
	{
		return container === node || container?.contains(node) === true;
	}

	#hideLoaderAndCheckState(): boolean
	{
		const loader = this.#loader;
		this.#loader = null;

		if (Type.isNil(loader))
		{
			return true;
		}

		loader.hide();

		return !loader.isShown();
	}

	#setPlanBusy(isBusy: boolean): void
	{
		Dom.attr(this.planBuilder.getScrumContainer(), 'aria-busy', isBusy ? 'true' : 'false');
	}

	#announceResult(resultCount: number): void
	{
		const message = resultCount === 0
			? Loc.getMessage('TASKS_SCRUM_A11Y_FILTER_EMPTY')
			: Loc.getMessagePlural('TASKS_SCRUM_A11Y_FILTER_RESULT', resultCount, {
				'#COUNT#': resultCount,
			});

		LiveAnnouncer.announce(message);
	}

	#showCompatibleErrorAlert(error: ?CompatibleError): void
	{
		if (Type.isObjectLike(error) && !Type.isUndefined(error.errors))
		{
			this.requestSender.showErrorAlert(error);

			return;
		}

		const title = Loc.getMessage('TASKS_SCRUM_ERROR_TITLE_POPUP');

		MessageBox.alert(title, title);
	}

	fadeOutAll()
	{
		this.entityStorage.getBacklog().fadeOut();

		this.entityStorage.getSprints().forEach((sprint: Sprint) => {
			if (!sprint.isCompleted())
			{
				sprint.fadeOut();
			}
		});
	}

	fadeInAll()
	{
		this.entityStorage.getBacklog().fadeIn();

		this.entityStorage.getSprints().forEach((sprint: Sprint) => {
			if (!sprint.isCompleted())
			{
				sprint.fadeIn();
			}
		});
	}
}
