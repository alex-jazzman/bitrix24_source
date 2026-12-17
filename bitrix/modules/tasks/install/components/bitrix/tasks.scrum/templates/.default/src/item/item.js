import {Type, Dom, Event, Loc, Tag, Text} from 'main.core';
import {BaseEvent, EventEmitter} from 'main.core.events';
import {Dialog} from 'ui.entity-selector';
import {Toggle} from './task/toggle';
import {Name} from './task/name';
import {Checklist} from './task/checklist';
import {Files} from './task/files';
import {Comments, TaskCounter} from './task/comments';
import {Epic, EpicType} from './task/epic';
import {Tags} from './task/tags';
import {Responsible, ResponsibleType} from './task/responsible';
import {StoryPoints} from './task/story.points';
import {SubTasks} from './task/sub.tasks';

import 'main.polyfill.intersectionobserver';

import '../css/item.css';

type AllowedActions = {
	task_edit: boolean,
	task_remove: boolean
}

type ItemInfo = {
	color?: string,
	borderColor?: string
}
type SubTaskInfo = {
	sourceId: number,
	completed: 'Y' | 'N',
	storyPoints: string
}

type SubTasksInfo = {
	[sourceId: number]: SubTaskInfo
}

export type ItemParams = {
	id: number | string,
	tmpId: string,
	name: string,
	groupId: number,
	checkListComplete: number,
	checkListAll: number,
	attachedFilesCount: number,
	taskCounter: TaskCounter,
	epic?: EpicType,
	tags?: Array<string>,
	responsible?: ResponsibleType,
	storyPoints?: string,
	entityId?: number,
	entityType?: string,
	parentId?: number,
	sourceId?: number,
	completed?: 'Y' | 'N',
	sort?: number,
	allowedActions?: AllowedActions,
	info?: ItemInfo,
	isParentTask?: 'Y' | 'N',
	isLinkedTask?: 'Y' | 'N',
	parentTaskId?: number,
	isSubTask?: 'Y' | 'N',
	subTasksInfo?: SubTasksInfo,
	isImportant?: 'Y' | 'N',
	pathToTask: string
};

type BuildItemOptions = {
	allowSubTasksToggle?: boolean
};

const FOCUSABLE_CONTROL_SELECTORS = [
	'.tasks-scrum__item--link',
	'.tasks-scrum__item--btn-toggle-tasks.--visible',
	'.tasks-scrum__item--title',
	'.tasks-scrum__item--comment-counter',
	'.tasks-scrum__item--attachment-counter',
	'.tasks-scrum__item--entity-tasks',
	'.tasks-scrum__item--hashtag',
];

export class Item extends EventEmitter
{
	constructor(params: ItemParams)
	{
		super(params);

		this.setEventNamespace('BX.Tasks.Scrum.Item');

		this.groupMode = false;
		this.decompositionMode = false;

		this.actionPanelRequestedByKeyboard = false;
		this.allowSubTasksToggle = true;

		this.node = null;

		this.toggle = null;
		this.name = null;
		this.checklist = null;
		this.files = null;
		this.comments = null;
		this.epic = null;
		this.tags = null;
		this.responsible = null;
		this.storyPoints = null;
		this.subTasks = null;

		this.setItemParams(params);

		this.shortView = 'Y';
	}

	setItemParams(params: ItemParams)
	{
		this.setId(params.id);
		this.setGroupId(params.groupId);
		this.setTmpId(params.tmpId);
		this.setSort(params.sort);
		this.setEntityId(params.entityId);
		this.setEntityType(params.entityType);
		this.setSourceId(params.sourceId);
		this.setInfo(params.info);

		this.setSubTasksInfo(params.subTasksInfo);
		this.setParentTask(params.isParentTask);
		this.setLinkedTask(params.isLinkedTask);
		this.setParentTaskId(params.parentTaskId);
		this.setSubTask(params.isSubTask);
		this.setCompleted(params.completed);
		this.setDisableStatus(false);
		this.setAllowedActions(params.allowedActions);
		this.setImportant(params.isImportant);

		this.pathToTask = params.pathToTask;
	}

	static buildItem(params: ItemParams, options: BuildItemOptions = {}): Item
	{
		const item = new Item(params);

		item.setSubTasksToggleAllowed(options.allowSubTasksToggle !== false);
		item.setToggle(item.shouldRenderSubTasksToggle());
		item.setName(params.name);
		item.setChecklist(
			params.checkListComplete,
			params.checkListAll
		);
		item.setFiles(params.attachedFilesCount);
		item.setComments(params.taskCounter);
		item.setEpic(params.epic);
		item.setTags(params.tags);
		item.setResponsible(params.responsible);

		if (!item.isSubTask())
		{
			item.setStoryPoints(params.storyPoints);
		}

		item.setSubTasks();

		return item;
	}

