import { Type, Loc, Dom, Event } from 'main.core';
import {BaseEvent} from 'main.core.events';
import {Loader} from 'main.loader';
import {Menu} from 'main.popup';
import { sendData } from 'ui.analytics';

import {MessageBox, MessageBoxButtons} from 'ui.dialogs.messagebox';

import {ButtonIcon} from 'ui.buttons';
import {ShortView} from 'ui.short-view';

import {DiskManager} from '../../service/disk.manager';

import {View, Views} from '../view';

import {PlanBuilder} from './plan.builder';
import {updateItemEpics} from './update.item.epics.ts';

import {Entity} from '../../entity/entity';
import {ActionPanel} from '../../entity/action.panel';
import {EntityStorage} from '../../entity/entity.storage';
import {LINKED_TASK_TRIGGER_SELECTOR, SearchItems, SearchStopReason} from '../../entity/search.items';
import {Backlog, BacklogParams} from '../../entity/backlog/backlog';
import {Header as BacklogHeader} from '../../entity/backlog/header';
import {Sprint, SprintParams} from '../../entity/sprint/sprint';
import {SprintMover} from '../../entity/sprint/sprint.mover';
import {SprintSidePanel} from '../../entity/sprint/sprint.side.panel';

import {Item, ItemParams} from '../../item/item';
import {SubTasks} from '../../item/task/sub.tasks';
import {ItemMover} from '../../item/item.mover';
import {ItemDesigner} from '../../item/item.designer';

import {Epic} from '../../epic/epic';

import {PULL as Pull} from 'pull.client';

import {PullSprint} from '../../pull/pull.sprint';
import {PullItem} from '../../pull/pull.item';
import {PullEpic} from '../../pull/pull.epic';

import {TaskCounters} from '../../counters/task.counters';
import {EntityCounters} from '../../counters/entity.counters';

import {FilterHandler} from '../../utility/filter.handler';
import {Input} from '../../utility/input';
import {TagSearcher} from '../../utility/tag.searcher';
import {
	getEpicClearedAnnouncement,
	getEpicSetAnnouncement,
	getTagAddedAnnouncement,
	getTagRemovedAnnouncement,
} from '../../utility/tag.searcher.messages';
import {Decomposition} from '../../utility/decomposition';
import {Tool} from '../../utility/tool';
import {ActionPanelDialogStateEvent} from '../../utility/action.panel.dialog.state';
import {ActionPanelDialogLifecycle, isSurfaceReleasedBy} from '../../utility/action.panel.dialog.lifecycle';
import {ActionPanelGroupActionRegistry} from '../../utility/action.panel.group.action.registry';
import {ActionPanelAnnouncementSession} from '../../utility/action.panel.announcement.session';

import type {EpicType} from '../../item/task/epic';
import type {ResponsibleType} from '../../item/task/responsible';

import type {ShowLinkedTasksResponse} from '../../response';
import { PullTag } from '../../pull/pull.tag';

import '../../css/plan.a11y.css';

type Params = {
	pathToTask: string,
	pathToTaskCreate: string,
	pathToBurnDown: string,
	defaultSprintDuration: number,
	activeSprintId: number,
	backlog: BacklogParams,
	sprints: Array<SprintParams>,
	views: Views,
	defaultResponsible: ResponsibleType,
	pageSize: number,
	isShortView: 'Y' | 'N',
	displayPriority: string,
	mandatoryExists: 'Y' | 'N',
	isExactSearchApplied: 'Y' | 'N'
}

export class Plan extends View
{
	constructor(params: Params)
	{
		super(params);

		this.setEventNamespace('BX.Tasks.Scrum.Plan');

		this.pathToTask = params.pathToTask;
		this.pathToTaskCreate = params.pathToTaskCreate;
		this.pathToBurnDown = params.pathToBurnDown;
		this.mandatoryExists = params.mandatoryExists === 'Y';
		this.defaultResponsible = params.defaultResponsible;
		this.pageSize = parseInt(params.pageSize, 10);
		this.activeSprintId = parseInt(params.activeSprintId, 10);
		this.views = params.views;
		this.isShortView = params.isShortView;
		this.displayPriority = params.displayPriority;
		this.isExactSearchApplied = params.isExactSearchApplied;

		this.entityStorage = new EntityStorage();
		this.sprintNameRequests = new Map();
		this.entityStorage.addBacklog(Backlog.buildBacklog(params.backlog));
		params.sprints.forEach((sprintData) => {
			sprintData.defaultSprintDuration = params.defaultSprintDuration;
			sprintData.isShortView = params.isShortView;
			const sprint = Sprint.buildSprint(sprintData);
			this.entityStorage.addSprint(sprint);
		});

		this.entityCounters = new EntityCounters({
			requestSender: this.requestSender,
			entityStorage: this.entityStorage
		});

		this.taskCounters = new TaskCounters({
			requestSender: this.requestSender,
			entityStorage: this.entityStorage,
			filter: this.filter,
			userId: params.userId,
			groupId: params.groupId,
			isOwnerCurrentUser: params.isOwnerCurrentUser
		});

		this.tagSearcher = new TagSearcher({
			requestSender: this.requestSender,
			filter: this.filter,
			groupId: params.groupId,
			tagsAreConverting: params.tagsAreConverting,
		});

		this.planBuilder = new PlanBuilder({
			requestSender: this.requestSender,
			entityStorage: this.entityStorage,
			defaultSprintDuration: params.defaultSprintDuration,
			pageNumberToCompletedSprints: params.pageNumberToCompletedSprints,
			displayPriority: params.displayPriority,
			isShortView: params.isShortView,
			mandatoryExists: params.mandatoryExists,
			isExactSearchApplied: params.isExactSearchApplied,
			pageSize: this.pageSize
		});
		this.planBuilder.subscribe('beforeCreateSprint', (baseEvent: BaseEvent) => {
			const requestData = baseEvent.getData();
			this.pullSprint.addTmpIdToSkipAdding(requestData.tmpId);
		});
		this.planBuilder.subscribe(
			'createSprint',
			(baseEvent: BaseEvent) => {
				const sprint: Sprint = baseEvent.getData();
				this.subscribeToSprint(sprint);
				this.itemMover.addSprintContainers(sprint);
			}
		);
		this.planBuilder.subscribe(
			'createSprintNode',
			(baseEvent: BaseEvent) => {
				const sprint: Sprint = baseEvent.getData();
				this.subscribeToSprint(sprint);
				this.itemMover.addSprintContainers(sprint);
			}
		);
		this.planBuilder.subscribe('sprintsScroll', this.onActionPanelScroll.bind(this));

		this.searchItems = new SearchItems({
			planBuilder: this.planBuilder,
			entityStorage: this.entityStorage
		});

		this.linkedOperation = null;

		this.sprintMover = new SprintMover({
			requestSender: this.requestSender,
			planBuilder: this.planBuilder,
			entityStorage: this.entityStorage
		});

		this.itemMover = new ItemMover({
			requestSender: this.requestSender,
			planBuilder: this.planBuilder,
			entityStorage: this.entityStorage,
			entityCounters: this.entityCounters,
			groupId: this.groupId
		});
		this.isItemOrderSaving = false;
		this.itemOrderSavePromise = null;

		this.itemDesigner = new ItemDesigner({
			requestSender: this.requestSender,
			entityStorage: this.entityStorage
		});

		this.filterHandler = new FilterHandler({
			filter: this.filter,
			requestSender: this.requestSender,
			entityStorage: this.entityStorage,
			planBuilder: this.planBuilder,
			pageSize: this.pageSize,
			cancelGroupActions: this.cancelGroupActions.bind(this)
		});

		this.epic = new Epic({
			groupId: this.groupId,
			sidePanel: this.sidePanel,
			entityStorage: this.entityStorage,
			filter: this.filter,
			tagSearcher: this.tagSearcher
		});
		this.pullTag = new PullTag({
			requestSender: this.requestSender,
			entityStorage: this.entityStorage,
			groupId: this.groupId
		});
		this.pullSprint = new PullSprint({
			requestSender: this.requestSender,
			planBuilder: this.planBuilder,
			entityStorage: this.entityStorage,
			groupId: this.getCurrentGroupId()
		});
		this.pullItem = new PullItem({
			requestSender: this.requestSender,
			planBuilder: this.planBuilder,
			entityStorage: this.entityStorage,
			entityCounters: this.entityCounters,
			tagSearcher: this.tagSearcher,
			itemMover: this.itemMover,
			currentUserId: this.getCurrentUserId(),
			groupId: this.getCurrentGroupId()
		});
		this.itemEpicUpdateRequestIds = new Map();
		this.pullEpic = new PullEpic({
			requestSender: this.requestSender,
			entityStorage: this.entityStorage,
			epic: this.epic,
		});

		this.input = new Input();
		this.input.subscribe('createTaskItem', this.onCreateTaskItem.bind(this));
		this.input.subscribe('tagsSearchOpen', this.onTagsSearchOpen.bind(this));
		this.input.subscribe('tagsSearchClose', this.onTagsSearchClose.bind(this));
		this.input.subscribe('epicSearchOpen', this.onEpicSearchOpen.bind(this));
		this.input.subscribe('epicSearchClose', this.onEpicSearchClose.bind(this));
		this.input.subscribe('render', this.onRenderInput.bind(this));
		this.input.subscribe('remove', this.onRemoveInput.bind(this));

		this.actionPanel = null;
		this.actionPanelDialogLifecycle = new ActionPanelDialogLifecycle();
		this.tagGroupActions = new ActionPanelGroupActionRegistry();
		this.epicGroupActions = new ActionPanelGroupActionRegistry();
		this.actionPanelAnnouncements = new ActionPanelAnnouncementSession(
			() => new BX.UI.Accessibility.LiveAnnouncer(),
		);
		this.tagSearcher.subscribe(
			ActionPanelDialogStateEvent,
			this.onActionPanelDialogStateChange.bind(this),
		);

		this.responsibleDialog = null;

		this.bindHandlers();

		this.subscribeToPull();
	}

	renderTo(container: HTMLElement)
	{
		super.renderTo(container);

		this.planBuilder.renderTo(container);
	}

	renderRightElementsTo(container: HTMLElement)
	{
		super.renderRightElementsTo(container);

		const shortView = new ShortView({
			isShortView: this.isShortView
		});

		shortView.renderTo(container);
		shortView.node.setCollapsedIcon(ButtonIcon.LIST);
		shortView.subscribe('change', this.onChangeShortView.bind(this));
	}

	setDisplayPriority(value: string)
	{
		super.setDisplayPriority(value);

		this.planBuilder.setWidthPriority(value);

		this.requestSender.saveDisplayPriority({
			value: value
		})
			.then((response) => {})
			.catch((response) => {
				this.requestSender.showErrorAlert(response);
			})
		;
	}

	changeShortView(isShortView: 'Y' | 'N')
	{
		super.changeShortView(isShortView);

		this.planBuilder.setShortView(isShortView);

		this.destroyActionPanel();

		const entities = this.entityStorage.getAllEntities();

		entities
			.forEach((entity: Entity) => {
				if (!entity.isCompleted())
				{
					entity.deactivateGroupMode();
					entity.fadeOut();
				}
			})
		;

		this.requestSender.saveShortView({
			isShortView: isShortView,
		})
			.then((response) => {
				entities
					.forEach((entity: Entity) => {
						if (!entity.isCompleted())
						{
							entity.setShortView(isShortView);
							entity.adjustListItemsWidth();
							entity.fadeIn();
						}
					})
				;
			})
			.catch((response) => {
				entities
					.forEach((entity: Entity) => {
						if (!entity.isCompleted())
						{
							entity.fadeIn();
						}
					})
				;
				this.requestSender.showErrorAlert(response);
			});
	}

	subscribeToPull()
	{
		Pull.subscribe(this.pullSprint);
		Pull.subscribe(this.pullItem);
		Pull.subscribe(this.pullEpic);
		Pull.subscribe(this.pullTag);
	}

	bindHandlers()
	{
		this.entityStorage.getBacklog().subscribe('showInput', this.onShowBacklogInput.bind(this));
		this.entityStorage.getBacklog().subscribe('openAddTaskForm', this.onOpenAddTaskForm.bind(this));
		this.entityStorage.getBacklog().subscribe('updateItem', this.onUpdateItem.bind(this));
		this.entityStorage.getBacklog().subscribe('showTask', this.onShowTask.bind(this));
		this.entityStorage.getBacklog().subscribe('destroyActionPanel', this.onDestroyActionPanel.bind(this));
		this.entityStorage.getBacklog().subscribe('changeTaskResponsible', this.onChangeTaskResponsible.bind(this));
		this.entityStorage.getBacklog().subscribe('onShowResponsibleDialog', this.onShowResponsibleDialog.bind(this));
		this.entityStorage.getBacklog().subscribe('openAddEpicForm', this.onOpenEpicForm.bind(this));
		this.entityStorage.getBacklog().subscribe('tagsSearchOpen', this.onTagsSearchOpen.bind(this));
		this.entityStorage.getBacklog().subscribe('tagsSearchClose', this.onTagsSearchClose.bind(this));
		this.entityStorage.getBacklog().subscribe('epicSearchOpen', this.onEpicSearchOpen.bind(this));
		this.entityStorage.getBacklog().subscribe('epicSearchClose', this.onEpicSearchClose.bind(this));
		this.entityStorage.getBacklog().subscribe('filterByEpic', this.onFilterByEpic.bind(this));
		this.entityStorage.getBacklog().subscribe('filterByTag', this.onFilterByTag.bind(this));
		this.entityStorage.getBacklog().subscribe('loadItems', (baseEvent: BaseEvent) => {
			const entity: Entity = baseEvent.getTarget();
			this.planBuilder.loadItems(entity);
		});
		this.entityStorage.getBacklog().subscribe('toggleActionPanel', this.onToggleActionPanel.bind(this));
		this.entityStorage.getBacklog().subscribe('showLinked', this.onShowLinked.bind(this));
		this.entityStorage.getBacklog().subscribe('itemsScroll', this.onActionPanelScroll.bind(this));
		this.entityStorage.getBacklog().subscribe('showBlank', this.onShowBlank.bind(this));
		this.entityStorage.getBacklog().subscribe('deactivateGroupMode', this.onDeactivateGroupMode.bind(this));
		this.entityStorage.getBacklog().subscribe('a11yAnnounce', this.onA11yAnnounce.bind(this));

		this.entityStorage.getSprints().forEach((sprint) => this.subscribeToSprint(sprint));

		this.epic.subscribe('filterByTag', this.onFilterByTag.bind(this));

		this.itemMover.subscribe('dragStart', () => {
			this.destroyActionPanel();
			if (this.searchItems.isRunning())
			{
				this.#stopLinkedMode(this.searchItems.getOperationId(), SearchStopReason.dragStart);
			}
		});
		this.itemMover.subscribe('a11yAnnounce', this.onA11yAnnounce.bind(this));
		this.itemMover.subscribe('itemPositionChanged', this.onItemPositionChanged.bind(this));
		this.tagSearcher.subscribe('a11yAnnounce', this.onA11yAnnounce.bind(this));

		// the handlers outlive every dialog: an answer is routed to its own group action by the
		// lifecycle id it carries, whichever dialog is open by the time it arrives
		this.tagSearcher.subscribe('attachTagToTask', this.onAttachTagToTask.bind(this));
		this.tagSearcher.subscribe('deAttachTagToTask', this.onDeAttachTagToTask.bind(this));
		this.tagSearcher.subscribe('hideTagDialog', this.onHideTagDialog.bind(this));
		this.tagSearcher.subscribe('updateItemEpic', this.onUpdateItemEpic.bind(this));
		this.tagSearcher.subscribe('hideEpicDialog', this.onHideEpicDialog.bind(this));

		this.searchItems.subscribe('stopRequested', (baseEvent: BaseEvent) => {
			const {operationId, reason, focusTarget} = baseEvent.getData();

			this.#stopLinkedMode(operationId, reason, focusTarget);
		});

		Event.bind(document, 'keydown', this.onDocumentKeyDown.bind(this));
		Event.bind(document, 'click', this.onDocumentClick.bind(this));
	}

	subscribeToSprint(sprint: Sprint)
	{
		sprint.subscribe('showInput', this.onShowSprintInput.bind(this));
		sprint.subscribe('createSprint', this.onCreateSprint.bind(this));
		sprint.subscribe('updateItem', this.onUpdateItem.bind(this));
		sprint.subscribe('getSubTasks', this.onGetSubTasks.bind(this));
		sprint.subscribe('showTask', this.onShowTask.bind(this));
		sprint.subscribe('destroyActionPanel', this.onDestroyActionPanel.bind(this));
		sprint.subscribe('startSprint', this.onStartSprint.bind(this));
		sprint.subscribe('completeSprint', this.onCompleteSprint.bind(this));
		sprint.subscribe('changeTaskResponsible', this.onChangeTaskResponsible.bind(this));
		sprint.subscribe('onShowResponsibleDialog', this.onShowResponsibleDialog.bind(this));
		sprint.subscribe('removeSprint', this.onRemoveSprint.bind(this));
		sprint.subscribe('changeSprintName', this.onChangeSprintName.bind(this));
		sprint.subscribe('changeSprintDeadline', this.onChangeSprintDeadline.bind(this));
		sprint.subscribe('tagsSearchOpen', this.onTagsSearchOpen.bind(this));
		sprint.subscribe('tagsSearchClose', this.onTagsSearchClose.bind(this));
		sprint.subscribe('epicSearchOpen', this.onEpicSearchOpen.bind(this));
		sprint.subscribe('epicSearchClose', this.onEpicSearchClose.bind(this));
		sprint.subscribe('filterByEpic', this.onFilterByEpic.bind(this));
		sprint.subscribe('filterByTag', this.onFilterByTag.bind(this));
		sprint.subscribe('getSprintCompletedItems', this.onGetSprintCompletedItems.bind(this));
		sprint.subscribe('showSprintBurnDownChart', this.onShowSprintBurnDownChart.bind(this));
		sprint.subscribe('showSprintCreateMenu', this.onOpenSprintAddMenu.bind(this));
		sprint.subscribe('loadItems', (baseEvent: BaseEvent) => {
			const entity: Entity = baseEvent.getTarget();
			this.planBuilder.loadItems(entity);
		});
		sprint.subscribe('toggleActionPanel', this.onToggleActionPanel.bind(this));
		sprint.subscribe('showLinked', this.onShowLinked.bind(this));
		sprint.subscribe('showDropzone', this.onShowDropZone.bind(this));
		sprint.subscribe('toggleVisibilityContent', this.onToggleVisibilityContent.bind(this));
		sprint.subscribe('deactivateGroupMode', this.onDeactivateGroupMode.bind(this));
		sprint.subscribe('a11yAnnounce', this.onA11yAnnounce.bind(this));
	}