	static getFocusableControls(cardNode: HTMLElement): Array<HTMLElement>
	{
		return [...cardNode.querySelectorAll(FOCUSABLE_CONTROL_SELECTORS.join(','))];
	}

	setToggle(visible: boolean)
	{
		if (!visible)
		{
			this.removeSubTasks();
			this.removeToggle();

			return;
		}

		if (this.toggle)
		{
			return;
		}

		const toggle = new Toggle({ visible: true });

		this.toggle = toggle;

		this.toggle.subscribe('show', this.onShowToggle.bind(this));
		this.toggle.subscribe('hide', this.onHideToggle.bind(this));

		if (this.getNode())
		{
			this.insertToggleNode(this.toggle.render());
		}

		this.setSubTasks();
	}

	removeToggle()
	{
		if (!this.toggle)
		{
			return;
		}

		const toggleNode = this.toggle.getNode();
		const isToggleFocused = toggleNode && toggleNode === document.activeElement;

		this.toggle.unsubscribeAll();

		if (toggleNode)
		{
			Dom.remove(toggleNode);
		}

		this.toggle = null;

		if (isToggleFocused)
		{
			this.focusCard();
		}
	}

	insertToggleNode(toggleNode: HTMLElement)
	{
		const mainInfoNode = this.getNode()?.querySelector('.tasks-scrum__item--main-info');

		if (mainInfoNode)
		{
			Dom.insertBefore(toggleNode, mainInfoNode);
		}
	}

	setSubTasksToggleAllowed(allowed: boolean)
	{
		this.allowSubTasksToggle = allowed === true;

		this.setToggle(this.shouldRenderSubTasksToggle());
	}

	isSubTasksToggleAllowed(): boolean
	{
		return this.allowSubTasksToggle;
	}

	shouldRenderSubTasksToggle(isParentTask: boolean = this.isParentTask()): boolean
	{
		return this.isSubTasksToggleAllowed() && isParentTask;
	}

	getToggle(): ?Toggle
	{
		return this.toggle;
	}

	setName(inputName: string)
	{
		const currentNameNode = this.name ? this.name.getNode() : null;
		const isNameFocused = currentNameNode === document.activeElement;
		const currentTabIndex = currentNameNode ? currentNameNode.tabIndex : -1;
		const name = new Name({
			name: inputName,
			isCompleted: this.isCompleted(),
			isImportant: this.isImportant(),
			pathToTask: this.pathToTask,
			sourceId: this.getSourceId(),
		});

		if (this.name)
		{
			const nameNode = name.render();
			nameNode.tabIndex = currentTabIndex;
			Dom.replace(currentNameNode, nameNode);
		}

		this.name = name;

		this.updateAriaLabel();

		this.name.subscribe('click', () => {
			this.emit('showTask');
		});
		this.name.subscribe('urlClick', () => {
			this.emit('destroyActionPanel');
		});

		if (isNameFocused)
		{
			this.name.getNode().focus();
		}

		this.updateAriaLabel();
		this.getSubTasks()?.syncToggle();
	}

	getName(): Name
	{
		return this.name;
	}

	setChecklist(complete: number, all: number)
	{
		if (this.checklist)
		{
			this.checklist.update({ complete, all });

			return;
		}

		this.checklist = new Checklist({ complete, all });

		this.checklist.subscribe('click', () => this.emit('showTask'));
	}

	getChecklist(): Checklist
	{
		return this.checklist;
	}

	setFiles(count: number)
	{
		if (this.files)
		{
			this.files.update(count);

			return;
		}

		this.files = new Files(count);

		this.files.subscribe('click', () => this.emit('showTask'));
	}

	getFiles(): Checklist
	{
		return this.files;
	}

	setComments(taskCounter: TaskCounter)
	{
		if (this.comments)
		{
			this.comments.update(taskCounter);

			return;
		}

		this.comments = new Comments(taskCounter);

		this.comments.subscribe('click', () => this.emit('showTask'));
	}

	getComments(): Comments
	{
		return this.comments;
	}

	setEpic(inputEpic?: EpicType)
	{
		const epic = new Epic(inputEpic);

		if (this.epic)
		{
			Dom.replace(this.epic.getNode(), this.isShortView() ? epic.render() : epic.renderFullView());
		}

		this.epic = epic;

		this.updateTagsVisibility();

		this.epic.subscribe('click', () => this.emit('filterByEpic', this.epic.getId()));
	}

	getEpic(): Epic
	{
		return this.epic;
	}

	setTags(inputTags?: Array<string>)
	{
		const tags = new Tags(inputTags);

		if (this.tags)
		{
			if (this.getNode()) //todo
			{
				this.replaceTags(tags);
			}
		}

		this.tags = tags;

		this.updateTagsVisibility();

		this.tags.subscribe('click', (baseEvent: BaseEvent) => this.emit('filterByTag', baseEvent.getData()));
	}

	getTags(): Tags
	{
		return this.tags;
	}