	onA11yAnnounce(baseEvent: BaseEvent)
	{
		const announcement = baseEvent.getData();

		if (!Type.isPlainObject(announcement) || !Type.isStringFilled(announcement.message))
		{
			return;
		}

		BX.UI.Accessibility.LiveAnnouncer.announce(announcement.message, announcement.politeness);
	}

	showErrorAlert(message: string): MessageBox
	{
		return MessageBox.alert(message, Loc.getMessage('TASKS_SCRUM_ERROR_TITLE_POPUP'));
	}

	onDocumentKeyDown(event)
	{
		event = event || window.event;

		if (this.moveItemByArrow(event))
		{
			return;
		}

		if (event.key === 'Escape')
		{
			this.onEscape(event);
		}
	}

	moveItemByArrow(event): boolean
	{
		if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')
		{
			return false;
		}

		if (event.defaultPrevented)
		{
			return false;
		}

		if (!this.actionPanel || !this.actionPanel.hasFocusInside())
		{
			return false;
		}

		const item = this.actionPanel.getItem();

		event.preventDefault();
		if (event.repeat || this.isItemOrderSaving)
		{
			return true;
		}

		if (!item.isMovable())
		{
			return true;
		}

		this.isItemOrderSaving = true;

		let savePromise;

		if (event.key === 'ArrowUp')
		{
			savePromise = this.itemMover.moveItemOnePositionUp(item);
		}
		else
		{
			savePromise = this.itemMover.moveItemOnePositionDown(item);
		}

		if (!savePromise)
		{
			this.isItemOrderSaving = false;

			return true;
		}

		this.itemOrderSavePromise = savePromise;
		savePromise
			.finally(() => {
				if (this.itemOrderSavePromise === savePromise)
				{
					this.itemOrderSavePromise = null;
					this.isItemOrderSaving = false;
				}
			})
			.catch(() => {})
		;

		return true;
	}

	onEscape(event)
	{
		// the tag and epic selectors are closed by main.popup itself, on keyup by closeByEsc,
		// so this step of the ladder only keeps the key press away from the action panel
		if (this.tagSearcher.hasActionPanelDialog())
		{
			event.stopImmediatePropagation();

			return;
		}

		if (this.isFocusInsidePopup())
		{
			return;
		}

		if (this.itemMover.hasActionPanelDialog())
		{
			this.itemMover.closeActionPanelDialogs();

			event.stopImmediatePropagation();

			return;
		}

		if (this.actionPanel)
		{
			this.destroyActionPanel();

			this.entityStorage.getAllEntities()
				.forEach((entity: Entity) => {
					entity.deactivateGroupMode();
				})
			;

			event.stopImmediatePropagation();

			return;
		}

		if (this.searchItems.isRunning())
		{
			this.#stopLinkedMode(this.searchItems.getOperationId(), SearchStopReason.escape);

			event.stopImmediatePropagation();
		}
	}

	isCaretInTextField(target: EventTarget): boolean
	{
		if (!Type.isElementNode(target))
		{
			return false;
		}

		return (target.matches('input, textarea') || target.isContentEditable);
	}

	isFocusInsidePopup(): boolean
	{
		const activeElement = document.activeElement;

		return Boolean(Type.isElementNode(activeElement) && activeElement.closest('.popup-window'));
	}

	onDocumentClick(event: MouseEvent)
	{
		event = event || window.event;

		if (this.searchItems.isRunning() && !this.#isClickInsideLinkedMode(event.target))
		{
			this.#stopLinkedMode(
				this.searchItems.getOperationId(),
				SearchStopReason.outsidePointer,
				event.target,
			);
		}

		if (this.diskManager && !this.diskManager.isClickInside(event))
		{
			this.diskManager.closeAttachmentMenu();
			this.diskManager = null;
		}
	}

	onShowBacklogInput(baseEvent: BaseEvent)
	{
		const backlog: Backlog = baseEvent.getTarget();
		const header: ?BacklogHeader = baseEvent.getData();

		this.showInput(backlog).then(() => {
			if (!Type.isPlainObject(header))
			{
				header.unLockTaskButton();
			}
		});
	}

	onShowSprintInput(baseEvent: BaseEvent)
	{
		const sprint: Sprint = baseEvent.getTarget();
		const focusOrigin = document.documentElement.dataset.inputModality;

		if (sprint.isHideContent())
		{
			sprint.subscribeOnce('toggleVisibilityContent', () => this.showInput(sprint, null, focusOrigin));
			sprint.toggleVisibilityContent(sprint.getContentContainer());
		}
		else
		{
			this.showInput(sprint, null, focusOrigin);
		}
	}

	onOpenAddTaskForm(baseEvent: BaseEvent)
	{
		const header: ?BacklogHeader = baseEvent.getData();

		const path = BX.Uri.addParam(this.pathToTaskCreate.replace('#task_id#', 0), {
			ta_sec: 'scrum',
			ta_sub: 'list',
			ta_el: 'create_button',
		});
		let taskCreationSidePanel = null;
		const resetTaskButton = (sidePanelEvent: BaseEvent) => {
			const sidePanel = sidePanelEvent.getData();
			if (!sidePanel || sidePanel !== taskCreationSidePanel)
			{
				return;
			}

			this.sidePanel.unsubscribe('onLoadSidePanel', resetTaskButton);
			this.sidePanel.unsubscribe('onCloseSidePanel', resetTaskButton);

			if (header && !Type.isPlainObject(header))
			{
				header.unLockTaskButton();
			}
		};

		this.sidePanel.subscribe('onLoadSidePanel', resetTaskButton);
		this.sidePanel.subscribe('onCloseSidePanel', resetTaskButton);

		this.sidePanel.openSidePanelByUrl(path);
		taskCreationSidePanel = this.sidePanel.getTopSidePanel();
	}

	onCreateSprint()
	{
		this.planBuilder.createSprint().catch(() => {});
	}

	onRenderInput(baseEvent: BaseEvent)
	{
		this.deactivateDraggable();

		const input: Input = baseEvent.getTarget();

		const entity = input.getEntity();

		entity.hideBlank();
		entity.hideDropzone();
		entity.hideEmptySearchStub();
	}

	onRemoveInput(baseEvent: BaseEvent)
	{
		this.activateDraggable();

		const input: Input = baseEvent.getTarget();

		const entity = input.getEntity();

		if (!input.isTaskCreated() && entity.isEmpty())
		{
			if (entity.isBacklog())
			{
				if (this.entityStorage.existsAtLeastOneItem())
				{
					if (entity.isExactSearchApplied())
					{
						entity.showEmptySearchStub();
					}
					else
					{
						entity.showDropzone();
					}
				}
				else
				{
					entity.showBlank();
				}
			}
			else
			{
				if (entity.getNumberTasks() > 0 && entity.isExactSearchApplied())
				{
					entity.showEmptySearchStub();
				}
				else
				{
					entity.showDropzone();
				}
			}
		}


		if (this.decomposition)
		{
			this.decomposition.getParentItem().deactivateDecompositionMode();
			this.decomposition = null;
		}

		entity.adjustListItemsWidth();

		this.#restoreFocusLostWithInput(entity);
	}

	#restoreFocusLostWithInput(entity: Entity)
	{
		setTimeout(() => this.#restoreFocusIfLost(entity), 0);
	}

	#restoreFocusAfterDialog(entity: Entity, messageBox: MessageBox)
	{
		messageBox.getPopupWindow().subscribeOnce('onAfterClose', () => {
			setTimeout(() => this.#restoreFocusIfLost(entity), 0);
		});
	}

	#restoreFocusIfLost(entity: Entity)
	{
		if (document.activeElement !== document.body)
		{
			return;
		}

		const fallbackNode = entity.getFocusFallbackNode();

		if (fallbackNode)
		{
			entity.focusProgrammatically(fallbackNode);
		}
	}

	onCreateTaskItem(baseEvent: BaseEvent)
	{
		const input: Input = baseEvent.getTarget();
		const value = baseEvent.getData();
		const epic = input.getEpic();
		const inputNode = input.getNode();

		const entity = input.getEntity();

		const parentItem: ?Item = (this.decomposition ? this.decomposition.getParentItem() : null);
		const wasParentItemLinked = Boolean(parentItem?.isLinkedTask());

		let newItem: Item = null;

		try
		{
			newItem = this.createItem(input);
		}
		catch (error)
		{
			entity.moveFocusOutOf(input.getNode());

			this.#restoreFocusAfterDialog(entity, this.showErrorAlert(error.message));

			input.removeYourself();

			return;
		}

		if (this.decomposition)
		{
			this.pullItem.addIdToSkipUpdating(parentItem.getId());

			newItem.setParentEntity(entity.getId(), entity.getEntityType());
			newItem.setParentTaskId(parentItem.getSourceId());
			newItem.setEpic(parentItem.getEpic().getValue());
			newItem.setTags(parentItem.getTags().getValue());
			newItem.setResponsible(parentItem.getResponsible().getValue());

			if (entity.isBacklog())
			{
				parentItem.setLinkedTask('Y');

				newItem.setLinkedTask('Y');
				newItem.setBorderColor(parentItem.getBorderColor());

				const increment = this.decomposition.getNumberDecompositionsPerformed() * 10;
				newItem.setSort(parentItem.getSort() + increment);

				Dom.insertBefore(newItem.render(), input.getNode());
			}
			else
			{
				newItem.setSubTask('Y');

				const subtaskIncrement = (parentItem.getSubTasksCount() + 1) * 10;
				newItem.setSort(parentItem.getSort() + subtaskIncrement);

				newItem.setParentTaskId(parentItem.getSourceId());
				newItem.setParentTask('N');
			}

			this.decomposition.addNumberDecompositionsPerformed();
		}
		else
		{
			newItem.setEpic(input.getEpic());

			input.setEpic(null);

			newItem.setParentEntity(entity.getId(), entity.getEntityType());

			const firstItemNode = entity.getFirstItemNode(this.input);
			const sortForNewItem = parseFloat(firstItemNode.dataset.sort) / 2;
			newItem.setSort(sortForNewItem);

			newItem.setResponsible(this.defaultResponsible);

			if (entity.isEmpty())
			{
				Dom.insertBefore(newItem.render(), entity.getLoaderNode());
			}
			else
			{
				Dom.insertBefore(newItem.render(), firstItemNode);
			}
		}

		this.pullItem.addTmpIdToSkipAdding(newItem.getId());
		this.pullItem.addTmpIdToSkipSorting(newItem.getId());

		return this.sendRequestToCreateTask(entity, newItem).then((response) => {

			this.fillItemAfterCreation(newItem, response.data);

			if (!newItem.isSubTask())
			{
				entity.adjustNumberTasks(1);
			}

			entity.setItem(newItem);

			this.updateEntityCounters(entity);

			if (this.decomposition && !entity.isBacklog())
			{
				const subTaskInfo = {};
				subTaskInfo[newItem.getSourceId()] = {
					sourceId: newItem.getSourceId(),
					completed: 'N',
					storyPoints: ''
				};

				parentItem.setSubTasksInfo({...parentItem.getSubTasksInfo(), ...subTaskInfo})
				parentItem.setParentTask('Y');

				const subTasks = parentItem.getSubTasks();
				subTasks.addTask(newItem);

				if (!subTasks.isShown())
				{
					entity.appendNodeAfterItem(subTasks.render(), parentItem.getNode());
				}

				parentItem.showSubTasks();
			}

			input.unDisable();
			input.focus();

			entity.adjustListItemsWidth();
			this.planBuilder.adjustSprintListWidth();
		}).catch((response) => {
			newItem.removeYourself();
			this.pullItem.cleanSkipAdd(newItem.getId());
			this.pullItem.cleanSkipSort(newItem.getId());

			parentItem?.setLinkedTask(wasParentItemLinked ? 'Y' : 'N');

			if (input.getNode() === inputNode)
			{
				input.restoreAfterCreationError(value, epic);
			}

			const messageBox = this.requestSender.showErrorAlertBox(response);
			messageBox?.getPopupWindow().subscribeOnce('onAfterClose', () => {
				if (input.getNode() === inputNode && input.hasEntity(entity))
				{
					input.focus();
				}
			});

			entity.adjustListItemsWidth();
			this.planBuilder.adjustSprintListWidth();
		});
	}

	onUpdateItem(baseEvent: BaseEvent)
	{
		const entity = baseEvent.getTarget();
		const updateData = baseEvent.getData();

		this.pullItem.addIdToSkipUpdating(updateData.itemId);

		this.requestSender.updateItem(baseEvent.getData())
			.then(() => {
				const isStoryPointsUpdated = (!Type.isUndefined(updateData.storyPoints));
				if (isStoryPointsUpdated)
				{
					this.updateEntityCounters(entity);
				}
			})
			.catch((response) => {
				this.requestSender.showErrorAlert(response);
			})
		;
	}

	async onGetSubTasks(baseEvent: BaseEvent)
	{
		const sprint: Sprint = baseEvent.getTarget();
		const subTasks: SubTasks = baseEvent.getData();

		sprint.appendNodeAfterItem(subTasks.render(), subTasks.getParentItem().getNode());
		const request = sprint.activateSubTaskLoading(subTasks);
		let responseApplied = false;
		const isCurrent = () => (
			this.entityStorage.findEntityByEntityId(sprint.getId()) === sprint
			&& sprint.isSubTaskLoadingRequestCurrent(request)
		);

		try
		{
			const response = await this.requestSender.getSubTaskItems({
				entityId: sprint.getId(),
				taskId: subTasks.getParentItem().getSourceId(),
			});
			if (!isCurrent())
			{
				return;
			}

			response.data.forEach((itemParams: ItemParams) => {
				const subTaskItem = Item.buildItem(itemParams);
				sprint.setItem(subTaskItem);
				subTasks.addTask(subTaskItem);
			});
			if (subTasks.isEmpty())
			{
				subTasks.reset();
				subTasks.getParentItem().resetSubTasks?.();
			}
			else
			{
				await subTasks.getParentItem().showSubTasks();
				responseApplied = true;
			}
			this.planBuilder.adjustSprintListWidth();
		}
		catch (response)
		{
			if (isCurrent())
			{
				this.requestSender.showErrorAlert(response);
			}
		}
		finally
		{
			sprint.deactivateSubTaskLoading(request, { preserveContainer: responseApplied });
		}
	}

	onChangeTaskResponsible(baseEvent: BaseEvent)
	{
		const item: Item = baseEvent.getData();

		this.pullItem.addIdToSkipUpdating(item.getId());

		this.requestSender.changeTaskResponsible({
			itemId: item.getId(),
			sourceId: item.getSourceId(),
			responsible: item.getResponsible().getValue(),
		}).catch((response) => {
			this.requestSender.showErrorAlert(response);
		});
	}

	onShowResponsibleDialog(baseEvent: BaseEvent)
	{
		this.responsibleDialog = baseEvent.getData();
	}

	onOpenEpicForm(baseEvent: BaseEvent)
	{
		const header: BacklogHeader = baseEvent.getData();

		this.epic.openAddForm().then(() => {
			header.unLockEpicButton();
		});
	}

	onStartSprint(baseEvent: BaseEvent)
	{
		const sprint = baseEvent.getTarget();

		const sprintSidePanel = new SprintSidePanel({
			sidePanel: this.sidePanel,
			groupId: this.groupId,
			views: this.views
		});

		sprintSidePanel.showStartForm(sprint, baseEvent.getData());
	}

	onCompleteSprint(baseEvent: BaseEvent)
	{
		const sprintSidePanel = new SprintSidePanel({
			sidePanel: this.sidePanel,
			groupId: this.groupId,
			views: this.views,
		});

		sprintSidePanel.showCompletionForm(baseEvent.getData());

		sprintSidePanel.subscribe('showTask', (innerBaseEvent: BaseEvent) => {
			const path = BX.Uri.addParam(this.getPathToTask().replace('#task_id#', innerBaseEvent.getData()), {
				ta_sec: 'scrum',
				ta_sub: 'list',
				ta_el: 'title_click',
			});

			this.sidePanel.openSidePanelByUrl(path);
		});
	}

	onRemoveSprint(baseEvent: BaseEvent)
	{
		const sprint: Sprint = baseEvent.getTarget();

		this.pullSprint.addIdToSkipRemoving(sprint.getId());

		this.requestSender.removeSprint({
			sprintId: sprint.getId(),
			sortInfo: this.sprintMover.calculateSprintSort()
		})
		.then(() => {

			if (!sprint.isEmpty())
			{
				[...sprint.getItems().values()]
					.map((item: Item) => {
						sprint.addItemToGroupMode(item);
					})
				;

				this.itemMover.moveToWithGroupMode(sprint, this.entityStorage.getBacklog(), null, false, false);
			}

			this.destroyActionPanel();

			sprint.removeYourself();

			this.entityStorage.removeSprint(sprint.getId());

			this.planBuilder.adjustSprintListWidth();
		})
		.catch((response) => {
			this.pullSprint.cleanSkipRemove(sprint.getId());
			this.requestSender.showErrorAlert(response);
		});
	}

	onChangeSprintName(baseEvent: BaseEvent)
	{
		const sprint: Sprint = baseEvent.getTarget();
		const { sprintId, name, previousName } = baseEvent.getData();
		let state = this.sprintNameRequests.get(sprintId);
		if (!state)
		{
			state = { confirmedName: previousName, promise: null };
			this.sprintNameRequests.set(sprintId, state);
		}

		const sendRequest = () => {
			this.pullSprint.addIdToSkipUpdating(sprintId);
			return this.requestSender.changeSprintName({ sprintId, name });
		};
		const request = (state.promise ? state.promise.then(sendRequest) : sendRequest())
			.then(() => {
				state.confirmedName = name;
			})
			.catch((response) => {
				this.pullSprint.cleanSkipUpdate(sprintId);
				if (state.promise === request && sprint.getName() === name)
				{
					sprint.setName(state.confirmedName);
				}
				this.requestSender.showErrorAlert(response);
			})
			.then(() => {
				if (state.promise === request)
				{
					this.sprintNameRequests.delete(sprintId);
				}
			})
		;
		state.promise = request;

		return request;
	}

	onChangeSprintDeadline(baseEvent: BaseEvent)
	{
		const sprint: Sprint = baseEvent.getTarget();
		const requestData = baseEvent.getData();

		this.pullSprint.addIdToSkipUpdating(requestData.sprintId);
		this.requestSender.changeSprintDeadline(requestData)
			.then((response) => {
				const sprintData = response.data;
				sprint.setDateStartFormatted(sprintData.dateStartFormatted);
				sprint.setDateEndFormatted(sprintData.dateEndFormatted);
				sprint.setDateStart(sprintData.dateStart);
				sprint.setDateEnd(sprintData.dateEnd);
			})
			.catch((response) => {
				this.requestSender.showErrorAlert(response);
			})
		;
	}

	onGetSprintCompletedItems(baseEvent: BaseEvent)
	{
		const sprint = baseEvent.getTarget();
		const listItemsNode = sprint.getListItemsNode();
		const listPosition = Dom.getPosition(listItemsNode);

		Dom.style(sprint.getContentContainer(), 'height', 'auto');

		const loader = new Loader({
			size: 60,
			mode: 'inline',
			color: '#eaeaea',
			offset: {
				left: `${(listPosition.width / 2 - 30)}px`
			}
		});

		loader.show(); // todo promise wtf

		this.requestSender.getSprintCompletedItems({
			sprintId: sprint.getId()
		}).then((response) => {
			loader.hide();
			if (response.data.length > 0)
			{
				response.data.forEach((itemParams: ItemParams) => {
					const item = Item.buildItem(itemParams);
					if (!sprint.getItems().has(item.getId()))
					{
						item.setDisableStatus(sprint.isDisabled());
						if (item.isParentTask())
						{
							item.setToggle(false);
							item.setParentTask(false);
						}

						sprint.appendItemToList(item);
						sprint.setItem(item);
					}
				});
			}
			else
			{
				sprint.showBlank();
			}
			sprint.showContent(sprint.getContentContainer());
		}).catch((response) => {
			loader.hide();
			this.requestSender.showErrorAlert(response);
		});
	}

	onShowSprintBurnDownChart(baseEvent: BaseEvent)
	{
		const sprint = baseEvent.getTarget();

		const sprintSidePanel = new SprintSidePanel({
			sidePanel: this.sidePanel,
			groupId: this.groupId,
			views: this.views,
			pathToBurnDown: this.pathToBurnDown
		});

		sprintSidePanel.showBurnDownChart(sprint);
	}

	onOpenSprintAddMenu(baseEvent: BaseEvent)
	{
		const entity = baseEvent.getTarget();
		const button = baseEvent.getData().getNode();

		if (this.sprintAddMenu)
		{
			this.sprintAddMenu.getPopupWindow().destroy();
			this.sprintAddMenu = null;

			return;
		}

		const buttonRect = button.getBoundingClientRect();

		this.sprintAddMenu = new Menu({
			id: 'tasks-scrum-sprint-add-menu',
			bindElement: button,
			ariaLabel: Loc.getMessage('TASKS_SCRUM_SPRINT_HEADER_INFO_ADD_BUTTON'),
			closeByEsc : true,
			focusTrap: true,
			angle: {
				position: 'top',
				offset: 78
			},
			offsetLeft: buttonRect.width - 67
		});

		this.sprintAddMenu.addMenuItem({
			text: Loc.getMessage('TASKS_SCRUM_BACKLOG_SPRINT_FIRST_ADD'),
			onclick: (event, menuItem) => {
				menuItem.getMenuWindow().close();
				this.onShowSprintInput((new BaseEvent()).setTarget(entity));
			}
		});
		this.sprintAddMenu.addMenuItem({
			text: Loc.getMessage('TASKS_SCRUM_BACKLOG_SPRINT_SECOND_ADD'),
			onclick: (event, menuItem) => {
				this.planBuilder.createSprint().catch(() => {});
				menuItem.getMenuWindow().close();
			}
		});

		this.sprintAddMenu.getPopupWindow().subscribe('onClose', () => {
			this.sprintAddMenu.getPopupWindow().destroy();
			this.sprintAddMenu = null;
		});
		this.sprintAddMenu.getPopupWindow().subscribe('onShow', () => {
			const angle = this.sprintAddMenu.getMenuContainer().querySelector('.popup-window-angly');
			Dom.style(angle, 'pointerEvents', 'none');
		});

		this.sprintAddMenu.show();
	}

	onShowTask(baseEvent: BaseEvent, element = 'title_click')
	{
		const item = baseEvent.getData();

		const path = BX.Uri.addParam(this.getPathToTask().replace('#task_id#', item.getSourceId()), {
			ta_sec: 'scrum',
			ta_sub: 'list',
			ta_el: element,
		});

		this.sidePanel.openSidePanelByUrl(path);
	}

	onDestroyActionPanel(baseEvent: BaseEvent)
	{
		const item = baseEvent.getData();

		this.destroyActionPanel();

		(this.entityStorage.findEntityByItemId(item.getId())).deactivateGroupMode();
	}

	onTagsSearchOpen(baseEvent: BaseEvent)
	{
		this.tagSearcher.showTagsSearchDialog(this.input, baseEvent.getData());
	}

	onTagsSearchClose()
	{
		this.tagSearcher.closeTagsSearchDialog();
	}

	onFilterByTag(baseEvent: BaseEvent)
	{
		const tag = baseEvent.getData();
		const currentValue = this.filter.getValueFromField({name: 'TAG', value: ''});
		const newValue = (String(tag) === String(currentValue) ? [] : [String(tag)]);

		this.filter.setValuesToField([
			{
				name: 'TAG',
				value: newValue,
			},
			{
				name: 'TAG_label',
				value: newValue,
			},
		]);
		this.filter.scrollToSearchContainer();
	}

	onEpicSearchOpen(baseEvent: BaseEvent)
	{
		this.tagSearcher.showEpicSearchDialog(this.input, baseEvent.getData());
	}

	onEpicSearchClose()
	{
		this.tagSearcher.closeEpicSearchDialog();
	}

	onFilterByEpic(baseEvent: BaseEvent)
	{
		const epicId = baseEvent.getData();
		const currentValue = this.filter.getValueFromField({name: 'EPIC', value: ''});

		if (String(epicId) === String(currentValue))
		{
			this.filter.setValueToField({name: 'EPIC', value: ''});
		}
		else
		{
			this.filter.setValueToField({name: 'EPIC', value: String(epicId)});
		}

		this.filter.scrollToSearchContainer();
	}

	onChangeShortView(baseEvent: BaseEvent)
	{
		const isShortView = baseEvent.getData();

		this.changeShortView(isShortView);
	}

	onToggleActionPanel(baseEvent: BaseEvent)
	{
		const item = baseEvent.getData();
		const entity = baseEvent.getTarget();

		if (this.actionPanel)
		{
			const repeatedClick = (this.actionPanel.getItem().getId() === item.getId());

			this.destroyActionPanel();

			if (repeatedClick || entity.hasItemInGroupMode(item))
			{
				this.deactivateGroupMode(entity, item);

				return;
			}
		}

		this.activateGroupMode(entity, item);

		this.showActionPanel(entity, item);

		if (this.searchItems.isActive())
		{
			this.searchItems.updateCurrentIndexByItem(item);
		}
	}

	onShowLinked(baseEvent: BaseEvent)
	{
		const baseItem = baseEvent.getData();
		const trigger = this.#resolveLinkedTrigger(baseItem);

		if (this.searchItems.isRunning())
		{
			this.#stopLinkedMode(this.searchItems.getOperationId(), SearchStopReason.triggerToggle, trigger);

			return;
		}

		this.destroyActionPanel();

		const containerPosition = Dom.getPosition(this.planBuilder.getScrumContainer());

		window.scrollTo({ top: containerPosition.top, behavior: 'smooth' });

		this.#releaseCurrentLinkedOperation()?.hide();

		const operationId = this.searchItems.begin(baseItem, trigger);

		const loader = new Loader({
			target: this.planBuilder.getScrumContainer(),
			offset: {
				top: `${containerPosition.top / 2}px`
			}
		});

		loader.show();

		this.linkedOperation = { id: operationId, loader };

		this.searchItems.deactivateGroupMode();
		this.searchItems.fadeOutAll();

		this.requestSender.showLinkedTasks({
			taskId: baseItem.getSourceId(),
		})
			.then((response: ShowLinkedTasksResponse) => {
				this.#onLinkedTasksLoaded(operationId, loader, baseItem, response);
			})
			.catch((response) => {
				this.#onLinkedTasksFailed(operationId, loader, response);
			})
		;
	}

	#onLinkedTasksLoaded(
		operationId: number,
		loader: Loader,
		baseItem: Item,
		response: ShowLinkedTasksResponse,
	)
	{
		if (!this.searchItems.isCurrentOperation(operationId))
		{
			loader.hide();

			return;
		}

		this.#releaseLinkedOperation(operationId);

		const itemsData: Array<ItemParams> = response.data;

		const items = new Set();
		const itemIds = [];
		itemsData.forEach((itemParams: ItemParams) => {
			const item = Item.buildItem(itemParams);
			const entity = this.entityStorage.findEntityByEntityId(item.getEntityId());
			if (entity)
			{
				if (!entity.isCompleted() && !entity.hasItem(item))
				{
					item.setShortView(entity.getShortView());
					entity.appendItemToList(item);
					entity.setItem(item);
				}

				items.add(item);
				itemIds.push(item.getId());
			}
		});

		this.itemDesigner.updateBorderColor(items);

		// the owner of the list resolves it against the plan and decides whether it is empty
		if (!this.searchItems.start(operationId, baseItem, itemIds))
		{
			this.searchItems.stop(SearchStopReason.empty);
		}

		loader.hide();
	}

	#onLinkedTasksFailed(operationId: number, loader: Loader, response)
	{
		if (!this.searchItems.isCurrentOperation(operationId))
		{
			loader.hide();

			return;
		}

		this.#releaseLinkedOperation(operationId);

		loader.hide();

		const messageBox = this.requestSender.showErrorAlertBox(response);
		const restoreFocus = this.searchItems.stop(SearchStopReason.error, { deferFocus: true });

		if (messageBox)
		{
			messageBox.getPopupWindow().subscribeOnce('onAfterClose', () => setTimeout(restoreFocus, 0));
		}
		else
		{
			restoreFocus();
		}
	}

	// The loader of the running operation stands inside the Scrum container while the answer is on its
	// way, so a click on it belongs to the mode and must not invalidate the operation it serves.
	#isClickInsideLinkedMode(target: EventTarget): boolean
	{
		if (this.searchItems.isClickInside(target))
		{
			return true;
		}

		const loaderNode = this.linkedOperation?.loader.layout;

		return Boolean(loaderNode && Type.isElementNode(target) && loaderNode.contains(target));
	}

	#stopLinkedMode(operationId: ?number, reason: string, focusTarget: ?HTMLElement = null)
	{
		if (!this.searchItems.isCurrentOperation(operationId))
		{
			return;
		}

		this.#releaseLinkedOperation(operationId)?.hide();

		this.searchItems.stop(reason, { focusTarget });
	}

	#releaseLinkedOperation(operationId: ?number): ?Loader
	{
		const isMatchingPair = (this.linkedOperation && this.linkedOperation.id === operationId);

		return (isMatchingPair ? this.#releaseCurrentLinkedOperation() : null);
	}

	#releaseCurrentLinkedOperation(): ?Loader
	{
		const loader = (this.linkedOperation ? this.linkedOperation.loader : null);

		this.linkedOperation = null;

		return loader;
	}

	#resolveLinkedTrigger(baseItem: Item): ?HTMLElement
	{
		return baseItem.getNode()?.querySelector(LINKED_TASK_TRIGGER_SELECTOR);
	}

	onActionPanelScroll()
	{
		this.onItemPositionChanged();

		if (this.diskManager)
		{
			this.diskManager.closeAttachmentMenu();
			this.diskManager = null;
		}

		if (this.itemMover.hasActionPanelDialog() && !this.isFocusInsidePopup())
		{
			this.itemMover.closeActionPanelDialogs();
		}

		if (this.tagSearcher.hasActionPanelDialog() && !this.isFocusInsidePopup())
		{
			this.tagSearcher.closeActionPanelDialogs();
		}

		if (this.responsibleDialog && this.responsibleDialog.isOpen())
		{
			this.responsibleDialog.hide();
		}
	}

	onItemPositionChanged()
	{
		if (this.actionPanel)
		{
			this.actionPanel.calculatePanelTopPosition();
		}
	}

	onShowBlank(baseEvent: BaseEvent)
	{
		const backlog: Backlog = baseEvent.getTarget();

		setTimeout(() => {
			if (!backlog.isEmpty())
			{
				return;
			}
			if (this.entityStorage.existsAtLeastOneItem())
			{
				if (backlog.isExactSearchApplied())
				{
					backlog.showEmptySearchStub();
				}
				else
				{
					backlog.showDropzone();
				}
			}
			else
			{
				backlog.showBlank();
			}
		}, 200);
	}

	onDeactivateGroupMode(baseEvent: BaseEvent)
	{
		this.destroyActionPanel();
	}

	onShowDropZone(baseEvent: BaseEvent)
	{
		const sprint: Sprint = baseEvent.getTarget();

		setTimeout(() => {
			if (!sprint.isEmpty())
			{
				return;
			}
			if (sprint.getNumberTasks() > 0 && sprint.isExactSearchApplied())
			{
				sprint.showEmptySearchStub();
			}
			else
			{
				sprint.showDropzone();
			}
		}, 200);
	}

	onToggleVisibilityContent(baseEvent: BaseEvent)
	{
		const sprint: Sprint = baseEvent.getTarget();

		this.planBuilder.adjustSprintListWidth();

		if (!sprint.isCompleted())
		{
			this.requestSender.saveSprintVisibility({
				sprintId: sprint.getId(),
				isHidden: sprint.isHideContent() ? 'Y' : 'N'
			});
		}
	}

	showInput(
		entity: Entity,
		bindNode: ?HTMLElement = null,
		focusOrigin: ?string = document.documentElement.dataset.inputModality,
	): Promise
	{
		return new Promise((resolve) => {
			if (this.input.isExists())
			{
				if (this.input.getInputNode().disabled)
				{
					resolve();

					return;
				}

				this.input.submit();

				if (this.input.hasEntity(entity))
				{
					resolve();
				}
				else if (!this.input.isExists())
				{
					this.renderInput(entity, bindNode, focusOrigin);

					resolve();
				}
				else
				{
					this.input.subscribeOnce('unDisable', () => {
						if (this.input.isTaskCreated())
						{
							this.input.getEntity()?.moveFocusOutOf(this.input.getNode());

							this.input.removeYourself();

							this.renderInput(entity, bindNode, focusOrigin);
						}

						resolve();
					});
				}
			}
			else
			{
				this.renderInput(entity, bindNode, focusOrigin);

				resolve();
			}
		});
	}

	renderInput(entity: Entity, bindNode: ?HTMLElement, focusOrigin: ?string)
	{
		this.input.setEntity(entity);
		this.input.setFocusOrigin(focusOrigin);

		if (Type.isElementNode(bindNode))
		{
			this.input.setBindNode(bindNode);

			Dom.insertAfter(this.input.render(), bindNode);
		}
		else
		{
			this.input.cleanBindNode();

			if (entity.isEmpty())
			{
				Dom.insertBefore(this.input.render(), entity.getLoaderNode());
			}
			else
			{
				Dom.insertBefore(this.input.render(), entity.getFirstItemNode(this.input));
			}
		}

		entity.adjustListItemsWidth();

		const inputNode = this.input.getInputNode();
		requestAnimationFrame(() => {
			if (
				this.input.isExists()
				&& inputNode.isConnected
				&& this.input.getInputNode() === inputNode
			)
			{
				this.input.focus();
			}
		});

		this.scrollToInput();

		sendData({
			tool: 'tasks',
			category: 'task_operations',
			type: 'quick_task',
			event: 'click_create',
			c_section: 'scrum',
			c_element: 'quick_button',
		});
	}

	scrollToInput()
	{
		const entity: Entity = this.input.getEntity();

		if (entity.isBacklog())
		{
			const scrollContainer = entity.getListItemsNode();

			const topPosition = Dom.getRelativePosition(this.input.getInputNode(), scrollContainer).top;

			scrollContainer.scrollTo({
				top: scrollContainer.scrollTop + topPosition - 100,
				behavior: 'smooth'
			});
		}
		else
		{
			const sprintsContainer = this.planBuilder.getSprintsContainer()

			const topPosition = Dom.getRelativePosition(this.input.getInputNode(), sprintsContainer).top;

			sprintsContainer.scrollTo({
				top: sprintsContainer.scrollTop + topPosition - 100,
				behavior: 'smooth'
			});
		}
	}

	showActionPanel(entity: Entity, item: Item)
	{
		const stopSearch = () => {
			if (this.searchItems.isRunning())
			{
				this.#stopLinkedMode(this.searchItems.getOperationId(), SearchStopReason.contextMutation);
			}
		}

		const isMultipleAction = (entity.getGroupModeItems().size > 1);

		//todo maybe will cool move list actions to item scope
		this.actionPanel = new ActionPanel({
			entity,
			item,
			itemList: {
				task: {
					activity: true,
					disable: isMultipleAction,
					callback: () => {
						this.onShowTask(
							new BaseEvent({
								data: item,
							}),
							'context_menu',
						);
						this.destroyActionPanel();
						entity.deactivateGroupMode();
					},
				},
				attachment: {
					activity: true,
					disable : !item.isEditAllowed(),
					callback: (event) => {
						if (this.diskManager)
						{
							this.diskManager.closeAttachmentMenu();
							this.diskManager = null;

							return;
						}
						const groupItems = entity.getGroupModeItems();
						this.diskManager = new DiskManager({
							targetElement: event.currentTarget
						});
						this.diskManager.subscribe('onFinish', (baseEvent) => {
							this.attachFilesToTask(entity, groupItems, baseEvent.getData());
						});
						this.diskManager.subscribe(
							ActionPanelDialogStateEvent,
							this.onActionPanelDialogStateChange.bind(this),
						);
						this.diskManager.showAttachmentMenu(
							event.currentTarget,
							this.actionPanelDialogLifecycle.beginLifecycle(
								this.diskManager,
								'attachment',
								this.actionPanel,
							),
						);
						this.actionPanel.subscribe('onDestroy', () => {
							if (this.diskManager)
							{
								this.diskManager.closeAttachmentMenu();
								this.diskManager = null;
							}
						});
					},
				},
				dod: {
					activity: true,
					disable : isMultipleAction,
					callback: () => {
						this.showDod(item);
						this.destroyActionPanel();
						entity.deactivateGroupMode();
					},
				},
				move: {
					activity: true,
					disable : (!item.isMovable()),
					callback: (event) => {
						this.moveItem(item, event.currentTarget);
						stopSearch();
					},
				},
				sprint: {
					activity: true,
					disable : false,
					multiple : (this.entityStorage.getSprintsAvailableForFilling(entity).size > 1),
					callback: (event) => {
						this.moveToSprint(entity, item, event.currentTarget)
							.then((moveStarted: boolean) => this.onMoveCommandFinished(moveStarted))
							.catch(() => this.onMoveCommandFailed())
						;
						stopSearch();
					},
				},
				backlog: {
					activity: true,
					disable : (item.getEntityType() !== 'sprint'),
					callback: (event) => {
						this.moveToBacklog(entity, item, event.currentTarget)
							.then((moveStarted: boolean) => this.onMoveCommandFinished(moveStarted))
							.catch(() => this.onMoveCommandFailed())
						;
						stopSearch();
					},
				},
				tags: {
					activity: true,
					disable : !item.isEditAllowed(),
					callback: (event) => {
						if (this.tagSearcher.hasActionPanelDialog())
						{
							this.tagSearcher.closeActionPanelDialogs();

							return;
						}
						this.showTagSearcher(entity, item, event.currentTarget);
					},
				},
				epic: {
					activity: true,
					disable : !item.isEditAllowed(),
					callback: (event) => {
						if (this.tagSearcher.hasActionPanelDialog())
						{
							this.tagSearcher.closeActionPanelDialogs();

							return;
						}
						this.showEpicSearcher(entity, item, event.currentTarget);
					},
				},
				decomposition: {
					activity: true,
					// only the backlog decomposition writes into the parent task, a subtask of a sprint needs read access
					disable : (isMultipleAction || (entity.isBacklog() && !item.isEditAllowed())),
					callback: () => {
						if (entity.isBacklog())
						{
							this.startBacklogDecomposition(entity, item);
						}
						else
						{
							this.startSprintDecomposition(entity, item);
						}
						this.destroyActionPanel();
						entity.deactivateGroupMode();
						stopSearch();
					},
				},
				remove: {
					activity: true,
					disable : (!item.isRemoveAllowed()),
					callback: () => {
						const confirmBox = MessageBox.create({
							message: Loc.getMessage('TASKS_SCRUM_CONFIRM_TEXT_REMOVE_TASKS'),
							okCaption: Loc.getMessage('TASKS_SCRUM_BUTTON_TEXT_REMOVE'),
							buttons: MessageBoxButtons.OK_CANCEL,
							popupOptions: {
								closeByEsc: true,
								// confirm() of ui.dialogs.messagebox leaves the window nameless and takes no popup
								// options of its own, so the name of the window and its focus are set here: the
								// question is what the window is about, and the cancel button is where a removal
								// dialog is safe to open on
								ariaLabel: Loc.getMessage('TASKS_SCRUM_CONFIRM_TEXT_REMOVE_TASKS'),
								focusTrap: {
									initialFocus: [
										() => confirmBox?.getPopupWindow()
											.getButton(MessageBoxButtons.CANCEL)
											?.getContainer()
										,
										'container',
									],
								},
							},
							onOk: (messageBox) => {
								messageBox.close();
								this.removeGroupItems(entity).then(() => {
									entity.getGroupModeItems().forEach((groupModeItem: Item) => {
										if (!groupModeItem.isSubTask())
										{
											entity.adjustNumberTasks(-1);
										}
										entity.removeItem(groupModeItem);
										this.deactivateGroupMode(entity, groupModeItem);
										groupModeItem.removeYourself();

										sendData({
											tool: 'tasks',
											category: 'task_operations',
											type: 'task',
											event: 'task_delete',
											c_section: 'scrum',
											c_element: 'context_menu',
											p1: `taskId_${groupModeItem.getSourceId()}`,
										});
									});
									this.updateEntityCounters(entity);
								});
							},
						});

						confirmBox.show();

						this.#restoreFocusAfterDialog(entity, confirmBox);

						this.destroyActionPanel();
						stopSearch();
					},
				},
			}
		});

		this.actionPanel.subscribe('unSelect', () => {
			this.destroyActionPanel();
			entity.deactivateGroupMode();
		});

		this.actionPanel.show();

		this.actionPanelAnnouncements.show(
			entity,
			this.actionPanel,
			entity.getGroupModeItems().size,
		);

		if (item.isActionPanelRequestedByKeyboard())
		{
			this.actionPanel.setInitialFocus();
		}
	}

	activateDraggable()
	{
		this.entityStorage.getAllItems().forEach((item: Item) => item.setDisableStatus(false));
	}

	deactivateDraggable()
	{
		this.entityStorage.getAllItems().forEach((item: Item) => item.setDisableStatus(true));
	}

	activateGroupMode(entity: Entity, item?: Item)
	{
		if (item)
		{
			entity.addItemToGroupMode(item);
		}

		if (entity.isGroupMode())
		{
			return;
		}

		entity.activateGroupMode();

		if (entity.getId() !== this.entityStorage.getBacklog().getId())
		{
			this.entityStorage.getBacklog().deactivateGroupMode();
		}
		this.entityStorage.getSprints().forEach((sprint) => {
			if (entity.getId() !== sprint.getId())
			{
				sprint.deactivateGroupMode();
			}
		});
	}

	deactivateGroupMode(entity: Entity, item?: Item)
	{
		if (item)
		{
			entity.removeItemFromGroupMode(item);
		}

		if (!entity.isGroupMode())
		{
			return;
		}

		const groupModeItems = entity.getGroupModeItems();
		if (groupModeItems.size === 0)
		{
			entity.deactivateGroupMode();
		}
		else
		{
			this.showActionPanel(entity, Array.from(groupModeItems.values()).pop());
		}
	}

	createItem(input: Input): Item
	{
		const epic = input.getEpic();

		const value = input.getInputNode().value.trim();

		const valueWithoutEpic =
			epic
				? value.replace(new RegExp('@' + Tool.escapeRegex(epic.name) + '$', 'g'), '')
				: value
		;

		const item = Item.buildItem({
			id: '',
			name: valueWithoutEpic,
			groupId: this.getCurrentGroupId(),
			pathToTask: this.pathToTask
		});

		item.setShortView(this.isShortView);

		return item;
	}

	sendRequestToCreateTask(entity: Entity, item: Item): Promise
	{
		const requestData = {
			'tmpId': item.getId(),
			'name': item.getName().getValue(),
			'entityId': item.getEntityId(),
			'entityType': entity.getEntityType(),
			'epicId': item.getEpic().getValue().id,
			'sort': item.getSort(),
			'storyPoints': item.getStoryPoints().getValue().getPoints(),
			'parentTaskId': item.getParentTaskId(),
			'responsible': item.getResponsible().getValue(),
			'info': item.getInfo(),
		};
		return this.requestSender.createTask(requestData);
	}

	fillItemAfterCreation(item: Item, responseData: Object): Item
	{
		item.setId(responseData.id);
		item.setEpic(responseData.epic);
		item.setTags(responseData.tags);
		item.setResponsible(responseData.responsible);
		item.setSourceId(responseData.sourceId);
		item.setAllowedActions(responseData.allowedActions);

		item.setName(item.getName().getValue());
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

	cancelGroupActions()
	{
		const focusInsideDialog = this.itemMover.hasFocusInsideActionPanelDialog();

		this.itemMover.cancelPendingOperation();

		this.destroyActionPanel(focusInsideDialog);

		this.entityStorage.getAllEntities()
			.forEach((entity: Entity) => {
				entity.deactivateGroupMode();
			})
		;
	}

	destroyActionPanel(returnFocus: boolean = false)
	{
		if (this.actionPanel)
		{
			const focusTarget = (
				returnFocus || this.actionPanel.hasFocusInside()
					? this.getActionPanelFocusTarget(this.actionPanel.getItem())
					: null
			);

			this.actionPanelDialogLifecycle.releasePanel(this.actionPanel);
			this.actionPanelAnnouncements.panelDestroyed(this.actionPanel);

			this.actionPanel.destroy();

			if (focusTarget)
			{
				focusTarget.focus({ preventScroll: true });
			}
		}

		this.actionPanel = null;
	}

	onActionPanelDialogStateChange(baseEvent: BaseEvent)
	{
		const transition = this.actionPanelDialogLifecycle.applyState(baseEvent);

		if (isSurfaceReleasedBy(transition, 'attachment', this.diskManager))
		{
			this.diskManager = null;
		}
	}

	getItemNode(item: Item): ?HTMLElement
	{
		const itemId = CSS.escape(String(item.getId()));

		return this.planBuilder.getScrumContainer().querySelector(`.tasks-scrum__item[data-id="${itemId}"]`);
	}

	getActionPanelFocusTarget(item: Item): ?HTMLElement
	{
		const itemNode = this.getItemNode(item);

		if (itemNode)
		{
			return itemNode;
		}

		const entity = this.entityStorage.findEntityByEntityId(item.getEntityId());

		return (entity ? entity.getListItemsNode() : null);
	}

	getActionPanel(): ?ActionPanel
	{
		return this.actionPanel;
	}

	attachFilesToTask(entity: Entity, groupItems: Map<number, Item>, attachedIds: Array<string>)
	{
		if (attachedIds.length === 0)
		{
			return;
		}

		const itemIds = [];

		groupItems.forEach((item: Item) => {
			this.pullItem.addIdToSkipUpdating(item.getId());

			itemIds.push(item.getId());
		});

		this.requestSender.attachFilesToTask({
			itemIds: itemIds,
			attachedIds: attachedIds,
		})
			.then((response) => {
				groupItems.forEach((item: Item) => {
					item.setFiles(response.data.attachedFilesCount[item.getId()]);
				});
				this.destroyActionPanel();
				entity.deactivateGroupMode();
			})
			.catch((response) => {
				this.requestSender.showErrorAlert(response);
			})
		;
	}

	showDod(item: Item)
	{
		this.sidePanel.showByExtension('Dod', {
			view: 'list',
			groupId: this.groupId,
			taskId: item.getSourceId(),
			skipNotifications: true
		});
	}

	moveItem(item: Item, bindButton: HTMLElement)
	{
		this.itemMover.moveItem(item, bindButton);
	}

	moveToSprint(entityFrom: Entity, item: Item, bindButton: HTMLElement): Promise
	{
		return this.itemMover.moveToAnotherEntity(entityFrom, item, null, bindButton);
	}

	moveToBacklog(sprint: Sprint, item: Item, bindButton: HTMLElement): Promise
	{
		return this.itemMover.moveToAnotherEntity(sprint, item, this.entityStorage.getBacklog(), bindButton);
	}

	onMoveCommandFinished(moveStarted: boolean)
	{
		if (moveStarted)
		{
			this.destroyActionPanel();
		}
	}

	onMoveCommandFailed()
	{
		this.destroyActionPanel();

		this.itemMover.announce(Loc.getMessage('TASKS_SCRUM_A11Y_MOVE_FAILED'), 'assertive');
	}

	showTagSearcher(entity: Entity, item: Item, bindButton: HTMLElement)
	{
		const lifecycleId = this.tagSearcher.canShowTagsDialog()
			? this.actionPanelDialogLifecycle.beginLifecycle(this.tagSearcher, 'tags', this.actionPanel)
			: null
		;

		// the group action belongs to the selection its dialog was opened on: a response outliving that
		// dialog still reaches those tasks, a response of an already replaced dialog reaches none
		this.tagGroupActions.register(lifecycleId, {
			entity,
			items: Array.from(entity.getGroupModeItems().values()),
		});

		this.tagSearcher.showTagsDialog(item, bindButton, lifecycleId);
	}

	onAttachTagToTask(baseEvent: BaseEvent)
	{
		const {tag, lifecycleId} = baseEvent.getData();
		const targetItems = this.tagGroupActions.getTargetItems(lifecycleId);

		if (targetItems.length === 0)
		{
			return;
		}

		const itemIds = [];
		targetItems.forEach((targetItem: Item) => {
			this.pullItem.addIdToSkipUpdating(targetItem.getId());
			itemIds.push(targetItem.getId());
		});

		this.requestSender.updateTaskTags({
			itemIds: itemIds,
			tag: tag
		}).then(() => {
			targetItems.forEach((targetItem: Item) => {
				const currentTags = targetItem.getTags().getValue();
				if (!currentTags.includes(tag))
				{
					currentTags.push(tag);
				}
				targetItem.setTags(currentTags);
			});

			this.tagSearcher.announce(getTagAddedAnnouncement(tag, itemIds.length));
		}).catch((response) => {
			this.requestSender.showErrorAlert(response);

			this.tagSearcher.announce(
				Loc.getMessage('TASKS_SCRUM_A11Y_TAG_UPDATE_FAILED'),
				'assertive',
			);
		});
	}

	onDeAttachTagToTask(baseEvent: BaseEvent)
	{
		const {tag, lifecycleId} = baseEvent.getData();
		const targetItems = this.tagGroupActions.getTargetItems(lifecycleId);

		if (targetItems.length === 0)
		{
			return;
		}

		const itemIds = [];
		targetItems.forEach((targetItem: Item) => {
			this.pullItem.addIdToSkipUpdating(targetItem.getId());
			itemIds.push(targetItem.getId());
		});

		this.requestSender.removeTaskTags({
			itemIds: itemIds,
			tag: tag
		}).then(() => {
			targetItems.forEach((targetItem: Item) => {
				const currentTags = targetItem.getTags().getValue();
				const tagIndex = currentTags.indexOf(tag);
				if (tagIndex !== -1)
				{
					currentTags.splice(tagIndex, 1);
				}
				targetItem.setTags(currentTags);
			});

			this.tagSearcher.announce(getTagRemovedAnnouncement(tag, itemIds.length));
		}).catch((response) => {
			this.requestSender.showErrorAlert(response);

			this.tagSearcher.announce(
				Loc.getMessage('TASKS_SCRUM_A11Y_TAG_UPDATE_FAILED'),
				'assertive',
			);
		});
	}

	onHideTagDialog(baseEvent: BaseEvent)
	{
		const {focusWasInsideDialog, lifecycleId} = baseEvent.getData();

		// only the operation the panel currently belongs to closes it: a late close of an already
		// replaced dialog leaves the current one alone
		const groupAction = this.tagGroupActions.findCurrent(lifecycleId);

		if (!groupAction || this.tagSearcher.isEpicDialogShown())
		{
			return;
		}

		this.destroyActionPanel(focusWasInsideDialog);
		groupAction.entity.deactivateGroupMode();
	}

	showEpicSearcher(entity: Entity, item: Item, bindButton: HTMLElement)
	{
		const lifecycleId = this.actionPanelDialogLifecycle.beginLifecycle(
			this.tagSearcher,
			'epic',
			this.actionPanel,
		);

		// the group action belongs to the selection its dialog was opened on: a response outliving that
		// dialog still reaches those tasks, a response of an already replaced dialog reaches none
		this.epicGroupActions.register(lifecycleId, {
			entity,
			items: Array.from(entity.getGroupModeItems().values()),
		});

		this.tagSearcher.showEpicDialog(item, bindButton, lifecycleId);
	}

	onUpdateItemEpic(baseEvent: BaseEvent)
	{
		const eventData = baseEvent.getData();
		const epic: ?EpicType = eventData.epic;
		const targetItems = this.epicGroupActions.getTargetItems(eventData.lifecycleId);

		if (targetItems.length === 0)
		{
			return;
		}

		return updateItemEpics({
			epic,
			targetItems,
			groupId: this.groupId,
			requestSender: this.requestSender,
			pullItem: this.pullItem,
			itemEpicUpdateRequestIds: this.itemEpicUpdateRequestIds,
			onSuccess: () => {
				this.tagSearcher.announce(
					epic
						? getEpicSetAnnouncement(epic.name, targetItems.length)
						: getEpicClearedAnnouncement(targetItems.length)
				);
			},
			onError: () => {
				this.tagSearcher.announce(
					Loc.getMessage('TASKS_SCRUM_A11Y_EPIC_UPDATE_FAILED'),
					'assertive',
				);
			},
		});
	}

	onHideEpicDialog(baseEvent: BaseEvent)
	{
		const {focusWasInsideDialog, lifecycleId} = baseEvent.getData();

		// only the operation the panel currently belongs to closes it: a late close of an already
		// replaced dialog leaves the current one alone
		const groupAction = this.epicGroupActions.findCurrent(lifecycleId);

		if (!groupAction)
		{
			return;
		}

		this.destroyActionPanel(focusWasInsideDialog);
		groupAction.entity.deactivateGroupMode();
	}

	removeGroupItems(entity: Entity): Promise
	{
		const itemIds = [];

		entity.getGroupModeItems().forEach((groupModeItem: Item) => {

			itemIds.push(groupModeItem.getId());

			this.pullItem.addIdToSkipRemoving(groupModeItem.getId());
		});

		return this.requestSender.removeItems({
			itemIds,
		}).catch((response) => {
			this.requestSender.showErrorAlert(response);
		});
	}

	startBacklogDecomposition(entity: Entity, parentItem: Item)
	{
		this.decomposition = new Decomposition({
			parentItem: parentItem
		});

		if (!parentItem.isLinkedTask())
		{
			this.itemDesigner.getRandomColorForItemBorder()
				.then((randomColor: string) => {
					parentItem.setBorderColor(randomColor);
				})
			;
		}

		this.showInput(entity, parentItem.getNode());
	}

	startSprintDecomposition(entity: Entity, parentItem: Item)
	{
		this.decomposition = new Decomposition({
			parentItem: parentItem
		});

		parentItem.activateDecompositionMode();

		const renderInputAfterSubTasks = (subTasks: SubTasks) => {
			if (!subTasks.isShown())
			{
				entity.appendNodeAfterItem(subTasks.render(), parentItem.getNode());
			}
			parentItem.showSubTasks();

			this.showInput(entity, subTasks.getNode());
		}

		if (parentItem.isParentTask())
		{
			const subTasks = parentItem.getSubTasks();

			if (subTasks.isEmpty())
			{
				this.requestSender.getSubTaskItems({
					entityId: entity.getId(),
					taskId: parentItem.getSourceId()
				})
					.then((response) => {
						response.data.forEach((itemParams: ItemParams) => {
							const subTaskItem = Item.buildItem(itemParams);
							entity.setItem(subTaskItem);
							subTasks.addTask(subTaskItem);
						});
						renderInputAfterSubTasks(subTasks);
					})
					.catch((response) => {
						this.requestSender.showErrorAlert(response);
					})
				;
			}
			else
			{
				renderInputAfterSubTasks(subTasks);
			}
		}
		else
		{
			this.showInput(entity, parentItem.getNode());
		}
	}
}