	setShortView(value: string)
	{
		this.shortView = (value === 'Y' ? 'Y' : 'N');

		if (this.getNode())
		{
			Dom.replace(this.getNode(), this.render());
		}
	}

	getShortView(): 'Y' | 'N'
	{
		return this.shortView;
	}

	isShortView(): boolean
	{
		return this.shortView === 'Y';
	}

	setResponsible(inputResponsible: ResponsibleType)
	{
		const responsible = new Responsible(inputResponsible);

		if (this.responsible)
		{
			Dom.replace(this.responsible.getNode(), responsible.render());
		}

		this.responsible = responsible;

		this.responsible.subscribe('click', this.onResponsibleClick.bind(this));
	}

	getResponsible(): Responsible
	{
		return this.responsible;
	}

	setStoryPoints(inputStoryPoints: string)
	{
		const storyPoints = new StoryPoints(inputStoryPoints);
		const storyPointsTabIndex = this.storyPoints?.getTabIndex() ?? -1;
		let storyPointsEditorState = null;

		if (this.storyPoints)
		{
			const storyPointsNode = storyPoints.render();

			storyPoints.setTabIndex(storyPointsTabIndex);

			storyPointsEditorState = this.storyPoints.replaceNode(storyPointsNode);
		}

		if (this.isStoryPointsDisabled())
		{
			storyPoints.disable();
		}

		this.storyPoints = storyPoints;

		this.storyPoints.subscribe('setStoryPoints', this.onSetStoryPoints.bind(this));
		this.storyPoints.subscribe('returnFocus', this.onStoryPointsReturnFocus.bind(this));

		if (storyPointsEditorState !== null)
		{
			this.storyPoints.focus();
			this.storyPoints.restoreEditorState(storyPointsEditorState);
		}
	}

	getStoryPoints(): StoryPoints
	{
		return this.storyPoints;
	}

	setSubTasks()
	{
		if (this.subTasks || !this.getToggle())
		{
			return;
		}

		this.subTasks = new SubTasks(this);

		this.subTasks.subscribe('click', () => this.emit('showTask'));
	}

	getSubTasks(): ?SubTasks
	{
		return this.subTasks;
	}

	removeSubTasks()
	{
		if (!this.subTasks)
		{
			return;
		}

		const subTasksNode = this.subTasks.getNode();

		if (subTasksNode && subTasksNode.contains(document.activeElement))
		{
			this.focusCard();
		}

		this.subTasks.removeYourself();
		this.subTasks.unsubscribeAll();
		this.subTasks = null;
	}

	setId(id: number | string)
	{
		this.id = (
			Type.isInteger(id) ? parseInt(id, 10) :
				(Type.isString(id) && id) ? id : Text.getRandom()
		);

		if (this.getNode())
		{
			this.getNode().dataset.id = this.id;
		}
	}

	getId(): number | string
	{
		return this.id;
	}

	setGroupId(id: number)
	{
		this.groupId = (Type.isInteger(id) ? parseInt(id, 10) : 0);
	}

	getGroupId(): number
	{
		return this.groupId;
	}

	setTmpId(tmpId: string)
	{
		this.tmpId = (Type.isString(tmpId) ? tmpId : '');
	}

	getTmpId(): string
	{
		return this.tmpId;
	}

	setSort(sort: number)
	{
		this.sort = parseFloat(sort);

		if (this.getNode())
		{
			Dom.attr(this.getNode(), 'data-sort', this.sort);
		}
	}

	getSort(): number
	{
		return this.sort;
	}

	setEntityId(entityId: number)
	{
		this.entityId = (Type.isInteger(entityId) ? parseInt(entityId, 10) : 0);
	}

	getEntityId(): number
	{
		return this.entityId;
	}

	setEntityType(entityType: string)
	{
		this.entityType = (new Set(['backlog', 'sprint']).has(entityType) ? entityType : 'backlog');

		this.updateBorderColor();
	}

	getEntityType(): string
	{
		return this.entityType;
	}

	setSourceId(sourceId: number)
	{
		this.sourceId = (Type.isInteger(sourceId) ? parseInt(sourceId, 10) : 0);

		this.getSubTasks()?.syncToggle();
	}

	getSourceId(): number
	{
		return this.sourceId;
	}

	setCompleted(value: string)
	{
		const completed = (value === 'Y');

		if (this.name)
		{
			this.name.setCompleted(completed);

			if (completed)
			{
				this.name.strikeOut();
			}
			else
			{
				this.name.unStrikeOut();
			}
		}

		this.completed = completed;
	}

	setAllowedActions(allowedActions: AllowedActions)
	{
		this.allowedActions = (Type.isPlainObject(allowedActions) ? allowedActions : {});
		this.setDisableStatus(this.disableStatus);
	}

	setImportant(isImportant: 'Y' | 'N')
	{
		this.important = (isImportant === 'Y');
	}

	isImportant(): boolean
	{
		return this.important;
	}

	setSubTasksInfo(subTasksInfo: ?SubTasksInfo)
	{
		this.subTasksInfo = subTasksInfo;
	}

	getSubTasksInfo(): ?SubTasksInfo
	{
		return this.subTasksInfo;
	}

	getSubTasksCount(): number
	{
		if (!this.getSubTasksInfo())
		{
			return 0;
		}

		return Object.keys(this.getSubTasksInfo()).length;
	}

	setParentTask(value: string)
	{
		this.parentTask = (value === 'Y');

		if (this.getNode())
		{
			this.setToggle(this.shouldRenderSubTasksToggle());

			if (this.isParentTask())
			{
				Dom.addClass(this.getNode(), '--parent-tasks');

				if (this.getSubTasksCount() > 1)
				{
					Dom.addClass(this.getNode(), '--many');
				}
				else
				{
					Dom.removeClass(this.getNode(), '--many');
				}
			}
			else
			{
				Dom.removeClass(this.getNode(), '--parent-tasks');
			}
		}
	}

	isParentTask(): boolean
	{
		return this.parentTask;
	}

	setLinkedTask(value: string)
	{
		this.linkedTask = (value === 'Y');

		if (this.getNode())
		{
			if (this.isLinkedTask() && !this.isSubTask())
			{
				Dom.addClass(this.getNode(), '--linked');
			}
			else
			{
				Dom.removeClass(this.getNode(), '--linked');
			}

			this.updateBorderColor();
		}
	}

	isLinkedTask(): boolean
	{
		return this.linkedTask;
	}

	setParentTaskId(id: number)
	{
		this.parentTaskId = (Type.isInteger(id) ? parseInt(id, 10) : 0);
	}

	getParentTaskId(): number
	{
		return this.parentTaskId;
	}

	setSubTask(value: string)
	{
		this.subTask = (value === 'Y');

		if (this.getNode())
		{
			if (this.isSubTask())
			{
				Dom.addClass(this.getNode(), '--subtasks');
			}
			else
			{
				Dom.removeClass(this.getNode(), '--subtasks');
			}

			this.updateAriaLabel();
		}
	}

	isSubTask(): boolean
	{
		return this.subTask;
	}

	setInfo(info: ?ItemInfo)
	{
		if (Type.isUndefined(info))
		{
			this.info = {
				color: '',
				borderColor: ''
			};

			return;
		}

		this.info = info;
	}

	getInfo(): ?ItemInfo
	{
		return this.info;
	}

	setBorderColor(color: string)
	{
		this.info.borderColor = (Type.isString(color) ? color : '');

		this.updateBorderColor();
	}

	getBorderColor(): string
	{
		return (Type.isString(this.info.borderColor) ? this.info.borderColor : '');
	}

	updateBorderColor()
	{
		if (!this.getNode())
		{
			return;
		}

		const isLinkedView = (this.isLinkedTask() && !this.isSubTask() && this.getBorderColor() !== '');
		const borderColor = (isLinkedView ? this.getBorderColor() : null);

		Dom.style(this.getNode().querySelector('.tasks-scrum__item--link'), 'backgroundColor', borderColor);

		switch (this.getEntityType())
		{
			case 'backlog':
				Dom.style(this.getNode().querySelector('.tasks-scrum__item--bg'), 'backgroundColor', borderColor);
				break;
			case 'sprint':
				Dom.style(this.getNode(), 'borderLeft', null);
				break;
		}
	}

	isCompleted(): boolean
	{
		return this.completed;
	}

	isDisabled(): boolean
	{
		return this.disableStatus;
	}

	setMoveActivity(value: boolean)
	{
		this.moveActivity = Boolean(value);
	}

	isMovable(): boolean
	{
		return this.moveActivity;
	}

	setDisableStatus(status: boolean)
	{
		this.disableStatus = Boolean(status);

		if (this.storyPoints)
		{
			if (this.isStoryPointsDisabled())
			{
				this.storyPoints.disable();
			}
			else
			{
				this.storyPoints.unDisable();
			}
		}
	}

	activateGroupMode()
	{
		if (this.storyPoints?.isFocused())
		{
			this.getNode()?.focus();
		}

		Dom.addClass(this.getNode(), '--checked');
	}

	deactivateGroupMode()
	{
		Dom.removeClass(this.getNode(), '--checked');
	}

	activateLinkedMode()
	{
		Dom.addClass(this.getNode(), '--linked-mode');
	}

	deactivateLinkedMode()
	{
		Dom.removeClass(this.getNode(), '--linked-mode');
		Dom.removeClass(this.getNode(), '--linked-mode-current');
	}

	activateCurrentLinkedMode()
	{
		Dom.addClass(this.getNode(), '--linked-mode-current');
	}

	deactivateCurrentLinkedMode()
	{
		Dom.removeClass(this.getNode(), '--linked-mode-current');
	}

	addItemToGroupMode()
	{
		this.groupMode = true;

		Dom.addClass(this.getNode(), ['--group-mode']);

		this.getNode().querySelector('.tasks-scrum__item--group-mode-input').checked = true;

		this.updateAriaLabel();
	}

	removeItemFromGroupMode()
	{
		this.groupMode = false;

		Dom.removeClass(this.getNode(), ['--group-mode']);

		this.getNode().querySelector('.tasks-scrum__item--group-mode-input').checked = false;

		this.updateAriaLabel();
	}

	isGroupMode(): boolean
	{
		return this.groupMode;
	}

	getNode(): ?HTMLElement
	{
		return this.node;
	}

	showSubTasks()
	{
		if (!this.getToggle() || !this.getSubTasks())
		{
			return Promise.resolve();
		}

		Dom.addClass(this.getNode(), '--open');

		this.toggle.setShown(true);

		const subTasks = this.getSubTasks();
		const toggle = this.getToggle();

		return subTasks.show()
			.then(() => {
				if (this.getSubTasks() === subTasks && this.getToggle() === toggle)
				{
					toggle.show();
				}
			})
		;
	}

	hideSubTasks()
	{
		if (!this.getToggle() || !this.getSubTasks())
		{
			return Promise.resolve();
		}

		Dom.removeClass(this.getNode(), '--open');

		this.toggle.beginHide();

		const subTasks = this.getSubTasks();
		const toggle = this.getToggle();

		return subTasks.hide()
			.then(() => {
				if (this.getSubTasks() === subTasks && this.getToggle() === toggle)
				{
					toggle.hide();
				}
			})
		;
	}

	beginSubTasksLoading()
	{
		if (!this.getToggle())
		{
			return;
		}

		Dom.addClass(this.getNode(), '--open');

		this.toggle.beginShow();
	}

	resetSubTasks()
	{
		if (!this.getToggle() || !this.getSubTasks())
		{
			return;
		}

		Dom.removeClass(this.getNode(), '--open');

		this.getSubTasks().reset();
		this.toggle.hide();
	}

	cleanSubTasks()
	{
		this.getSubTasks()?.cleanTasks();
	}

	isShownSubTasks(): boolean
	{
		return Boolean(this.getSubTasks()?.isShown());
	}

	activateDecompositionMode()
	{
		this.decompositionMode = true;
	}

	deactivateDecompositionMode()
	{
		this.decompositionMode = false;
	}

	isDecompositionMode(): boolean
	{
		return this.decompositionMode;
	}

	setParentEntity(entityId: number, entityType: string)
	{
		this.setEntityId(entityId);
		this.setEntityType(entityType);
	}

	isEditAllowed(): boolean
	{
		return Boolean(this.allowedActions['task_edit']);
	}

	isStoryPointsDisabled(): boolean
	{
		return this.isDisabled() || !this.isEditAllowed();
	}

	isRemoveAllowed(): boolean
	{
		return Boolean(this.allowedActions['task_remove']);
	}

	updateYourself(tmpItem: Item)
	{
		this.setAllowedActions(tmpItem.allowedActions);
		this.setToggle(this.shouldRenderSubTasksToggle(tmpItem.isParentTask()));

		if (this.getName().getValue() !== tmpItem.getName().getValue())
		{
			this.setName(tmpItem.getName().getValue());
		}
		if (this.getChecklist().getValue() !== tmpItem.getChecklist().getValue())
		{
			this.setChecklist(
				tmpItem.getChecklist().getComplete(),
				tmpItem.getChecklist().getAll()
			);
		}
		if (this.getFiles().getValue() !== tmpItem.getFiles().getValue())
		{
			this.setFiles(tmpItem.getFiles().getValue());
		}
		if (this.getComments().getValue() !== tmpItem.getComments().getValue())
		{
			this.setComments(tmpItem.getComments().getValue());
		}
		if (this.getEpic().getValue() !== tmpItem.getEpic().getValue())
		{
			this.setEpic(tmpItem.getEpic().getValue());
		}
		if (!this.getTags().isEqualTags(tmpItem.getTags()))
		{
			const focusedTag = this.getTags().getNode().find((tagNode) => tagNode === document.activeElement);
			const focusedTagName = focusedTag?.dataset.tagName;

			this.setTags(tmpItem.getTags().getValue());

			if (focusedTag && (!document.activeElement || document.activeElement === document.body))
			{
				const focusTarget = this.getTags().getNodeByValue(focusedTagName) ?? this.getNode();
				focusTarget?.focus({ preventScroll: true });
			}
		}
		if (this.getResponsible().getValue() !== tmpItem.getResponsible().getValue())
		{
			this.setResponsible(tmpItem.getResponsible().getValue());
		}
		if (
			!this.isSubTask()
			&& this.getStoryPoints().getValue().getPoints() !== tmpItem.getStoryPoints().getValue().getPoints()
		)
		{
			this.setStoryPoints(tmpItem.getStoryPoints().getValue().getPoints());
		}
		if (Number.isFinite(tmpItem.getSort()))
		{
			this.setSort(tmpItem.getSort());
		}
		this.setEntityId(tmpItem.getEntityId());
		if (this.isCompleted() !== tmpItem.isCompleted())
		{
			this.setCompleted(tmpItem.isCompleted() ? 'Y' : 'N');
		}
		if (this.isImportant() !== tmpItem.isImportant())
		{
			this.setImportant(tmpItem.isImportant() ? 'Y' : 'N');
			this.setName(tmpItem.getName().getValue());
		}

		this.setParentTask(tmpItem.isParentTask() ? 'Y' : 'N');
		this.setLinkedTask(tmpItem.isLinkedTask() ? 'Y' : 'N');
		this.setParentTaskId(tmpItem.getParentTaskId());
		this.setSubTask(tmpItem.isSubTask() ? 'Y' : 'N');
	}

	removeYourself()
	{
		if (this.subTasks)
		{
			this.subTasks.removeYourself();
			this.subTasks.unsubscribeAll();
		}

		Dom.remove(this.node);

		this.node = null;
	}

	render(): HTMLElement
	{
		if (this.isShortView())
		{
			return this.renderShortView();
		}
		else
		{
			return this.renderFullView();
		}
	}

	getAriaLabel(): string
	{
		let messageId;

		if (this.isSubTask() && this.isGroupMode())
		{
			messageId = 'TASKS_SCRUM_A11Y_SUBTASK_LABEL_SELECTED';
		}
		else if (this.isSubTask())
		{
			messageId = 'TASKS_SCRUM_A11Y_SUBTASK_LABEL';
		}
		else if (this.isGroupMode())
		{
			messageId = 'TASKS_SCRUM_A11Y_ITEM_LABEL_SELECTED';
		}
		else
		{
			messageId = 'TASKS_SCRUM_A11Y_ITEM_LABEL';
		}

		return Loc.getMessage(messageId, {
			'#name#': (this.name ? this.name.getValue() : ''),
		});
	}

	updateAriaLabel()
	{
		if (!this.getNode())
		{
			return;
		}

		if (this.hasNestedFocus())
		{
			this.removeAriaLabel();

			return;
		}

		this.setAriaLabel();
	}

	setAriaLabel()
	{
		Dom.attr(this.getNode(), 'aria-label', this.getAriaLabel());
	}

	removeAriaLabel()
	{
		this.getNode().removeAttribute('aria-label');
	}

	hasNestedFocus(target?: ?EventTarget): boolean
	{
		const node = this.getNode();
		const focusedNode = target === undefined ? document.activeElement : target;

		if (!node || !Type.isDomNode(focusedNode))
		{
			return false;
		}

		return focusedNode !== node && node.contains(focusedNode);
	}

	bindFocusHandlers()
	{
		Event.bind(this.node, 'focusin', this.onItemFocusIn.bind(this));
		Event.bind(this.node, 'focusout', this.onItemFocusOut.bind(this));
	}

	onItemFocusIn(event: FocusEvent)
	{
		if (this.hasNestedFocus(event.target))
		{
			this.removeAriaLabel();

			return;
		}

		this.setAriaLabel();
	}

	onItemFocusOut(event: FocusEvent)
	{
		if (this.hasNestedFocus(event.relatedTarget))
		{
			this.removeAriaLabel();

			return;
		}

		this.setAriaLabel();
	}

	renderShortView(): HTMLElement
	{
		const typeClass = (this.isParentTask() ? ' --parent-tasks ' : ' ') + (this.isSubTask() ? ' --subtasks ' : '');
		const subClass = this.getSubTasksCount() > 1 ? ' --many ' : '';
		const linkedClass = this.isLinkedTask() && !this.isSubTask() ? ' --linked ' : '';
		const entityClass = '--item-' + this.getEntityType();

		this.node = Tag.render`
			<div
				class="tasks-scrum__item${typeClass}${subClass}${linkedClass}tasks-scrum__item--drag --short-view ${entityClass}"
				data-id="${Text.encode(this.getId())}"
				data-sort="${Text.encode(this.getSort())}"
				role="listitem"
				aria-label="${Text.encode(this.getAriaLabel())}"
				tabindex="-1"
				data-testid="tasks-scrum-item"
			>
			<div class="tasks-scrum__item--bg"></div>
				<button
					type="button"
					class="tasks-scrum__item--link"
					tabindex="-1"
					aria-label="${Text.encode(Loc.getMessage('TASKS_SCRUM_A11Y_LINKED_TASK_LABEL'))}"
				></button>
				<div class="tasks-scrum__item--info">
					${this.toggle ? this.toggle.render() : ''}
					<div class="tasks-scrum__item--main-info">
						${this.name ? this.name.render() : ''}
						<div class="tasks-scrum__item--tags">
							${this.epic ? this.epic.render() : ''}
							${this.tags ? this.tags.render() : ''}
						</div>
					</div>
					<div class="tasks-scrum__item--entity-content">
						${this.comments ? this.comments.render() : ''}
						<div class="tasks-scrum__item--counter-container">
							${this.files ? this.files.render() : ''}
							${this.checklist ? this.checklist.render() : ''}
						</div>
					</div>
				</div>
				${this.responsible ? this.responsible.render() : ''}
				${!this.isSubTask() && this.storyPoints ? this.storyPoints.render() : ''}
				<div class="tasks-scrum__item--group-mode">
					<input type="checkbox" class="tasks-scrum__item--group-mode-input" tabindex="-1" aria-hidden="true" data-testid="tasks-scrum-item-group-mode-checkbox">

				</div>
				<div class="tasks-scrum__item--substrate"></div>
				<div class="tasks-scrum__item--dragstrate"></div>
			</div>
		`;

		Event.bind(this.node, 'click', this.onItemClick.bind(this));
		Event.bind(this.node, 'keydown', this.onItemKeyDown.bind(this));
		this.bindFocusHandlers();

		this.updateBorderColor();

		return this.node;
	}

	renderFullView(): HTMLElement
	{
		const typeClass = (this.isParentTask() ? ' --parent-tasks ' : ' ') + (this.isSubTask() ? ' --subtasks ' : '');
		const subClass = this.getSubTasksCount() > 1 ? ' --many ' : '';
		const linkedClass = this.isLinkedTask() && !this.isSubTask() ? ' --linked ' : '';
		const entityClass = '--item-' + this.getEntityType();

		this.node = Tag.render`
			<div
				class="tasks-scrum__item${typeClass}${subClass}${linkedClass}tasks-scrum__item--drag --full-view ${entityClass}"
				data-id="${Text.encode(this.getId())}"
				data-sort="${Text.encode(this.getSort())}"
				role="listitem"
				aria-label="${Text.encode(this.getAriaLabel())}"
				tabindex="-1"
				data-testid="tasks-scrum-item"
			>
			<div class="tasks-scrum__item--bg"></div>
			<div class="tasks-scrum__item--info-task--basic">
				<button
					type="button"
					class="tasks-scrum__item--link"
					tabindex="-1"
					aria-label="${Text.encode(Loc.getMessage('TASKS_SCRUM_A11Y_LINKED_TASK_LABEL'))}"
				></button>
				<div class="tasks-scrum__item--info">
					${this.toggle ? this.toggle.render() : ''}
					<div class="tasks-scrum__item--main-info">
						${this.name ? this.name.render() : ''}
						<div class="tasks-scrum__item--tags">
							${this.epic ? this.epic.renderFullView() : ''}
							${this.tags ? this.tags.render() : ''}
						</div>
					</div>
					${this.comments ? this.comments.render() : ''}
				</div>
			</div>
			<div class="tasks-scrum__item--info-task--details">
				${this.responsible ? this.responsible.render() : ''}

					<div class="tasks-scrum__item--counter-container">
						${this.files ? this.files.render() : ''}
						${this.checklist ? this.checklist.render() : ''}
					</div>

				${!this.isSubTask() && this.storyPoints ? this.storyPoints.render() : ''}
			</div>

				<div class="tasks-scrum__item--group-mode">
					<input type="checkbox" class="tasks-scrum__item--group-mode-input" tabindex="-1" aria-hidden="true" data-testid="tasks-scrum-item-group-mode-checkbox">

				</div>
				<div class="tasks-scrum__item--substrate"></div>
				<div class="tasks-scrum__item--dragstrate"></div>
			</div>
		`;

		this.updateTagsVisibility();

		Event.bind(this.node, 'click', this.onItemClick.bind(this));
		Event.bind(this.node, 'keydown', this.onItemKeyDown.bind(this));
		this.bindFocusHandlers();

		this.updateBorderColor();

		return this.node;
	}

	updateTagsVisibility()
	{
		if (!this.getNode())
		{
			return;
		}

		if (this.epic.getValue().id > 0 || this.tags.getValue().length > 0)
		{
			Dom.addClass(this.getNode().querySelector('.tasks-scrum__item--tags'), '--visible');
		}
		else
		{
			Dom.removeClass(this.getNode().querySelector('.tasks-scrum__item--tags'), '--visible');
		}
	}

	replaceTags(tags: Tags)
	{
		const tagsContainer = this.getNode().querySelector('.tasks-scrum__item--tags');
		const tagsNode = tagsContainer.querySelectorAll('.tasks-scrum__item--hashtag');

		tagsNode.forEach((tagNode: HTMLElement) => Dom.remove(tagNode));

		const tagList = tags.render();
		tagList.forEach((tagNode: HTMLElement) => Dom.append(tagNode, tagsContainer));
	}

	onItemClick(event)
	{
		const target = event.target;

		if (Dom.hasClass(target, 'tasks-scrum__item--link'))
		{
			this.emit('showLinked');

			return;
		}

		if (this.isDisabled())
		{
			return;
		}

		if (this.toggle && this.hasNode(this.toggle.getNode(), target))
		{
			return;
		}
		if (this.name && this.hasNode(this.name.getNode(), target))
		{
			return;
		}
		if (this.checklist && this.hasNode(this.checklist.getNode(), target))
		{
			return;
		}
		if (this.files && this.hasNode(this.files.getNode(), target))
		{
			return;
		}
		if (this.comments && this.hasNode(this.comments.getNode(), target))
		{
			return;
		}
		if (this.epic && this.hasNode(this.epic.getNode(), target))
		{
			return;
		}
		if (this.tags && this.hasNode(this.tags.getNode(), target))
		{
			return;
		}
		if (this.responsible && this.hasNode(this.responsible.getNode(), target, true))
		{
			return;
		}
		if (this.isSubTask())
		{
			return;
		}
		if (this.storyPoints && this.hasNode(this.storyPoints.getNode(), target))
		{
			return;
		}

		this.emit('toggleActionPanel');
	}

	onItemKeyDown(event: KeyboardEvent)
	{
		if (event.key !== 'Enter' && event.key !== ' ')
		{
			return;
		}

		if (event.target !== this.getNode())
		{
			return;
		}

		if (this.isDisabled() || this.isSubTask())
		{
			return;
		}

		event.preventDefault();

		this.actionPanelRequestedByKeyboard = true;

		this.emit('toggleActionPanel');

		this.actionPanelRequestedByKeyboard = false;
	}

	isActionPanelRequestedByKeyboard(): boolean
	{
		return this.actionPanelRequestedByKeyboard;
	}

	onResponsibleClick()
	{
		if (this.isGroupMode())
		{
			return;
		}

		if (this.isDisabled())
		{
			return;
		}

		if (this.responsibleDialog && this.responsibleDialog.isOpen())
		{
			this.responsibleDialog.hide();
			this.responsibleDialog = null;

			return;
		}

		const responsible = this.getResponsible().getValue();
		const preselectedItems = responsible ? [['user' , responsible.id]] : [];

		this.responsibleDialog = new Dialog({
			targetNode: this.responsible.getNode(),
			enableSearch: true,
			context: 'TASKS',
			dropdownMode: true,
			preselectedItems: preselectedItems,
			events: {
				'Item:onSelect': (event) => {
					this.responsibleDialog.hide();
					const selectedItem = event.getData().item;
					this.setResponsible({
						id: selectedItem.getId(),
						name: selectedItem.getTitle(),
						photo: {
							src: selectedItem.getAvatar()
						}
					});
					this.emit('changeTaskResponsible');
				},
			},
			entities: [
				{
					id: 'scrum-user',
					options: {
						groupId: this.getGroupId()
					},
					dynamicLoad: true
				},
				{
					id: 'department'
				}
			]
		});

		this.emit('onShowResponsibleDialog', this.responsibleDialog);

		this.responsibleDialog.show();
	}

	onSetStoryPoints(baseEvent: BaseEvent)
	{
		if (this.isDisabled())
		{
			return;
		}

		this.emit('updateItem', {
			itemId: this.getId(),
			entityId: this.getEntityId(),
			storyPoints: baseEvent.getData()
		});

		this.setStoryPoints(baseEvent.getData());
	}

	onStoryPointsReturnFocus()
	{
		this.getNode()?.focus();
	}

	onShowToggle()
	{
		const subTasks = this.getSubTasks();

		if (subTasks)
		{
			this.emit('showSubTasks', subTasks);
		}
	}

	onHideToggle()
	{
		this.hideSubTasks();
	}

	focusCard()
	{
		if (!this.getNode())
		{
			return;
		}

		this.getNode().focus({ preventScroll: true });
	}

	hasNode(parentNode: HTMLElement | Array<HTMLElement>, searchNode: HTMLElement, skipParent = false): boolean
	{
		if (Type.isArray(parentNode))
		{
			const result = parentNode
				.map((node: HTMLElement) => this.hasNode(node, searchNode, skipParent))
				.find((result) => result === true)
			;

			return !Type.isUndefined(result);
		}

		if (searchNode === parentNode)
		{
			return !skipParent;
		}

		return parentNode.contains(searchNode);
	}

	activateBlinking()
	{
		if (!this.getNode())
		{
			return;
		}

		if (Type.isUndefined(IntersectionObserver))
		{
			return;
		}

		const observer = new IntersectionObserver((entries) =>
			{
				if (entries[0].isIntersecting === true)
				{
					this.blink();

					observer.disconnect();
				}
			},
			{
				threshold: [0]
			}
		);

		observer.observe(this.getNode());
	}

	blink()
	{
		if (!this.getNode())
		{
			return;
		}

		Dom.addClass(this.getNode(), '--blink');
		setTimeout(() => {
			Dom.removeClass(this.getNode(), '--blink');
		}, 300);
	}
}
