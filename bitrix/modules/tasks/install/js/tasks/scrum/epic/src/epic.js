import {ajax, Dom, Event, Loc, Runtime, Tag, Text, Type} from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';

import { InteractivityChecker, LiveAnnouncer, RESTORE_FOCUS_EVENT } from 'ui.a11y';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';
import {Layout} from 'ui.sidepanel.layout';
import {Label} from 'ui.label';
import {UI} from 'ui.notification';

import {RequestSender, type AlertOptions} from './request.sender';
import { Filter } from './filter';

import 'color_picker';
import 'ui.design-tokens';
import 'ui.design-tokens.air';
import 'ui.fonts.opensans';
import '../css/base.css';

type Params = {
	view: 'list' | 'add' | 'view' | 'edit',
	groupId: number,
	epicId?: number,
	gridId?: string,
	tasksRoute?: ?Object,
}

type ResponseAfter = {
	data: EpicType
}

type EpicType = {
	id: number,
	groupId: number,
	name: string,
	description: string,
	createdBy: number,
	modifiedBy: number,
	color: string,
	canEdit?: boolean
}

type ListUpdate = {
	kind: 'initial' | 'retry' | 'filter' | 'refresh' | 'add' | 'edit' | 'remove',
	epicId?: number,
	index?: number,
	resolve?: (target: ?HTMLElement) => void,
	reject?: (reason: any) => void,
}

type ListGridRefresh = {
	pending: number,
	updates: Array<ListUpdate>,
	focusedControl: ?{ epicId: string, action: string },
}

type RemoveDialog = {
	messageBox: ?MessageBox,
	content: HTMLElement,
	name: string,
}

type ViewContext = {
	generation: number,
	parentSlider: ?Object,
	initiator: ?HTMLElement,
	epicId: string,
	action: string,
}

const LIST_SIDE_PANEL_ID = 'tasks-scrum-epic-list-side-panel';
const VIEW_SIDE_PANEL_ID = 'tasks-scrum-epic-view-form-side-panel';
const TASKS_OWNER_KEY = 'tasks.scrum.epic.j4.owner';

let viewGeneration = 0;
let tasksOpenGeneration = 0;
let pendingTasksCounterClick = null;
const activeTasksLists: Map<number, Epic> = new Map();

// The grid manager of main.ui.grid overwrites its first entry when a grid id repeats and then loses other grids,
// so the list keeps the instance of its own grid from Grid::ready, shared with the removal started from a row menu.
const listGrids: Map<string, Object> = new Map();
const surfaceAnnouncers: Map<HTMLElement, LiveAnnouncer> = new Map();

// VoiceOver drops a live update that comes together with a focus move, so the result of a task list request
// is spoken once the focus restored after it has been announced.
const TASKS_RESULT_ANNOUNCE_DELAY = 500;

export class Epic extends EventEmitter
{
	constructor(params: Params = {})
	{
		super(params);

		this.setEventNamespace('BX.Tasks.Scrum.Epic');

		this.view = Type.isString(params.view) ? params.view : '';

		this.groupId = parseInt(params.groupId, 10);
		this.epicId = Type.isUndefined(params.epicId) ? 0 : parseInt(params.epicId, 10);
		this.gridId = Type.isUndefined(params.gridId) ? '' : params.gridId;

		this.pathToTask = Type.isString(params.pathToTask) ? params.pathToTask : '';
		this.tasksRoute = params.tasksRoute ?? null;
		this.tasksSlider = null;
		this.tasksRoot = null;
		this.tasksCompleted = false;
		this.tasksGeneration = 0;
		this.tasksClickHandler = null;
		this.tasksRestoreFocusContainer = null;
		this.tasksRestoreFocusGuard = null;
		this.tasksOwnerOpenId = null;
		this.tasksCounterClickContainer = null;
		this.tasksCounterClickHandler = null;
		this.tasksSubscriptions = [];
		this.tasksOwnedGrid = null;
		this.tasksRequestGeneration = 0;
		this.tasksPage = 1;
		this.tasksPendingPageLink = null;
		this.tasksMount = Promise.resolve();
		this.tasksCleanup = Promise.resolve();
		this.tasksReleasePromise = null;
		this.tasksReleaseResolve = null;
		this.tasksCloseRequested = false;
		this.tasksClosing = false;
		this.tasksCardSlider = null;
		this.tasksCloseAfterCard = false;

		this.requestSender = new RequestSender();

		/* eslint-disable */
		this.sidePanelManager = BX.SidePanel.Instance;
		/* eslint-enable */
		this.sidePanel = null;

		this.id = null;

		this.form = null;
		this.formData = null;
		this.isSaving = false;
		this.saveButton = null;

		this.listData = null;
		this.filterData = null;
		this.filter = null;
		this.filterSlider = null;
		this.filterInitialization = null;

		this.listInitiator = null;
		this.listContainer = null;
		this.listSubscriptions = [];
		this.listRequestId = 0;
		this.listGridRefresh = null;
		this.listContentUpdates = null;
		this.pendingListUpdate = null;
		this.removeFocusTarget = null;
		this.listContentLoading = null;

		this.viewContext = null;
		this.viewSlider = null;
		this.viewRoot = null;
		this.viewState = '';
		this.viewCanEdit = false;
		this.viewRequestId = 0;
		this.viewEditRequested = false;
		this.viewEditHandler = null;
		this.viewEditButton = null;

		this.editorHandler = null;
		this.editorShowSubscription = null;

		this.colorPickers = new Map();
		this.defaultColor = '#69dafc';
		this.selectedColor = '';
	}

	show()
	{
		switch(this.view)
		{
			case 'add':
				this.showAddForm();
				break;
			case 'list':
				this.showList();
				break;
			case 'view':
				this.showViewForm();
				break;
			case 'edit':
				this.showEditForm();
				break;
			case 'tasks':
				this.showTasksList();
				break;
			case 'completedTasks':
				this.showTasksList(true);
				break;
		}
	}

	static showView(groupId: number, epicId: number)
	{
		const epic = new Epic({
			view: 'view',
			groupId: groupId,
			epicId: epicId
		});

		// The buttons of the list call this inline without an event, so the initiator is taken before the view opens.
		epic.viewContext = epic.captureViewContext();

		epic.show();
	}

	static showEdit(groupId: number, epicId: number)
	{
		const epic = new Epic({
			view: 'edit',
			groupId: groupId,
			epicId: epicId
		});

		epic.show();
	}

	static removeEpic(groupId: number, epicId: number, gridId?: string)
	{
		const epic = new Epic({
			view: 'edit',
			groupId: groupId,
			gridId: gridId,
			epicId: epicId
		});

		epic.confirmRemoveEpic();
	}

	static showTasks(groupId: number, epicId: number)
	{
		const tasksRoute = Epic.captureTasksRoute(groupId, epicId, 'tasks');
		const epic = new Epic({
			view: 'tasks',
			groupId,
			epicId,
			tasksRoute,
		});

		epic.show();
	}

	static showCompletedTasks(groupId: number, epicId: number)
	{
		const tasksRoute = Epic.captureTasksRoute(groupId, epicId, 'completed-tasks');
		const epic = new Epic({
			view: 'completedTasks',
			groupId,
			epicId,
			tasksRoute,
		});

		epic.show();
	}

	static captureTasksRoute(groupId: number, epicId: number, action: string): ?Object
	{
		const slider = BX.SidePanel.Instance.getTopSlider?.();
		const owner = slider?.getData?.().get(TASKS_OWNER_KEY);
		if (
			!slider?.isOpen?.()
			|| Number(owner?.groupId) !== Number(groupId)
			|| !Type.isStringFilled(owner?.pathToTask)
		)
		{
			return null;
		}

		const region = slider.getContainer().querySelector('.tasks-scrum-epic-list');
		const click = pendingTasksCounterClick;
		pendingTasksCounterClick = null;
		const initiator = click?.slider === slider
			&& click.openId === owner.openId
			&& click.groupId === Number(groupId)
			&& click.epicId === Number(epicId)
			&& click.action === action
			&& click.control.isConnected
			&& region?.contains(click.control)
			? click.control
			: null
		;

		return {
			owner: { ...owner },
			parentSlider: slider,
			initiator,
			epicId: String(epicId),
			action,
		};
	}

	static showTask(taskId: number)
	{
		const sidePanelManager = BX.SidePanel.Instance;

		sidePanelManager.getOpenSliders()
			.forEach((openSlider) => {
				const frameWindow = openSlider.getWindow();
				if (
					!Type.isNil(frameWindow)
					&& !Type.isNil(frameWindow.BX.Tasks.Scrum.EpicInstance)
				)
				{
					frameWindow.BX.Tasks.Scrum.EpicInstance.showTask(taskId);
				}
			})
		;
	}

	showAddForm()
	{
		this.releaseEditorShowSubscription();

		const formId = Text.getRandom();
		this.id = formId;
		this.editorHandler = null;

		const title = Loc.getMessage('TASKS_SCRUM_ADD_EPIC_FORM_TITLE');

		this.sidePanelManager.open(
			'tasks-scrum-epic-add-form-side-panel',
			{
				cacheable: false,
				width: 800,
				title,
				focusTrap: {
					initialFocus: () => this.#getNameInput(),
				},
				contentCallback: () => {
					return Layout.createContent({
						extensions: ['tasks.scrum.epic'],
						title,
						content: this.createAddContent.bind(this),
						design: {
							section: false
						},
						buttons: ({cancelButton, SaveButton}) => {
							cancelButton.setDataSet({ testid: 'tasks-scrum-epic-add-form-cancel-btn' });

							this.saveButton = new SaveButton({
									onclick: this.onSaveAddForm.bind(this),
									dataset: { testid: 'tasks-scrum-epic-add-form-save-btn' }
								});

							return [
								this.saveButton,
								cancelButton
							];
						}
					});
				},
				events: {
					onLoad: this.onLoadAddForm.bind(this),
					onCloseComplete: this.onCloseFormComplete.bind(this, formId)
				}
			}
		);
	}

	showList()
	{
		this.id = Text.getRandom();

		this.gridId = 'EntityEpicsGrid_' + this.groupId;

		this.filterId = this.gridId;

		const activeElement = document.activeElement;
		this.listInitiator = this.isFocusTarget(activeElement) ? activeElement : null;

		const title = Loc.getMessage('TASKS_SCRUM_SPRINT_ADD_EPIC_LIST_TITLE');

		this.sidePanelManager.open(
			LIST_SIDE_PANEL_ID,
			{
				cacheable: false,
				title,
				focusTrap: {
					initialFocus: () => this.getListInitialFocus(),
					restoreFocus: () => (this.isFocusTarget(this.listInitiator) ? this.listInitiator : null),
				},
				contentCallback: () => {
					return Layout.createContent({
						extensions: ['tasks.scrum.epic'],
						title,
						content: this.createContainerContent.bind(this),
						design: {
							section: false
						},
						buttons: []
					});
				},
				events: {
					onOpen: (event) => {
						this.filterSlider = event.getSlider();
						this.filterInitialization = null;
						this.subscribeListToEvents();

						this.announce(Loc.getMessage('TASKS_SCRUM_EPIC_LIST_LOADING'));
					},
					onLoad: this.onLoadFilter.bind(this),
					onClose: (event) => {
						if (this.filterSlider === event.getSlider())
						{
							this.releaseList();
							this.filterSlider = null;
							this.filterInitialization = null;
							const filter = this.filter;
							this.filter = null;

							return filter?.release().catch((response) => {
								this.requestSender.showErrorAlert(response);
							});
						}

						return null;
					},
				}
			}
		);
	}

	showTasksList(completed: boolean = false)
	{
		const previous = activeTasksLists.get(this.groupId);
		if (previous)
		{
			if (!previous.closeTasksListForReplacement())
			{
				return Promise.resolve();
			}

			return previous.tasksReleasePromise?.then(() => this.showTasksList(completed));
		}
		activeTasksLists.set(this.groupId, this);
		this.tasksPage = 1;
		this.tasksCloseRequested = false;
		this.tasksClosing = false;
		this.tasksReleasePromise = new Promise((resolve) => {
			this.tasksReleaseResolve = resolve;
		});
		this.id = Text.getRandom();
		this.tasksCompleted = completed;
		this.tasksGeneration = ++tasksOpenGeneration;
		this.gridId = `EpicTasksGrid_${this.groupId}`;
		const title = completed
			? Loc.getMessage('TASKS_SCRUM_SPRINT_ADD_EPIC_COMPLETED_TASKS_LIST_TITLE')
			: Loc.getMessage('TASKS_SCRUM_SPRINT_ADD_EPIC_TASKS_LIST_TITLE')
		;

		const opened = this.sidePanelManager.open(
			`tasks-scrum-epic-tasks-list-side-panel-${this.groupId}`,
			{
				cacheable: false,
				title,
				focusTrap: {
					initialFocus: () => this.getTasksListInitialFocus(),
					restoreFocus: () => this.getTasksListReturnTarget(),
				},
				contentCallback: () => {
					return Layout.createContent({
						extensions: ['tasks.scrum.epic'],
						title,
						content: () => this.createTasksListContent(),
						design: {
							section: false
						},
						buttons: []
					});
				},
				events: {
					onOpenStart: (event) => {
						const slider = event.getSlider();
						this.tasksSlider = slider;
						// The Air template opens its sliders with a priority focusTrap option looped: false, which
						// beats the options of open(), so Tab left the list for the page under the slider.
						slider.getFocusTrap?.()?.setLooped(true);
						if (this.tasksCloseRequested)
						{
							queueMicrotask(() => {
								if (this.tasksSlider === slider && slider.isOpen())
								{
									slider.close();
								}
							});
						}
					},
					onLoad: (event) => this.onLoadTasksList(event),
					onCloseComplete: (event) => this.releaseTasksList(event),
				}
			}
		);
		if (opened === false)
		{
			activeTasksLists.delete(this.groupId);
			this.tasksReleaseResolve?.();
		}
	}

	closeTasksListForReplacement(): boolean
	{
		if (this.tasksClosing || this.tasksCloseAfterCard)
		{
			return true;
		}
		const card = this.tasksCardSlider;
		if (card?.isOpen())
		{
			this.tasksCloseAfterCard = true;
			if (this.sidePanelManager.getTopSlider?.() === card
				&& this.sidePanelManager.getPreviousSlider?.(card) === this.tasksSlider && !card.close())
			{
				this.tasksCloseAfterCard = false;

				return false;
			}

			return true;
		}

		if (this.tasksSlider?.isOpen())
		{
			return this.tasksSlider.close();
		}
		this.tasksCloseRequested = true;

		return true;
	}

	showViewForm()
	{
		this.id = Text.getRandom();

		this.viewContext = {
			parentSlider: null,
			initiator: null,
			...this.viewContext,
			generation: 0,
			epicId: String(this.epicId),
			action: 'view',
		};

		const title = Loc.getMessage('TASKS_SCRUM_VIEW_EPIC_FORM_TITLE');
		const focusTrap = {
			initialFocus: () => this.getViewInitialFocus(),
		};

		// Without a confirmed initiator the side panel keeps its own fallback.
		if (this.viewContext.initiator)
		{
			focusTrap.restoreFocus = () => this.getViewReturnTarget();
		}

		this.sidePanelManager.open(
			VIEW_SIDE_PANEL_ID,
			{
				cacheable: false,
				width: 800,
				title,
				focusTrap,
				contentCallback: () => {
					return Layout.createContent({
						extensions: ['tasks.scrum.epic'],
						title,
						content: () => this.createViewContent(),
						design: {
							section: false,
						},
						buttons: ({ cancelButton, SaveButton }) => {
							this.viewEditButton = new SaveButton({
								text: Loc.getMessage('TASKS_SCRUM_EPIC_EDIT_BUTTON'),
								onclick: () => this.openEditFromView(),
							});
							this.updateViewEditButton();

							return [this.viewEditButton, cancelButton];
						},
					});
				},
				events: {
					onOpen: (event) => {
						viewGeneration += 1;
						this.viewContext.generation = viewGeneration;
						this.viewSlider = event.getSlider();
						this.subscribeViewToEvents();
					},
					onLoad: this.onLoadViewForm.bind(this),
					onCloseComplete: (event) => this.onCloseViewComplete(event),
					onDestroy: (event) => this.releaseView(event),
				}
			}
		);
	}

	showEditForm()
	{
		this.releaseEditorShowSubscription();

		const formId = Text.getRandom();
		this.id = formId;
		this.editorHandler = null;

		const title = Loc.getMessage('TASKS_SCRUM_EDIT_EPIC_FORM_TITLE');

		this.sidePanelManager.open(
			'tasks-scrum-epic-edit-form-side-panel',
			{
				cacheable: false,
				width: 800,
				title,
				focusTrap: {
					initialFocus: () => this.#getNameInput(),
				},
				contentCallback: () => {
					return Layout.createContent({
						extensions: ['tasks.scrum.epic'],
						title,
						content: this.createEditContent.bind(this),
						design: {
							section: false
						},
						buttons: ({cancelButton, SaveButton}) => {
							cancelButton.setDataSet({ testid: 'tasks-scrum-epic-edit-form-cancel-btn' });

							return [
								new SaveButton({
									onclick: this.onSaveEditForm.bind(this),
									dataset: { testid: 'tasks-scrum-epic-edit-form-save-btn' }
								}),
								cancelButton
							];
						}
					});
				},
				events: {
					onLoad: this.onLoadEditForm.bind(this),
					onCloseComplete: this.onCloseFormComplete.bind(this, formId)
				}
			}
		);
	}

	removeEpic(): Promise<EpicType>
	{
		// The transport answers with BX.Promise, which does not adopt the promises its callbacks return.
		return Promise.resolve(ajax.runAction('bitrix:tasks.scrum.epic.removeEpic', {
			data: {
				groupId: this.groupId,
				epicId: this.epicId,
			},
		}))
			.then((response) => response.data)
		;
	}

	confirmRemoveEpic(): Promise
	{
		const row = this.getGridRow(this.epicId);
		const name = this.findEpicControl(row, this.epicId, 'view')?.textContent.trim() ?? '';
		const epicName = name === '' ? this.getEpic().then((response) => response.data.name) : Promise.resolve(name);

		return Promise.all([epicName, this.closeGridRowMenu(row)])
			.then(([resolvedName]) => this.showRemoveDialog(resolvedName, row))
			.catch((response) => {
				this.requestSender.showErrorAlert(response);
			})
		;
	}

	showRemoveDialog(name: string, row: ?HTMLElement): void
	{
		const title = Loc.getMessage('TASKS_SCRUM_EPIC_REMOVE_CONFIRM_TITLE');
		const text = Loc.getMessage('TASKS_SCRUM_EPIC_REMOVE_CONFIRM_TEXT', { '#NAME#': name });

		const dialog: RemoveDialog = {
			messageBox: null,
			content: Tag.render`<div class="tasks-scrum-epic-remove-confirm">${Text.encode(text)}</div>`,
			name,
		};

		const messageBox = new MessageBox({
			title,
			message: dialog.content,
			modal: true,
			buttons: MessageBoxButtons.OK_CANCEL,
			okCaption: Loc.getMessage('TASKS_SCRUM_EPIC_REMOVE_CONFIRM_BUTTON'),
			cancelCaption: Loc.getMessage('TASKS_SCRUM_EPIC_REMOVE_CANCEL_BUTTON'),
			onOk: () => {
				this.submitRemoveDialog(dialog);
			},
			onCancel: () => true,
			popupOptions: {
				closeIcon: false,
				closeByEsc: true,
				ariaLabel: title,
				targetContainer: this.getRemoveDialogContainer(),
				focusTrap: {
					initialFocus: () => messageBox.getCancelButton().getContainer(),
					restoreFocus: () => this.removeFocusTarget ?? this.getRemoveDialogReturnTarget(row),
				},
			},
		});

		dialog.messageBox = messageBox;
		messageBox.getPopupWindow().getPopupContainer().dataset.testid = 'tasks-scrum-epic-remove-dialog';
		messageBox.show();
	}

	submitRemoveDialog(dialog: RemoveDialog): Promise
	{
		this.setRemoveDialogBusy(dialog, true);
		this.announce(
			Loc.getMessage('TASKS_SCRUM_EPIC_REMOVING'),
			'polite',
			this.getRemoveDialogSurface(dialog),
		);

		return this.removeEpic()
			.then((epic: EpicType) => {
				const listUpdates = EventEmitter.emit(`${this.getEventNamespace()}:afterRemove`, epic)
					.filter((result) => Type.isFunction(result?.then))
				;

				return Promise.all([epic, Promise.all(listUpdates)]);
			})
			.then(([epic, targets]) => {
				this.removeFocusTarget = targets.find((target) => Type.isElementNode(target)) ?? null;
				dialog.messageBox.close();

				this.announce(
					Loc.getMessage('TASKS_SCRUM_EPIC_REMOVE_NOTIFY', { '#NAME#': epic?.name || dialog.name }),
				);
			})
			.catch((response) => {
				this.showRemoveDialogError(dialog, response);
			})
		;
	}

	setRemoveDialogBusy(dialog: RemoveDialog, busy: boolean): void
	{
		const popup = dialog.messageBox.getPopupWindow();

		dialog.messageBox.getOkButton().setDisabled(busy).setWaiting(busy);
		dialog.messageBox.getCancelButton().setDisabled(busy);
		popup.setClosingByEsc(!busy);

		const popupContainer = popup.getPopupContainer();
		if (busy && !popupContainer.contains(document.activeElement))
		{
			popupContainer.focus({ preventScroll: true });
		}
	}

	showRemoveDialogError(dialog: RemoveDialog, response): void
	{
		const messageBox = dialog.messageBox;
		if (!messageBox?.getPopupWindow().isShown())
		{
			return;
		}

		this.setRemoveDialogBusy(dialog, false);

		const details = this.getResponseErrorMessage(response);
		const errorText = Loc.getMessage('TASKS_SCRUM_EPIC_REMOVE_ERROR');
		const message = details === '' ? errorText : `${errorText}: ${details}`;

		Dom.remove(dialog.content.querySelector('.tasks-scrum-epic-remove-confirm-error'));
		Dom.append(
			Tag.render`<div class="tasks-scrum-epic-remove-confirm-error">${Text.encode(message)}</div>`,
			dialog.content,
		);

		this.announce(message, 'assertive', this.getRemoveDialogSurface(dialog));
		messageBox.getCancelButton().getContainer().focus();
	}

	getRemoveDialogContainer(): HTMLElement
	{
		const listSlider = Type.isFunction(this.sidePanelManager.getSlider)
			? this.sidePanelManager.getSlider(LIST_SIDE_PANEL_ID)
			: null
		;

		return listSlider?.getContainer() ?? document.body;
	}

	getRemoveDialogReturnTarget(row: ?HTMLElement): ?HTMLElement
	{
		const candidates = [
			row?.querySelector('.main-grid-row-action-button'),
			row?.closest('.tasks-scrum-epic-list'),
		];

		return candidates.find((candidate) => this.isFocusTarget(candidate)) ?? null;
	}

	// The row menu of the grid stays open under a dialog and keeps Escape until its closing animation ends.
	closeGridRowMenu(row: ?HTMLElement): Promise<void>
	{
		const gridRow = this.getGrid()?.getRows?.()?.getById?.(row?.dataset.id);
		if (!gridRow?.actionsMenuIsShown?.())
		{
			return Promise.resolve();
		}

		return new Promise((resolve) => {
			const popup = gridRow.getActionsMenu().getPopupWindow();
			popup.subscribeOnce('onAfterClose', () => resolve());
			popup.subscribeOnce('onDestroy', () => resolve());
			gridRow.closeActionsMenu();
		});
	}

	getGridRow(epicId: number): ?HTMLElement
	{
		const grid = Type.isStringFilled(this.gridId) ? document.getElementById(this.gridId) : null;
		if (!grid)
		{
			return null;
		}

		const control = [...grid.querySelectorAll('[data-epic-id]')]
			.find((node) => node.dataset.epicId === String(epicId))
		;

		return control?.closest('tr') ?? null;
	}

	findEpicControl(root: ?HTMLElement, epicId: number | string, action: string): ?HTMLElement
	{
		if (!root)
		{
			return null;
		}

		return [...root.querySelectorAll('button[data-epic-id][data-action]')]
			.find((button) => button.dataset.epicId === String(epicId) && button.dataset.action === action)
			?? null
		;
	}

	getResponseErrorMessage(response): string
	{
		const message = Type.isArray(response?.errors) ? response.errors[0]?.message : '';

		return Type.isStringFilled(message) ? message : '';
	}

	isFocusTarget(element: ?HTMLElement): boolean
	{
		return Type.isElementNode(element)
			&& element !== document.body
			&& element.isConnected
			&& InteractivityChecker.isFocusable(element)
		;
	}

	// An aria-modal surface confines the screen reader to its own subtree, so the shared live region of
	// the page stays unread while it is open: the announcement has to be made inside that surface.
	getModalSurface(): ?HTMLElement
	{
		const container = this.viewSlider?.isOpen?.() ? this.viewSlider.getContainer?.() : null;

		return Type.isElementNode(container) && container.isConnected ? container : null;
	}

	getSurfaceAnnouncer(container: ?HTMLElement): ?LiveAnnouncer
	{
		surfaceAnnouncers.forEach((announcer, node) => {
			if (!node.isConnected)
			{
				announcer.destroy();
				surfaceAnnouncers.delete(node);
			}
		});

		if (!Type.isElementNode(container) || !container.isConnected)
		{
			return null;
		}

		if (!surfaceAnnouncers.has(container))
		{
			surfaceAnnouncers.set(container, new LiveAnnouncer({ container }));
		}

		return surfaceAnnouncers.get(container) ?? null;
	}

	announce(message: string, politeness: string = 'polite', surface: ?HTMLElement = null): void
	{
		const announcer = this.getSurfaceAnnouncer(surface ?? this.getModalSurface());
		if (announcer)
		{
			announcer.announce(message, politeness);

			return;
		}

		LiveAnnouncer.announce(message, politeness);
	}

	getRemoveDialogSurface(dialog: RemoveDialog): ?HTMLElement
	{
		const popup = dialog?.messageBox?.getPopupWindow?.();

		return popup?.isShown?.() ? popup.getPopupContainer?.() : null;
	}

	showTask(taskId: number)
	{
		if (this.pathToTask)
		{
			this.sidePanelManager.open(
				this.pathToTask
					.replace('#action#', 'view')
					.replace('#task_id#', parseInt(taskId, 10))
			);
		}
	}

	subscribeListToEvents()
	{
		this.unsubscribeListFromEvents();

		const namespace = this.getEventNamespace();

		this.listSubscriptions = [
			[`${namespace}:afterAdd`, (event: BaseEvent) => this.onListEpicSaved(event, 'add')],
			[`${namespace}:afterEdit`, (event: BaseEvent) => this.onListEpicSaved(event, 'edit')],
			[`${namespace}:afterRemove`, (event: BaseEvent) => this.onListEpicRemoved(event)],
			['Grid::ready', (event: BaseEvent) => this.onListGridReady(event)],
			['Grid::beforeRequest', (event: BaseEvent) => this.onListGridBeforeRequest(event)],
			['onAjaxSuccess', (event: BaseEvent) => this.onListGridSuccess(event)],
			['onAjaxFailure', (event: BaseEvent) => this.onListGridFailure(event)],
		];

		this.listSubscriptions.forEach(([eventName, handler]) => EventEmitter.subscribe(eventName, handler));
	}

	unsubscribeListFromEvents()
	{
		this.listSubscriptions.forEach(([eventName, handler]) => EventEmitter.unsubscribe(eventName, handler));
		this.listSubscriptions = [];
	}

	releaseList()
	{
		this.unsubscribeListFromEvents();
		this.unbindTasksCounterClicks();
		const data = this.filterSlider?.getData?.();
		if (data?.get(TASKS_OWNER_KEY)?.openId === this.tasksOwnerOpenId)
		{
			data.delete(TASKS_OWNER_KEY);
		}
		this.tasksOwnerOpenId = null;

		const grid = listGrids.get(this.gridId);
		if (grid && this.listContainer?.contains(grid.getContainer?.()))
		{
			listGrids.delete(this.gridId);
		}

		const updates = [
			...(this.listGridRefresh?.updates ?? []),
			...(this.listContentUpdates ?? []),
			this.pendingListUpdate,
		];

		this.listRequestId++;
		this.listGridRefresh = null;
		this.listContentUpdates = null;
		this.pendingListUpdate = null;
		this.listContainer = null;

		updates.forEach((update) => update?.resolve?.(null));
	}

	bindTasksCounterClicks(container: HTMLElement, slider): void
	{
		if (this.tasksCounterClickContainer === container)
		{
			return;
		}

		this.unbindTasksCounterClicks();
		this.tasksCounterClickContainer = container;
		this.tasksCounterClickHandler = (event) => {
			const target = Type.isElementNode(event.target) ? event.target : event.target?.parentElement;
			const control = target?.closest?.('button[data-epic-id][data-action]');
			const action = control?.dataset.action;
			if (
				!container.contains(control)
				|| !['tasks', 'completed-tasks'].includes(action)
				|| !slider.isOpen()
			)
			{
				return;
			}

			const click = {
				slider,
				openId: this.tasksOwnerOpenId,
				groupId: this.groupId,
				epicId: Number(control.dataset.epicId),
				action,
				control,
			};
			pendingTasksCounterClick = click;
			// A click of the user runs the microtasks between its listeners, so the click waits for the next task
			// and the inline handler of the counter still finds it.
			setTimeout(() => {
				if (pendingTasksCounterClick === click)
				{
					pendingTasksCounterClick = null;
				}
			}, 0);
		};
		Event.bind(container, 'click', this.tasksCounterClickHandler, true);
	}

	unbindTasksCounterClicks(): void
	{
		if (this.tasksCounterClickContainer && this.tasksCounterClickHandler)
		{
			Event.unbind(this.tasksCounterClickContainer, 'click', this.tasksCounterClickHandler, true);
		}

		if (pendingTasksCounterClick?.openId === this.tasksOwnerOpenId)
		{
			pendingTasksCounterClick = null;
		}
		this.tasksCounterClickContainer = null;
		this.tasksCounterClickHandler = null;
	}

	isListOpen(): boolean
	{
		return Boolean(this.filterSlider?.isOpen());
	}

	getListRegion(): ?HTMLElement
	{
		const root = this.listContainer ?? this.filterSlider?.getContainer();

		return root?.querySelector('.tasks-scrum-epic-list') ?? null;
	}

	getListCreateButton(): ?HTMLElement
	{
		return this.listContainer?.querySelector('.tasks-scrum-epic-toolbar > button') ?? null;
	}

	getListInitialFocus(): ?HTMLElement
	{
		const region = this.getListRegion();
		const candidates = [
			region?.querySelector('.tasks-scrum-epic-list-error button'),
			this.getListCreateButton(),
			region,
		];

		return candidates.find((candidate) => this.isFocusTarget(candidate)) ?? null;
	}

	hasListGrid(): boolean
	{
		const region = this.getListRegion();

		return Boolean(region && Type.isStringFilled(this.gridId) && region.querySelector(`[id="${this.gridId}"]`));
	}

	onListEpicSaved(event: BaseEvent, kind: 'add' | 'edit')
	{
		const epic = event.getData();

		this.refreshList({ kind, epicId: parseInt(epic?.id, 10) }).catch(() => {});
	}

	onListEpicRemoved(event: BaseEvent): ?Promise
	{
		const region = this.getListRegion();
		if (!this.isListOpen() || !region)
		{
			return null;
		}

		const epicId = String(event.getData()?.id);
		const index = this.getListNameButtons(region).findIndex((button) => button.dataset.epicId === epicId);

		return this.refreshList({ kind: 'remove', index }).catch(() => null);
	}

	onListFilterApply(event: BaseEvent)
	{
		const [filterId] = event?.getCompatData?.() ?? [];

		if (filterId !== this.filterId || !this.isListOpen() || this.hasListGrid())
		{
			return;
		}

		this.refreshList({ kind: 'filter' }).catch(() => {});
	}

	refreshList(update: ListUpdate): Promise<?HTMLElement>
	{
		return new Promise((resolve, reject) => {
			const request: ListUpdate = { ...update, resolve, reject };

			if (!this.isListOpen())
			{
				resolve(null);

				return;
			}

			if (this.hasListGrid())
			{
				this.pendingListUpdate = request;
				this.reloadGrid();

				if (this.pendingListUpdate !== request)
				{
					return;
				}

				this.pendingListUpdate = null;
			}

			this.reloadListContent(request);
		});
	}

	retryList()
	{
		if (this.hasListGrid())
		{
			this.refreshList({ kind: 'refresh' }).catch(() => {});

			return;
		}

		this.reloadListContent({ kind: 'retry' });
	}

	reloadListContent(update: ListUpdate)
	{
		const slider = this.filterSlider;
		const region = this.getListRegion();
		if (!slider?.isOpen() || !region)
		{
			update.resolve?.(null);

			return;
		}

		const requestId = ++this.listRequestId;
		const isCurrent = () => requestId === this.listRequestId && this.filterSlider === slider && slider.isOpen();

		Dom.attr(region, 'aria-busy', 'true');
		if (update.kind === 'retry')
		{
			this.announce(Loc.getMessage('TASKS_SCRUM_EPIC_LIST_LOADING'));
		}

		Promise.all([
			this.filterData ? null : this.createFilterContent(),
			this.createListContent(),
		])
			.then(() => {
				if (!isCurrent())
				{
					update.resolve?.(null);

					return null;
				}

				this.listContentUpdates = [update];

				const event = { getSlider: () => slider };
				if (this.filter || !this.filterData?.html)
				{
					return this.onLoadList(event);
				}

				this.filterInitialization = null;

				return this.onLoadFilter(event);
			})
			.catch((response) => {
				if (!isCurrent())
				{
					update.resolve?.(null);

					return;
				}

				this.listContentUpdates = null;
				this.failListUpdate([update], response, 'load');
			})
		;
	}

	onListGridReady(event: BaseEvent)
	{
		const [grid] = event.getCompatData() ?? [];
		const region = this.getListRegion();

		if (grid?.getContainerId?.() === this.gridId && region?.contains(grid.getContainer?.()))
		{
			listGrids.set(this.gridId, grid);
		}
	}

	onListGridBeforeRequest(event: BaseEvent)
	{
		const [, eventArgs] = event.getCompatData() ?? [];
		const region = this.getListRegion();
		if (eventArgs?.gridId !== this.gridId || !this.isListOpen() || !region)
		{
			return;
		}

		const update = this.pendingListUpdate ?? { kind: eventArgs.data?.apply_filter === 'Y' ? 'filter' : 'refresh' };
		this.pendingListUpdate = null;

		this.onBeforeGridRequest(event);

		const refresh: ListGridRefresh = this.listGridRefresh ?? { pending: 0, updates: [], focusedControl: null };
		refresh.pending++;
		refresh.updates.push(update);
		refresh.focusedControl = this.getFocusedListControl(region);
		this.listGridRefresh = refresh;

		Dom.attr(region, 'aria-busy', 'true');
	}

	onListGridSuccess(event: BaseEvent)
	{
		const [response, config] = event.getCompatData() ?? [];
		if (this.isListGridRequest(config))
		{
			this.finishListGridRefresh(this.parseListGridResponse(response));
		}
	}

	onListGridFailure(event: BaseEvent)
	{
		const config = event.getCompatData()?.[2];
		if (this.isListGridRequest(config))
		{
			this.finishListGridRefresh({ status: 'error', errors: [] });
		}
	}

	isListGridRequest(config): boolean
	{
		if (!this.listGridRefresh || !Type.isStringFilled(config?.url))
		{
			return false;
		}

		try
		{
			return new URL(config.url, window.location.href).searchParams.get('grid_id') === this.gridId;
		}
		catch
		{
			return false;
		}
	}

	parseListGridResponse(response): { status: 'success' | 'empty' | 'error', errors?: Array }
	{
		const text = Type.isString(response) ? response.trim() : '';
		if (!text.startsWith('{'))
		{
			return { status: 'success' };
		}

		try
		{
			const json = JSON.parse(text);
			if (json?.status === 'error')
			{
				return { status: 'error', errors: Type.isArray(json.errors) ? json.errors : [] };
			}

			if (json?.status === 'success' && !Type.isStringFilled(json.data))
			{
				return { status: 'empty' };
			}
		}
		catch
		{
			return { status: 'success' };
		}

		return { status: 'success' };
	}

	finishListGridRefresh(result: { status: string, errors?: Array })
	{
		const refresh = this.listGridRefresh;
		refresh.pending--;
		if (refresh.pending > 0)
		{
			return;
		}

		this.listGridRefresh = null;

		const region = this.getListRegion();
		if (!region)
		{
			refresh.updates.forEach((update) => update.resolve?.(null));

			return;
		}

		if (result.status === 'error')
		{
			this.getGrid()?.tableUnfade?.();
			this.failListUpdate(refresh.updates, result, 'update');

			return;
		}

		Dom.remove(region.querySelector('.tasks-scrum-epic-list-error'));

		if (result.status === 'empty')
		{
			Dom.clean(region);
			Dom.append(this.renderListBlank(), region);
		}
		else
		{
			this.prepareTagsList(region);
		}

		this.completeListUpdate(refresh.updates, refresh.focusedControl);
	}

	completeListUpdate(updates: Array<ListUpdate>, focusedControl: ?{ epicId: string, action: string } = null)
	{
		const region = this.getListRegion();
		if (!region)
		{
			updates.forEach((update) => update.resolve?.(null));

			return;
		}

		const update = updates[updates.length - 1];

		Dom.attr(region, 'aria-busy', 'false');

		const message = this.getListUpdateMessage(update.kind, region);
		if (message !== '')
		{
			this.announce(message);
		}

		const target = this.getListUpdateFocusTarget(update, region, focusedControl);
		if (target && update.kind !== 'remove')
		{
			target.focus();
		}

		updates.forEach((item) => item.resolve?.(target));
	}

	failListUpdate(updates: Array<ListUpdate>, response, phase: 'load' | 'update', announce: boolean = true)
	{
		const region = this.getListRegion();
		if (!region)
		{
			updates.forEach((update) => update.reject?.(response));

			return;
		}

		const message = phase === 'load'
			? Loc.getMessage('TASKS_SCRUM_EPIC_LIST_LOAD_ERROR')
			: Loc.getMessage('TASKS_SCRUM_EPIC_LIST_UPDATE_ERROR')
		;

		Dom.attr(region, 'aria-busy', 'false');
		Dom.remove(region.querySelector('.tasks-scrum-epic-list-error'));

		if (!this.hasListGrid())
		{
			Dom.clean(region);
		}

		const errorNode = this.renderListError(message, this.getResponseErrorMessage(response));
		Dom.prepend(errorNode, region);

		if (announce && this.isListOpen())
		{
			this.announce(message, 'assertive');
		}

		if (this.isListFocusLost())
		{
			errorNode.querySelector('button')?.focus();
		}

		updates.forEach((update) => update.reject?.(response));
	}

	getListUpdateMessage(kind: string, region: HTMLElement): string
	{
		if (['add', 'edit', 'remove'].includes(kind))
		{
			return '';
		}

		const count = this.getListRowsCount(region);
		if (kind === 'initial' || kind === 'retry')
		{
			return Loc.getMessage('TASKS_SCRUM_EPIC_LIST_LOADED', { '#COUNT#': count });
		}

		if (count === 0)
		{
			return Loc.getMessage('TASKS_SCRUM_EPIC_LIST_NOT_FOUND');
		}

		// The grid reads one row more than a page and knows no total, so a result of several pages is told by its page.
		const page = parseInt(region.querySelector('.main-ui-pagination-active')?.textContent, 10);
		if (page > 0)
		{
			return Loc.getMessage('TASKS_SCRUM_EPIC_LIST_PAGE_LOADED', { '#PAGE#': page, '#COUNT#': count });
		}

		if (kind === 'filter')
		{
			return Loc.getMessage('TASKS_SCRUM_EPIC_LIST_FOUND', { '#COUNT#': count });
		}

		return Loc.getMessage('TASKS_SCRUM_EPIC_LIST_UPDATED', { '#COUNT#': count });
	}

	getListUpdateFocusTarget(
		update: ListUpdate,
		region: HTMLElement,
		focusedControl: ?{ epicId: string, action: string },
	): ?HTMLElement
	{
		if (update.kind === 'initial')
		{
			return null;
		}

		if (update.kind === 'remove')
		{
			// The confirmation dialog keeps the list inert until it closes and restores the focus itself.
			const buttons = this.getListNameButtons(region);
			const index = update.index ?? -1;

			return [buttons[index], buttons[index - 1], this.getListCreateButton()]
				.find((candidate) => Type.isElementNode(candidate) && candidate.isConnected)
				?? null
			;
		}

		let candidates = [];
		if (update.kind === 'add' || update.kind === 'edit')
		{
			candidates = this.canMoveListFocusAfterSave()
				? [this.findEpicControl(region, update.epicId, 'view'), region]
				: []
			;
		}
		else if (this.isListFocusLost())
		{
			candidates = [
				focusedControl ? this.findEpicControl(region, focusedControl.epicId, focusedControl.action) : null,
				region,
			];
		}

		return candidates.find((candidate) => this.isFocusTarget(candidate)) ?? null;
	}

	getListRowsCount(region: HTMLElement): number
	{
		return region.querySelectorAll('tr.main-grid-row-body:not(.main-grid-not-count):not(.main-grid-row-empty)').length;
	}

	getListNameButtons(region: HTMLElement): Array<HTMLElement>
	{
		return [...region.querySelectorAll('button[data-epic-id][data-action="view"]')];
	}

	getFocusedListControl(region: HTMLElement): ?{ epicId: string, action: string }
	{
		const activeElement = document.activeElement;
		if (!region.contains(activeElement) || !activeElement.dataset?.epicId || !activeElement.dataset?.action)
		{
			return null;
		}

		return { epicId: activeElement.dataset.epicId, action: activeElement.dataset.action };
	}

	isListFocusLost(): boolean
	{
		const activeElement = document.activeElement;

		return !Type.isElementNode(activeElement)
			|| activeElement === document.body
			|| !activeElement.isConnected
			|| activeElement === this.filterSlider?.getContainer()
		;
	}

	canMoveListFocusAfterSave(): boolean
	{
		const slider = this.filterSlider;
		if (!slider?.isOpen())
		{
			return false;
		}

		const topSlider = Type.isFunction(this.sidePanelManager.getTopSlider)
			? this.sidePanelManager.getTopSlider()
			: slider
		;
		if (topSlider && topSlider !== slider)
		{
			return false;
		}

		if (this.isListFocusLost())
		{
			return true;
		}

		const activeElement = document.activeElement;

		return slider.getContainer().contains(activeElement) && !activeElement.closest('.tasks-scrum-epic-filter');
	}

	subscribeViewToEvents()
	{
		this.unsubscribeViewFromEvents();

		this.viewEditHandler = (baseEvent: BaseEvent) => {
			Epic.showEdit(this.groupId, baseEvent.getData());
		};

		EventEmitter.subscribe(`${this.getEventNamespace()}:openEdit`, this.viewEditHandler);
	}

	unsubscribeViewFromEvents()
	{
		if (this.viewEditHandler)
		{
			EventEmitter.unsubscribe(`${this.getEventNamespace()}:openEdit`, this.viewEditHandler);
			this.viewEditHandler = null;
		}
	}

	releaseView(event)
	{
		if (event.getSlider() !== this.viewSlider)
		{
			return;
		}

		this.unsubscribeViewFromEvents();
		this.viewRequestId += 1;
		this.viewSlider = null;
		this.viewRoot = null;
	}

	captureViewContext(): ViewContext
	{
		const parentSlider = Type.isFunction(this.sidePanelManager.getTopSlider)
			? this.sidePanelManager.getTopSlider()
			: null
		;
		const listRegion = this.getViewListRegion(parentSlider);
		const activeElement = document.activeElement;
		const isInitiator = Boolean(listRegion)
			&& listRegion.contains(activeElement)
			&& activeElement.dataset.epicId === String(this.epicId)
			&& activeElement.dataset.action === 'view'
			&& this.isFocusTarget(activeElement)
		;

		return {
			generation: 0,
			parentSlider: isInitiator ? parentSlider : null,
			initiator: isInitiator ? activeElement : null,
			epicId: String(this.epicId),
			action: 'view',
		};
	}

	getViewListRegion(slider: ?Object): ?HTMLElement
	{
		return slider?.getContainer()?.querySelector('.tasks-scrum-epic-list') ?? null;
	}

	// The side panel asks for it once the trap is released, the list is interactive again by then.
	getViewReturnTarget(): ?HTMLElement
	{
		const { parentSlider, initiator, epicId, action } = this.viewContext;
		const listRegion = this.getViewListRegion(parentSlider);
		if (!listRegion)
		{
			return null;
		}

		return [initiator, this.findEpicControl(listRegion, epicId, action), listRegion]
			.find((candidate) => this.isFocusTarget(candidate) && listRegion.contains(candidate))
			?? null
		;
	}

	onCloseViewComplete(event)
	{
		const slider = event.getSlider();
		if (slider !== this.viewSlider)
		{
			return;
		}

		const isReturnForbidden = this.viewEditRequested
			|| (this.viewContext.initiator && !this.canReturnFromView(slider))
		;

		if (isReturnForbidden)
		{
			slider.getFocusTrap().setRestoreFocus(false);
		}
	}

	canReturnFromView(slider): boolean
	{
		const { parentSlider, generation } = this.viewContext;
		if (!parentSlider?.isOpen() || generation !== viewGeneration)
		{
			return false;
		}

		const topSlider = Type.isFunction(this.sidePanelManager.getTopSlider)
			? this.sidePanelManager.getTopSlider()
			: parentSlider
		;
		if (topSlider !== parentSlider)
		{
			return false;
		}

		const activeElement = document.activeElement;

		return !Type.isElementNode(activeElement)
			|| activeElement === document.body
			|| !activeElement.isConnected
			|| slider.getOverlay().contains(activeElement)
		;
	}

	openEditFromView()
	{
		const slider = this.viewSlider;
		if (!slider?.isOpen() || !this.canEditFromView())
		{
			return;
		}

		this.viewEditRequested = true;

		const isClosing = slider.close(false, () => {
			EventEmitter.emit(`${this.getEventNamespace()}:openEdit`, this.epicId);
		});

		if (!isClosing)
		{
			this.viewEditRequested = false;
		}
	}

	// Both reads and the mounting end in ready, empty or error. The answers of a closed or reloaded view are dropped.
	loadView()
	{
		const slider = this.viewSlider;
		const root = this.viewRoot;
		if (!slider?.isOpen() || !root)
		{
			return;
		}

		const requestId = ++this.viewRequestId;
		const isCurrent = () => requestId === this.viewRequestId && this.viewSlider === slider && slider.isOpen();

		this.viewState = 'loading';
		this.viewCanEdit = false;
		this.updateViewEditButton();
		Dom.attr(root, 'aria-busy', 'true');
		Dom.clean(root);
		Dom.append(this.renderViewLoading(), root);

		Promise.all([this.getEpic(), this.getEpicFiles()])
			.then(([epicResponse, filesResponse]) => {
				if (!isCurrent())
				{
					return null;
				}

				this.viewCanEdit = epicResponse.data?.canEdit === true;

				return this.mountView(root, epicResponse.data, filesResponse.data?.html);
			})
			.then(() => {
				if (isCurrent())
				{
					this.finishViewLoad(slider, root);
				}
			})
			.catch((response) => {
				if (isCurrent())
				{
					this.failViewLoad(slider, root, response);
				}
			})
		;
	}

	retryView()
	{
		const slider = this.viewSlider;
		if (!slider?.isOpen() || !this.viewRoot)
		{
			return;
		}

		// The retry button disappears with the error, the container keeps the focus inside the view meanwhile.
		if (this.viewRoot.contains(document.activeElement))
		{
			slider.getFocusTrap().focusContainer();
		}

		this.loadView();
	}

	// Runtime.html runs the scripts the server markup relies on: the video player, the inline disk files, the viewer.
	mountView(root: HTMLElement, epic: EpicType, filesHtml: ?string): ?Promise
	{
		const files = Type.isStringFilled(filesHtml?.trim()) ? filesHtml : '';
		const description = this.isViewDescriptionEmpty(epic.description) ? '' : epic.description;
		const form = this.renderViewForm(epic, description !== '', files !== '');

		Dom.clean(root);
		Dom.append(form, root);

		const areas = [
			[form.querySelector('.tasks-scrum-epic-j4-view-description'), description],
			[form.querySelector('.tasks-scrum-epic-j4-view-files'), files],
		].filter(([area]) => area);

		return areas.length > 0
			? Promise.all(areas.map(([area, html]) => Runtime.html(area, html)))
			: null
		;
	}

	finishViewLoad(slider, root: HTMLElement)
	{
		this.viewState = root.querySelector('section') ? 'ready' : 'empty';
		this.updateViewEditButton();
		Dom.attr(root, 'aria-busy', 'false');

		if (this.isViewFocusFree(slider))
		{
			slider.getFocusTrap().applyInitialFocus();
		}
	}

	failViewLoad(slider, root: HTMLElement, response)
	{
		const message = Loc.getMessage('TASKS_SCRUM_EPIC_J4_LOAD_ERROR');

		this.viewState = 'error';
		this.viewCanEdit = false;
		this.updateViewEditButton();
		Dom.clean(root);
		Dom.append(this.renderViewError(message, this.getResponseErrorMessage(response)), root);
		Dom.attr(root, 'aria-busy', 'false');

		if (this.isViewFocusFree(slider))
		{
			slider.getFocusTrap().applyInitialFocus();
		}
		else
		{
			this.announce(message, 'assertive');
		}
	}

	isViewRead(): boolean
	{
		return this.viewState === 'ready' || this.viewState === 'empty';
	}

	// The edit form reads the epic again, so it is offered only for an epic the view has read.
	canEditFromView(): boolean
	{
		return this.isViewRead() && this.viewCanEdit;
	}

	updateViewEditButton()
	{
		const container = this.viewEditButton?.getContainer();
		if (container)
		{
			Dom.style(container, 'display', this.canEditFromView() ? null : 'none');
		}
	}

	isViewFocusFree(slider): boolean
	{
		const activeElement = document.activeElement;

		return !Type.isElementNode(activeElement)
			|| activeElement === document.body
			|| !activeElement.isConnected
			|| activeElement === slider.getContainer()
		;
	}

	getViewInitialFocus(): ?HTMLElement
	{
		if (this.viewState === 'error')
		{
			return this.viewRoot?.querySelector('.tasks-scrum-epic-j4-view-error button') ?? null;
		}

		if (this.isViewRead())
		{
			return this.viewRoot?.querySelector('.tasks-scrum-epic-j4-view-name') ?? null;
		}

		return null;
	}

	reloadSidePanel(sidePanelId?: string)
	{
		if (Type.isUndefined(sidePanelId))
		{
			this.sidePanelManager.reload();
		}
		else
		{
			const openSliders = this.sidePanelManager.getOpenSliders();
			if (openSliders.length > 0)
			{
				openSliders.forEach((slider) => {
					if (slider.getUrl() === sidePanelId)
					{
						slider.reload();
					}
				});
			}
		}
	}

	createAddContent(): Promise
	{
		return new Promise((resolve, reject) => {
			ajax.runAction(
				'bitrix:tasks.scrum.epic.getDescriptionEditor',
				{
					data: {
						groupId: this.groupId,
						editorId: this.id
					}
				}
			)
				.then((response) => {
					this.formData = response.data;
					resolve(this.renderAddForm());
				})
				.catch((response) => {
					this.requestSender.showErrorAlert(response);
				})
			;
		});
	}

	createListContent(): Promise
	{
		return new Promise((resolve, reject) => {
			ajax.runAction(
				'bitrix:tasks.scrum.epic.list',
				{
					data: {
						groupId: this.groupId,
						gridId: this.gridId
					}
				}
			)
				.then((response) => {
					this.listData = response.data;
					resolve(this.renderList());
				})
				.catch(reject)
			;
		});
	}

	createFilterContent(): Promise
	{
		return new Promise((resolve, reject) => {
			ajax.runAction(
				'bitrix:tasks.scrum.epic.filter.get',
				{
					data: {
						groupId: this.groupId,
						gridId: this.gridId,
					}
				}
			)
				.then((response) => {
					this.filterData = response.data;
					resolve(this.renderFilter())
				})
				.catch(reject);
		})
	}

	createTasksListContent(): HTMLElement
	{
		this.tasksRoot = this.renderTasksList();
		this.tasksClickHandler = (event) => this.onTaskNameClick(event);
		Event.bind(this.tasksRoot, 'click', this.tasksClickHandler);

		return this.tasksRoot;
	}

	// Where a lost focus is restored, a removed page link hands the focus to the last control the user left in the panel,
	// the busy list or the close button of the panel, before the page is mounted; restoreTasksFocus places it once
	// the list is ready.
	bindTasksRestoreFocusGuard(container: ?HTMLElement): void
	{
		this.releaseTasksRestoreFocusGuard();
		if (!container)
		{
			return;
		}

		this.tasksRestoreFocusContainer = container;
		this.tasksRestoreFocusGuard = (event) => {
			if (this.getTasksRegion()?.getAttribute('aria-busy') === 'true')
			{
				event.preventDefault();
			}
		};
		Event.bind(container, RESTORE_FOCUS_EVENT, this.tasksRestoreFocusGuard);
	}

	releaseTasksRestoreFocusGuard(): void
	{
		if (this.tasksRestoreFocusContainer && this.tasksRestoreFocusGuard)
		{
			Event.unbind(this.tasksRestoreFocusContainer, RESTORE_FOCUS_EVENT, this.tasksRestoreFocusGuard);
		}
		this.tasksRestoreFocusContainer = null;
		this.tasksRestoreFocusGuard = null;
	}

	// The list shows its loading the way the epic view does, under the old page; the result is announced on its own.
	setTasksBusy(region: HTMLElement, busy: boolean): void
	{
		Dom.attr(region, 'aria-busy', busy ? 'true' : 'false');
		if (!busy)
		{
			Dom.remove(this.tasksLoader);
		}
		else if (Type.isElementNode(this.tasksLoader) && !this.tasksLoader.isConnected)
		{
			Dom.insertAfter(this.tasksLoader, region);
		}
	}

	getTasksRegion(): ?HTMLElement
	{
		return this.tasksRoot?.querySelector('.tasks-scrum-epic-j4-tasks-results') ?? null;
	}

	// A screen reader names a busy focus target busy, so the slider keeps the focus until the first page is mounted
	// and restoreTasksFocus moves it to the region.
	getTasksListInitialFocus(): ?HTMLElement
	{
		const region = this.getTasksRegion();

		return region?.getAttribute('aria-busy') === 'true' ? null : region;
	}

	loadTasksList(initial: boolean = true): Promise
	{
		const slider = this.tasksSlider;
		const region = this.getTasksRegion();
		if (!slider?.isOpen() || !region)
		{
			return Promise.resolve();
		}

		const generation = ++this.tasksRequestGeneration;
		const focusToken = this.captureTasksFocus();
		this.setTasksBusy(region, true);

		return this.requestTasksPage(this.tasksPage, {}, generation, focusToken, initial);
	}

	isTasksRequestCurrent(generation: number, slider): boolean
	{
		const active = activeTasksLists.get(this.groupId);

		return this.tasksSlider === slider && slider?.isOpen()
			&& this.tasksRequestGeneration === generation && (!active || active === this)
		;
	}

	requestTasksPage(page: number, data: Object, generation: number, focusToken, initial: boolean = false): Promise
	{
		const slider = this.tasksSlider;
		const requestData = { ...data };
		for (const key of ['grid_id', 'internal', 'grid_action', 'action'])
		{
			delete requestData[key];
		}
		Object.assign(requestData, {
			groupId: this.groupId,
			epicId: this.epicId,
			gridId: this.gridId,
			completed: this.tasksCompleted ? 'Y' : 'N',
		});

		return ajax.runAction('bitrix:tasks.scrum.epic.getTasksList', {
			method: 'POST',
			data: requestData,
			getParameters: { 'tasks-lists-navigation': `page-${page}` },
		}).then((response) => {
			if (!this.isTasksRequestCurrent(generation, slider))
			{
				return null;
			}

			if (response.data === '' && page > 1)
			{
				this.tasksPage = 1;

				return this.requestTasksPage(1, data, generation, focusToken);
			}

			if (response.data !== '' && !Type.isStringFilled(response.data?.html))
			{
				throw new Error('Invalid task list response');
			}

			return this.commitTasksResponse(response.data, generation, slider, focusToken, initial);
		}).catch(() => {
			if (this.isTasksRequestCurrent(generation, slider))
			{
				this.captureOwnedTasksGrid();
				this.destroyOwnedTasksGrid();
				this.showTasksError('TASKS_SCRUM_EPIC_J4_LOAD_ERROR', true);
				this.restoreTasksFocus(focusToken, slider);
				this.announceTasksResult(Loc.getMessage('TASKS_SCRUM_EPIC_J4_LOAD_ERROR'), 'assertive', generation, slider);
			}
		});
	}

	announceTasksResult(message: string, politeness: string, generation: number, slider): void
	{
		const container = slider.getContainer();
		// A live region inserted right before its first update is not heard either, so it is put in place now.
		this.getSurfaceAnnouncer(container);
		setTimeout(() => {
			if (this.isTasksRequestCurrent(generation, slider))
			{
				this.announce(message, politeness, container);
			}
		}, TASKS_RESULT_ANNOUNCE_DELAY);
	}

	commitTasksResponse(data, generation: number, slider, focusToken, initial: boolean): Promise
	{
		const commit = async () => {
			if (!this.isTasksRequestCurrent(generation, slider))
			{
				return;
			}
			const region = this.getTasksRegion();
			if (!region)
			{
				return;
			}
			this.destroyOwnedTasksGrid();
			Dom.clean(region);
			if (data === '')
			{
				const emptyKey = this.tasksCompleted
					? 'TASKS_SCRUM_EPIC_J4_NO_COMPLETED_TASKS'
					: 'TASKS_SCRUM_EPIC_J4_NO_TASKS'
				;
				Dom.append(Tag.render`<div>${Text.encode(Loc.getMessage(emptyKey))}</div>`, region);
				if (this.isTasksRequestCurrent(generation, slider))
				{
					this.setTasksBusy(region, false);
					this.restoreTasksFocus(focusToken, slider);
					this.announceTasksResult(Loc.getMessage(emptyKey), 'polite', generation, slider);
				}

				return;
			}

			await Runtime.html(region, data.html);
			if (!this.isTasksRequestCurrent(generation, slider))
			{
				this.captureOwnedTasksGrid();
				this.destroyOwnedTasksGrid();

				return;
			}
			this.captureOwnedTasksGrid();
			this.setTasksBusy(region, false);
			this.restoreTasksFocus(focusToken, slider);
			if (!initial)
			{
				const count = this.getListRowsCount(region);
				this.announceTasksResult(
					Loc.getMessage('TASKS_SCRUM_EPIC_J4_TASKS_UPDATED').replace('#COUNT#', count),
					'polite',
					generation,
					slider,
				);
			}
		};
		const pending = this.tasksMount.then(commit);
		this.tasksMount = pending.catch(() => {});

		return pending;
	}

	captureOwnedTasksGrid(): void
	{
		const grid = BX.Main?.gridManager?.getInstanceById?.(this.gridId);
		if (this.getTasksRegion()?.contains(grid?.getContainer?.()))
		{
			this.tasksOwnedGrid = grid;
		}
	}

	destroyOwnedTasksGrid(): void
	{
		const grid = this.tasksOwnedGrid;
		if (!grid)
		{
			return;
		}
		this.finishOwnedTasksGridLoad();
		if (BX.Main?.gridManager?.getInstanceById?.(this.gridId) === grid)
		{
			BX.Main.gridManager.destroy(this.gridId);
		}
		this.tasksOwnedGrid = null;
	}

	finishOwnedTasksGridLoad(): void
	{
		const grid = this.tasksOwnedGrid;
		grid?.tableUnfade?.();
		const links = grid?.getPagination?.()?.getLinks?.() ?? [];
		for (const link of links)
		{
			if (link.isLoad?.())
			{
				link.unload();
			}
		}
	}

	captureTasksFocus()
	{
		const region = this.getTasksRegion();
		const active = document.activeElement;

		return {
			element: active,
			taskId: region?.contains(active) ? active?.closest?.('button[data-task-id]')?.dataset.taskId : null,
			inside: region?.contains(active),
		};
	}

	restoreTasksFocus(token, slider): void
	{
		const region = this.getTasksRegion();
		const active = document.activeElement;
		if (!region || this.sidePanelManager.getTopSlider?.() !== slider
			|| (active?.isConnected && active !== document.body && active !== token.element
				&& active !== region && active !== slider.getContainer()))
		{
			return;
		}

		if (token.taskId)
		{
			const replacement = [...region.querySelectorAll('button[data-task-id][data-action="open-task"]')]
				.find((button) => button.dataset.taskId === token.taskId);
			if (replacement)
			{
				replacement.focus();

				return;
			}
		}

		if (!active?.isConnected || active === document.body || token.inside || active === slider.getContainer())
		{
			region.focus();
		}
	}

	showTasksError(messageKey: string, retry: boolean): void
	{
		const region = this.getTasksRegion();
		if (!region)
		{
			return;
		}

		this.setTasksBusy(region, false);
		Dom.clean(region);
		const error = Tag.render`
			<div class="tasks-scrum-epic-j4-tasks-error">
				<div>${Text.encode(Loc.getMessage(messageKey))}</div>
			</div>
		`;
		if (retry)
		{
			const retryButton = Tag.render`
				<button type="button" class="ui-btn ui-btn-primary">
					${Text.encode(Loc.getMessage('TASKS_SCRUM_EPIC_J4_RETRY'))}
				</button>
			`;
			// The error and its button stay in place inside the busy list until the answer, so the retry runs once.
			let retried = false;
			Event.bind(retryButton, 'click', () => {
				if (!retried)
				{
					retried = true;
					this.loadTasksList(false);
				}
			});
			Dom.append(retryButton, error);
		}
		Dom.append(error, region);
	}

	// The view opens busy at once, the epic is read and mounted by onLoadViewForm.
	createViewContent(): HTMLElement
	{
		this.viewState = 'loading';
		this.viewCanEdit = false;
		this.viewRoot = Tag.render`<div class="tasks-scrum-epic-j4-view" aria-busy="true"></div>`;
		Dom.append(this.renderViewLoading(), this.viewRoot);

		return this.viewRoot;
	}

	createEditContent(): Promise
	{
		return new Promise((resolve, reject) => {
			this.getEpic().then((response) => {
				const epic: EpicType = response.data;
				ajax.runAction(
					'bitrix:tasks.scrum.epic.getDescriptionEditor',
					{
						data: {
							groupId: this.groupId,
							editorId: this.id,
							epicId: epic.id,
							text: epic.description
						}
					}
				)
					.then((response) => {
						this.currentEpic = epic;
						this.formData = response.data;
						resolve(this.renderEditForm(epic));
					})
					.catch((response) => {
						this.requestSender.showErrorAlert(response);
					})
				;
			});
		});
	}

	// The list is rendered busy at once, the filter and the grid are mounted by onLoadFilter once the data arrives.
	createContainerContent(): Promise<HTMLElement>
	{
		const slider = this.filterSlider;
		const container = this.renderContainer(this.renderFilter(), this.renderList());

		this.listContentLoading = Promise.all([
			this.createFilterContent(),
			this.createListContent(),
		])
			.catch((response) => {
				if (this.filterSlider !== slider || this.listContainer !== container)
				{
					return;
				}

				this.listData = null;
				this.failListUpdate([], response, 'load');

				if (document.activeElement === this.getListCreateButton())
				{
					container.querySelector('.tasks-scrum-epic-list-error button')?.focus();
				}
			})
		;

		return Promise.resolve(container);
	}

	getEpic(): Promise
	{
		return new Promise((resolve, reject) => {
			ajax.runAction(
				'bitrix:tasks.scrum.epic.getEpic',
				{
					data: {
						groupId: this.groupId,
						epicId: this.epicId
					}
				}
			).then(resolve, reject);
		});
	}

	getEpicFiles(): Promise
	{
		return Promise.resolve(ajax.runAction('bitrix:tasks.scrum.epic.getEpicFiles', {
			data: {
				groupId: this.groupId,
				epicId: this.epicId,
			},
		}));
	}

	onLoadAddForm(event)
	{
		this.sidePanel = event.getSlider();

		const descriptionContainer = this.form?.querySelector('.tasks-scrum-epic-form-description');

		if (!descriptionContainer || Type.isUndefined(this.formData.html))
		{
			return;
		}

		this.renderEditor(descriptionContainer);
	}

	onSaveAddForm()
	{
		if (this.isSaving)
		{
			return;
		}

		if (!this.isEditorReady())
		{
			this.showSaveBlockedAlert();

			return;
		}

		this.isSaving = true;
		this.saveButton?.setWaiting();

		ajax.runAction(
			'bitrix:tasks.scrum.epic.createEpic',
			{
				data: this.getRequestData()
			}
		)
			.then((response: ResponseAfter) => {
				this.isSaving = false;
				this.sidePanel.close(false, () => {
					EventEmitter.emit(this.getEventNamespace() + ':' + 'afterAdd', response.data);

					const notifyMessage = Loc.getMessage('TASKS_SCRUM_ADD_EPIC_NOTIFY');

					UI.Notification.Center.notify({
						content: notifyMessage,
					});
					this.announce(notifyMessage);
				});
			})
			.catch((response) => {
				this.isSaving = false;
				this.saveButton?.setWaiting(false);
				this.requestSender.showErrorAlert(response, null, this.getErrorAlertOptions());
			})
		;
	}

	onLoadFilter(event)
	{
		const contentLoading = this.listContentLoading;
		if (contentLoading)
		{
			return contentLoading.then(() => {
				if (this.listContentLoading === contentLoading)
				{
					this.listContentLoading = null;
				}

				return this.onLoadFilter(event);
			});
		}

		const slider = event.getSlider();
		if (this.filterSlider !== slider || !slider.isOpen() || !this.filterData?.html)
		{
			return Promise.resolve();
		}

		if (this.filterInitialization)
		{
			return this.filterInitialization;
		}

		const { html, assets = {} } = this.filterData;
		const filterContainer = slider.getContainer().querySelector('.tasks-scrum-epic-filter');

		const isCurrentSlider = () => this.filterSlider === slider
			&& slider.isOpen()
			&& this.filterInitialization === initialization;

		const initialization = new Promise((resolve, reject) => {
			// eslint-disable-next-line @bitrix24/bitrix24-rules/no-bx
			BX.load([...(assets.js || []), ...(assets.css || [])], resolve, document, reject);
		})
			.then(() => {
				if (isCurrentSlider())
				{
					return Runtime.html(filterContainer, html);
				}

				return null;
			})
			.then(() => {
				if (isCurrentSlider())
				{
					this.filter = new Filter({
						filterId: this.filterId,
						onApply: (applyEvent: BaseEvent) => this.onListFilterApply(applyEvent),
					});

					return this.onLoadList(event);
				}

				return null;
			})
			.catch((response) => {
				if (isCurrentSlider())
				{
					this.requestSender.showErrorAlert(response ?? {
						errors: [{ message: Loc.getMessage('TSE_ERROR_POPUP_TITLE') }],
					});

					const updates = this.listContentUpdates ?? [];
					this.listContentUpdates = null;
					this.failListUpdate(updates, null, 'load', false);
				}
			})
		;

		this.filterInitialization = initialization;

		return initialization;
	}

	// The add form opened from the list lives on the same instance and owns this.sidePanel, the list keeps to its slider.
	onLoadList(event)
	{
		const slider = event.getSlider();
		const initialization = this.filterInitialization;

		const listContainer = slider.getContainer().querySelector('.tasks-scrum-epic-list');
		const updates = this.listContentUpdates ?? [{ kind: 'initial' }];
		this.listContentUpdates = null;

		if (this.listData === null)
		{
			updates.forEach((update) => update.resolve?.(null));

			return Promise.resolve();
		}

		if (Type.isStringFilled(this.pathToTask) && slider.getData?.())
		{
			this.tasksOwnerOpenId ??= Text.getRandom();
			slider.getData().set(TASKS_OWNER_KEY, {
				groupId: this.groupId,
				pathToTask: this.pathToTask,
				openId: this.tasksOwnerOpenId,
			});
			this.bindTasksCounterClicks(listContainer, slider);
		}

		if (Type.isUndefined(this.listData.html))
		{
			Dom.clean(listContainer);
			Dom.append(this.renderListBlank(), listContainer);
			this.completeListUpdate(updates);
		}
		else
		{
			return Runtime.html(listContainer, this.listData.html)
				.then(() => {
					if (
						this.filterSlider !== slider
						|| this.filterInitialization !== initialization
						|| !slider.isOpen()
					)
					{
						updates.forEach((update) => update.resolve?.(null));

						return;
					}

					this.prepareTagsList(listContainer);
					this.completeListUpdate(updates);
				})
			;
		}

		return Promise.resolve();
	}

	onLoadTasksList(event)
	{
		this.tasksSlider = event.getSlider();
		if (this.tasksCloseRequested)
		{
			this.tasksSlider.close();

			return Promise.resolve();
		}
		this.bindTasksRestoreFocusGuard(this.tasksSlider.getContainer?.());
		this.tasksSubscriptions = [
			['Grid::ready', (gridEvent: BaseEvent) => {
				const [grid] = gridEvent.getCompatData() ?? [];
				if (grid?.getContainerId?.() === this.gridId
					&& this.getTasksRegion()?.contains(grid.getContainer?.()))
				{
					this.tasksOwnedGrid = grid;
				}
			}],
			['Grid::beforeRequest', (gridEvent: BaseEvent) => this.onTasksGridBeforeRequest(gridEvent)],
		];
		this.tasksSubscriptions.forEach(([name, handler]) => EventEmitter.subscribe(name, handler));

		return this.loadTasksList();
	}

	onTasksGridBeforeRequest(event: BaseEvent): void
	{
		const [data, eventArgs] = event.getCompatData() ?? [];
		const grid = data?.getParent?.();
		const region = this.getTasksRegion();
		if (!grid || grid !== this.tasksOwnedGrid || !this.tasksSlider?.isOpen() || !eventArgs || !region)
		{
			return;
		}
		eventArgs.cancelRequest = true;
		this.finishOwnedTasksGridLoad();
		// The native loading of the link is cleared above, so the link takes the same click again before the answer.
		// The same press of a page link is not read twice: it joins the request that is already on its way.
		const linkRequest = this.isTasksPageLink(eventArgs.url)
			? JSON.stringify([eventArgs.url, eventArgs.data ?? {}])
			: null
		;
		const pending = this.tasksPendingPageLink;
		if (linkRequest && pending?.request === linkRequest && pending.generation === this.tasksRequestGeneration
			&& region.getAttribute('aria-busy') === 'true')
		{
			// The answer returns the focus from where the last press left it, as a request of its own would.
			Object.assign(pending.focusToken, this.captureTasksFocus());

			return;
		}
		const page = this.getTasksRequestPage(eventArgs.url);
		this.tasksPage = page;
		const generation = ++this.tasksRequestGeneration;
		const focusToken = this.captureTasksFocus();
		this.setTasksBusy(region, true);
		this.tasksPendingPageLink = linkRequest ? { request: linkRequest, generation, focusToken } : null;
		this.requestTasksPage(page, eventArgs.data ?? {}, generation, focusToken);
	}

	// The pagination links lead to the list action. A reload of the grid comes with an empty url or the page address
	// and may follow a change of the tasks, so it is never held back.
	isTasksPageLink(url): boolean
	{
		if (!Type.isStringFilled(url))
		{
			return false;
		}

		try
		{
			return new URL(url, window.location.href).searchParams.get('action') === 'bitrix:tasks.scrum.epic.getTasksList';
		}
		catch
		{
			return false;
		}
	}

	getTasksRequestPage(url): number
	{
		if (!Type.isStringFilled(url))
		{
			return this.tasksPage;
		}

		try
		{
			const params = new URL(url, window.location.href).searchParams;
			const navigation = params.get('tasks-lists-navigation');
			if (navigation === null)
			{
				// The pagination links the first page to the list action without the parameter,
				// while a reload of the grid without it comes with the address of the page and keeps the current one.
				return params.get('action') === 'bitrix:tasks.scrum.epic.getTasksList' ? 1 : this.tasksPage;
			}
			const match = /^page-(\d+)$/.exec(navigation);

			return match ? Math.max(1, Number(match[1])) : this.tasksPage;
		}
		catch
		{
			return this.tasksPage;
		}
	}

	onLoadViewForm()
	{
		this.loadView();
	}

	onLoadEditForm(event)
	{
		this.sidePanel = event.getSlider();

		const descriptionContainer = this.form?.querySelector('.tasks-scrum-epic-form-description');

		if (!descriptionContainer || Type.isUndefined(this.formData.html))
		{
			return;
		}

		this.renderEditor(descriptionContainer);
	}

	onSaveEditForm()
	{
		if (!this.isEditorReady())
		{
			this.showSaveBlockedAlert();

			return;
		}

		ajax.runAction(
			'bitrix:tasks.scrum.epic.editEpic',
			{
				data: this.getRequestData()
			}
		)
			.then((response: ResponseAfter) => {
				this.sidePanel.close(false, () => {
					EventEmitter.emit(this.getEventNamespace() + ':' + 'afterEdit', response.data);

					const notifyMessage = Loc.getMessage('TASKS_SCRUM_EDIT_EPIC_NOTIFY');

					UI.Notification.Center.notify({
						content: notifyMessage,
					});
					this.announce(notifyMessage);
				});
			})
			.catch((response) => {
				this.requestSender.showErrorAlert(response, null, this.getErrorAlertOptions());
			})
		;
	}

	isEditorReady(): boolean
	{
		return Boolean(this.editorHandler);
	}

	showSaveBlockedAlert()
	{
		const message = Loc.getMessage('TASKS_SCRUM_EPIC_SAVE_EDITOR_ERROR');

		this.requestSender.showErrorMessageBox(
			Text.encode(message),
			Loc.getMessage('TSE_ERROR_POPUP_TITLE'),
			this.getErrorAlertOptions(),
		);

		this.announce(message, 'assertive');
	}

	#getNameInput(): ?HTMLInputElement
	{
		return this.form?.querySelector('.tasks-scrum-epic-form-header-title-control');
	}

	getErrorAlertOptions(): AlertOptions
	{
		return {
			initiator: this.#getNameInput(),
			targetContainer: this.sidePanel?.getContainer(),
		};
	}

	onBeforeGridRequest(event: BaseEvent)
	{
		const [gridObject, eventArgs] = event.getCompatData();

		/* eslint-disable */
		eventArgs.sessid = BX.bitrix_sessid();
		/* eslint-enable */

		eventArgs.method = 'POST';

		if (!eventArgs.url)
		{
			eventArgs.url = this.getListUrl();
		}

		eventArgs.data = {
			...eventArgs.data,
			groupId: this.groupId,
			gridId: this.gridId,
			epicId: this.epicId
		};
	}

	getListUrl(): string
	{
		return '/bitrix/services/main/ajax.php?action=bitrix:tasks.scrum.epic.list';
	}

	renderAddForm(): HTMLElement
	{
		this.form = Tag.render`
			<div class="tasks-scrum-epic-form" data-testid="tasks-scrum-epic-add-form">
				<div class="tasks-scrum-epic-form-container">
					${this.renderNameField(0, '', this.defaultColor)}
					${this.renderDescriptionField()}
				</div>
			</div>
		`;

		return this.form;
	}

	renderContainer(filterContent, listContent): HTMLElement
	{
		this.listContainer = Tag.render`
			<div class="tasks-scrum-epic-container">
				<div class="tasks-scrum-epic-toolbar">
					<button type="button" class="ui-btn ui-btn-success" onclick="${this.showAddForm.bind(this)}">
						<span class="ui-btn-text">${Loc.getMessage('TASKS_SCRUM_SPRINT_ADD_EPIC_LIST_TOOLBAR_BUTTON')}</span>
					</button>
					${filterContent}
				</div>
				${listContent}
			</div>
		`;

		return this.listContainer;
	}

	renderFilter(): HTMLElement
	{
		return Tag.render`<div class="tasks-scrum-epic-filter"></div>`;
	}

	renderList(): HTMLElement
	{
		return Tag.render`
			<div
				class="tasks-scrum-epic-list"
				role="region"
				aria-label="${Text.encode(Loc.getMessage('TASKS_SCRUM_EPIC_LIST_REGION_LABEL'))}"
				aria-busy="true"
				tabindex="-1"
			>
				<div class="tasks-scrum-epic-list-loader" aria-hidden="true"></div>
			</div>
		`;
	}

	renderListError(message: string, details: string): HTMLElement
	{
		const errorNode = Tag.render`
			<div class="tasks-scrum-epic-list-error">
				<div class="tasks-scrum-epic-list-error-text">${Text.encode(message)}</div>
				${details === '' ? '' : Tag.render`<div class="tasks-scrum-epic-list-error-details">${Text.encode(details)}</div>`}
				<button type="button" class="ui-btn ui-btn-light-border">
					${Text.encode(Loc.getMessage('TASKS_SCRUM_EPIC_LIST_RETRY'))}
				</button>
			</div>
		`;

		Event.bind(errorNode.querySelector('button'), 'click', () => this.retryList());

		return errorNode;
	}

	renderTasksList(): HTMLElement
	{
		const labelKey = this.tasksCompleted
			? 'TASKS_SCRUM_EPIC_J4_COMPLETED_TASKS'
			: 'TASKS_SCRUM_EPIC_J4_ALL_TASKS'
		;

		this.tasksLoader = Tag.render`
			<div class="tasks-scrum-epic-j4-tasks-loader">
				${Text.encode(Loc.getMessage('TASKS_SCRUM_EPIC_J4_LOADING'))}
			</div>
		`;

		return Tag.render`
			<div class="tasks-scrum-epic-j4-tasks tasks-scrum-epic-tasks-list">
				<section
					class="tasks-scrum-epic-j4-tasks-results"
					tabindex="-1"
					aria-label="${Text.encode(Loc.getMessage(labelKey))}"
					aria-busy="true"
				></section>
				${this.tasksLoader}
			</div>
		`;
	}

	onTaskNameClick(event): void
	{
		const sourceControl = event.target.closest?.('button[data-task-id][data-action="open-task"]');
		const region = this.getTasksRegion();
		if (!sourceControl || !region?.contains(sourceControl) || !this.tasksSlider?.isOpen())
		{
			return;
		}

		const taskId = Number(sourceControl.dataset.taskId);
		const pathToTask = this.tasksRoute?.owner?.pathToTask;
		if (
			!Number.isSafeInteger(taskId)
			|| taskId <= 0
			|| !Type.isStringFilled(pathToTask)
			|| !pathToTask.includes('#action#')
			|| !pathToTask.includes('#task_id#')
		)
		{
			this.tasksRoot.querySelector('.tasks-scrum-epic-j4-task-open-error')?.remove();
			Dom.append(Tag.render`
				<div class="tasks-scrum-epic-j4-task-open-error" role="alert">
					${Text.encode(Loc.getMessage('TASKS_SCRUM_EPIC_J4_TASK_OPEN_ERROR'))}
				</div>
			`, this.tasksRoot);

			return;
		}

		const url = pathToTask.replace('#action#', 'view').replace('#task_id#', String(taskId));
		const sourceSlider = this.tasksSlider;
		const generation = this.tasksGeneration;
		this.sidePanelManager.open(url, {
			events: {
				onOpenStart: (openEvent) => {
					if (this.tasksSlider === sourceSlider && generation === this.tasksGeneration)
					{
						this.tasksCardSlider = openEvent.getSlider();
					}
				},
				onCloseComplete: (closeEvent) => {
					if (this.tasksCardSlider === closeEvent.getSlider())
					{
						this.tasksCardSlider = null;
						if (this.tasksCloseAfterCard)
						{
							this.tasksCloseAfterCard = false;
							if (this.tasksSlider === sourceSlider && sourceSlider.isOpen())
							{
								sourceSlider.close();
							}

							return;
						}
					}

					if (!sourceSlider?.isOpen() || this.tasksSlider !== sourceSlider
						|| generation !== this.tasksGeneration)
					{
						return;
					}

					setTimeout(() => {
						if (!sourceSlider.isOpen() || this.tasksSlider !== sourceSlider
							|| generation !== this.tasksGeneration)
						{
							return;
						}
						const topSlider = this.sidePanelManager.getTopSlider?.();
						const activeElement = document.activeElement;
						const cardOverlay = closeEvent.getSlider()?.getOverlay?.();
						if (
							topSlider !== sourceSlider
							|| (activeElement?.isConnected && activeElement !== document.body
								&& activeElement !== region && !cardOverlay?.contains(activeElement))
						)
						{
							return;
						}

						const replacement = [...region.querySelectorAll('button[data-task-id][data-action="open-task"]')]
							.find((button) => Number(button.dataset.taskId) === taskId && this.isFocusTarget(button))
						;
						const target = [replacement, sourceControl, region]
							.find((candidate) => this.isFocusTarget(candidate) && region.contains(candidate))
						;
						target?.focus();
					}, 0);
				},
			},
		});
	}

	getTasksListReturnTarget(): ?HTMLElement
	{
		const context = this.tasksRoute;
		const slider = context?.parentSlider;
		if (!slider?.isOpen() || this.sidePanelManager.getTopSlider?.() !== slider)
		{
			return null;
		}

		const region = slider.getContainer().querySelector('.tasks-scrum-epic-list');
		if (!region || !context.initiator)
		{
			return null;
		}

		const replacement = this.findEpicControl(region, context.epicId, context.action);

		return [context.initiator, replacement, region]
			.find((candidate) => this.isFocusTarget(candidate) && region.contains(candidate)) ?? null
		;
	}

	releaseTasksList(event): void
	{
		if (event.getSlider() !== this.tasksSlider)
		{
			return;
		}

		++this.tasksRequestGeneration;
		this.tasksClosing = true;
		this.tasksCardSlider = null;
		this.tasksCloseAfterCard = false;
		if (this.tasksRoot && this.tasksClickHandler)
		{
			Event.unbind(this.tasksRoot, 'click', this.tasksClickHandler);
		}
		this.releaseTasksRestoreFocusGuard();
		this.tasksCleanup = this.tasksMount.catch(() => {}).then(() => {
			try
			{
				this.captureOwnedTasksGrid();
				this.destroyOwnedTasksGrid();
			}
			finally
			{
				this.tasksSubscriptions.forEach(([name, handler]) => EventEmitter.unsubscribe(name, handler));
				this.tasksSubscriptions = [];
				if (activeTasksLists.get(this.groupId) === this)
				{
					activeTasksLists.delete(this.groupId);
				}
				this.tasksReleaseResolve?.();
			}
		});
		this.tasksSlider = null;
		this.tasksCleanup.catch(() => {}).then(() => {
			this.tasksRoot = null;
		}).catch(() => {});
		this.tasksGeneration += 1;
	}

	renderViewForm(epic: EpicType, hasDescription: boolean, hasFiles: boolean): HTMLElement
	{
		const descriptionArea = hasDescription
			? Tag.render`
				<section
					class="tasks-scrum-epic-form-description tasks-scrum-epic-j4-view-description"
					aria-label="${Text.encode(Loc.getMessage('TASKS_SCRUM_EPIC_J4_DESCRIPTION'))}"
				></section>
			`
			: Tag.render`
				<div class="tasks-scrum-epic-form-description tasks-scrum-epic-j4-view-no-description">
					${Text.encode(Loc.getMessage('TASKS_SCRUM_EPIC_J4_NO_DESCRIPTION'))}
				</div>
			`
		;
		const filesArea = hasFiles
			? Tag.render`
				<section
					class="tasks-scrum-epic-form-files tasks-scrum-epic-j4-view-files"
					aria-label="${Text.encode(Loc.getMessage('TASKS_SCRUM_EPIC_J4_FILES'))}"
				></section>
			`
			: ''
		;

		return Tag.render`
			<div class="tasks-scrum-epic-form">
				<div class="tasks-scrum-epic-form-container">
					<div class="tasks-scrum-epic-form-header">
						<h1 class="tasks-scrum-epic-form-header-title tasks-scrum-epic-j4-view-name" tabindex="-1">${Text.encode(epic.name)}</h1>
						<div class="tasks-scrum-epic-form-header-separate"></div>
						<div class="tasks-scrum-epic-header-color" aria-hidden="true">
							<div
								class="tasks-scrum-epic-header-color-current"
								style="background-color: ${Text.encode(epic.color)};"
							>
							</div>
						</div>
					</div>
					<div class="tasks-scrum-epic-form-body">
						${descriptionArea}
						${filesArea}
					</div>
				</div>
			</div>
		`;
	}

	// The emptiness is decided on an inert copy of the markup: nothing of it runs and nothing is mounted here.
	isViewDescriptionEmpty(description: ?string): boolean
	{
		const template = document.createElement('template');
		template.innerHTML = Type.isString(description) ? description : '';

		const content = template.content;

		return content.textContent.trim() === ''
			&& !content.querySelector('img, picture, video, audio, iframe, object, embed, svg, canvas, table, hr')
		;
	}

	renderViewLoading(): HTMLElement
	{
		return Tag.render`
			<div class="tasks-scrum-epic-j4-view-loader">
				${Text.encode(Loc.getMessage('TASKS_SCRUM_EPIC_J4_LOADING'))}
			</div>
		`;
	}

	renderViewError(message: string, details: string): HTMLElement
	{
		const textId = `tasks-scrum-epic-j4-view-error-${this.id}`;
		const detailsId = `${textId}-details`;
		const describedBy = details === '' ? textId : `${textId} ${detailsId}`;

		const errorNode = Tag.render`
			<div class="tasks-scrum-epic-j4-view-error">
				<div id="${textId}" class="tasks-scrum-epic-j4-view-error-text">${Text.encode(message)}</div>
				${details === '' ? '' : Tag.render`<div id="${detailsId}" class="tasks-scrum-epic-j4-view-error-details">${Text.encode(details)}</div>`}
				<button type="button" class="ui-btn ui-btn-light-border" aria-describedby="${describedBy}">
					${Text.encode(Loc.getMessage('TASKS_SCRUM_EPIC_J4_RETRY'))}
				</button>
			</div>
		`;

		Event.bind(errorNode.querySelector('button'), 'click', () => this.retryView());

		return errorNode;
	}

	renderEditForm(epic: EpicType): HTMLElement
	{
		this.selectedColor = epic.color;

		this.form = Tag.render`
			<div class="tasks-scrum-epic-form" data-testid="tasks-scrum-epic-edit-form">
				<div class="tasks-scrum-epic-form-container">
					${this.renderNameField(epic.id, epic.name, this.selectedColor)}
					${this.renderDescriptionField()}
				</div>
			</div>
		`;

		return this.form;
	}

	renderNameField(epicId: number, name: string, color: string): HTMLElement
	{
		const inputId = `tasks-scrum-epic-form-name-${this.id}`;

		const nameField = Tag.render`
			<div class="tasks-scrum-epic-form-header">
				<div class="tasks-scrum-epic-form-header-title --editing">
					<visually-hidden>
						<label for="${inputId}">${Text.encode(Loc.getMessage('TASKS_SCRUM_EPIC_NAME_LABEL'))}</label>
					</visually-hidden>
					<input
						id="${inputId}"
						type="text"
						name="name"
						value="${Text.encode(name)}"
						class="tasks-scrum-epic-form-header-title-control"
						placeholder="${Loc.getMessage('TASKS_SCRUM_SPRINT_ADD_EPIC_NAME_PLACEHOLDER')}"
						data-testid="tasks-scrum-epic-form-name-input"
					>
				</div>
				<div class="tasks-scrum-epic-form-header-separate"></div>
				<button
					type="button"
					class="tasks-scrum-epic-header-color"
					aria-label="${Text.encode(Loc.getMessage('TASKS_SCRUM_EPIC_COLOR_BUTTON_LABEL'))}"
					aria-haspopup="dialog"
					aria-expanded="false"
					data-testid="tasks-scrum-epic-form-color-btn"
				>
					<span
						data-epic-id="${parseInt(epicId, 10)}"
						class="tasks-scrum-epic-header-color-current"
						style="background-color: ${Text.encode(color)};"
						aria-hidden="true"
					>
					</span>
					<span class="tasks-scrum-epic-header-color-btn-angle" aria-hidden="true"></span>
				</button>
			</div>
		`;

		const pickerButton = nameField.querySelector('.tasks-scrum-epic-header-color');

		Event.bind(pickerButton, 'click', () => {
			const picker = this.getColorPicker(pickerButton);
			picker.open();
			Dom.attr(pickerButton, 'aria-expanded', true);
		});

		return nameField;
	}

	renderDescriptionField(): HTMLElement
	{
		return Tag.render`
			<div class="tasks-scrum-epic-form-body">
				<div
					class="tasks-scrum-epic-form-description --editing"
					role="group"
					aria-label="${Text.encode(Loc.getMessage('TASKS_SCRUM_EPIC_DESCRIPTION_LABEL'))}"
					data-testid="tasks-scrum-epic-form-description"
				></div>
			</div>
		`;
	}

	renderEditor(container: HTMLElement)
	{
		Runtime.html(container, this.formData.html)
			.then(() => {
				this.editorHandler = window.LHEPostForm?.getHandler(this.id);

				if (!this.editorHandler)
				{
					return;
				}

				this.keepFocusOnNameField();

				EventEmitter.emit(this.editorHandler.eventNode, 'OnShowLHE', ['justShow', false]);
			})
			.catch((error) => {
				console.error(error);
			})
		;
	}

	keepFocusOnNameField()
	{
		const eventNode = this.editorHandler.eventNode;
		const listener = () => {
			const nameInput = this.#getNameInput();
			if (!nameInput)
			{
				return;
			}

			setTimeout(() => {
				if (this.isEditorFocused())
				{
					nameInput.focus();
				}
			});
		};

		EventEmitter.subscribeOnce(eventNode, 'OnAfterShowLHE', listener);

		this.editorShowSubscription = { eventNode, listener };
	}

	releaseEditorShowSubscription()
	{
		if (!this.editorShowSubscription)
		{
			return;
		}

		const { eventNode, listener } = this.editorShowSubscription;

		EventEmitter.unsubscribe(eventNode, 'OnAfterShowLHE', listener);

		this.editorShowSubscription = null;
	}

	isEditorFocused(): boolean
	{
		const activeNode = document.activeElement;

		if (!activeNode)
		{
			return false;
		}

		return activeNode.closest('.tasks-scrum-epic-form-description') !== null;
	}

	renderListBlank(): HTMLElement
	{
		const createButton = new Button({
			useAirDesign: true,
			style: AirButtonStyle.FILLED,
			size: ButtonSize.EXTRA_LARGE,
			text: Loc.getMessage('TASKS_SCRUM_SPRINT_ADD_EPIC_LIST_TOOLBAR_BUTTON'),
			props: { type: 'button' },
			onclick: () => this.showAddForm(),
		});

		return Tag.render`
			<div class="tasks-scrum-epics-empty">
				<div class="tasks-scrum-epics-empty-first-title" role="heading" aria-level="2">
					${Loc.getMessage('TASKS_SCRUM_EPICS_EMPTY_FIRST_TITLE')}
				</div>
				<div class="tasks-scrum-epics-empty-image" aria-hidden="true">
					<svg width="124px" height="123px" viewBox="0 0 124 123" version="1.1" focusable="false" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
						<g stroke="none" stroke-width="1" fill="none" fill-rule="evenodd" opacity="0.28">
							<path d="M83,105 L83,81.4375 L105,81.4375 L105,18 L17,18 L17,81.4375 L39,81.4375 L39,105 L83,105 Z M10.9411765,0 L113.058824,0 C119.101468,0 124,4.85902727 124,10.8529412 L124,112.147059 C124,118.140973 119.101468,123 113.058824,123 L10.9411765,123 C4.89853156,123 0,118.140973 0,112.147059 L0,10.8529412 C0,4.85902727 4.89853156,0 10.9411765,0 Z M44.0142862,47.0500004 L54.2142857,57.4416671 L79.7142857,32 L87,42.75 L54.2142857,75 L36,57.0833333 L44.0142862,47.0500004 Z" fill="#A8ADB4" />
						</g>
					</svg>
				</div>
				<div class="tasks-scrum-epics-empty-second-title">
					${Loc.getMessage('TASKS_SCRUM_EPICS_EMPTY_SECOND_TITLE')}
				</div>
				<div class="tasks-scrum-epics-empty-button">
					${createButton.render()}
				</div>
			</div>
		`;
	}

	getGrid(): ?Object
	{
		const grid = listGrids.get(this.gridId);
		const container = Type.isStringFilled(this.gridId) ? document.getElementById(this.gridId) : null;

		return container && grid?.getContainer?.() === container ? grid : null;
	}

	reloadGrid()
	{
		this.getGrid()?.reload?.();
	}

	prepareTagsList(container: HTMLElement)
	{
		const tagsContainers = container.querySelectorAll('.tasks-scrum-epic-grid-tags');

		tagsContainers.forEach((tagsContainer) => {
			const tags = this.getTagsFromNode(tagsContainer);
			Dom.clean(tagsContainer);
			tags.forEach((tag) => {
				Dom.append(this.getTagNode(tag), tagsContainer);
			});
		});
	}

	getTagsFromNode(node: HTMLElement): Array
	{
		const tags = [];

		node.childNodes.forEach((childNode) => {
			tags.push(childNode.textContent.trim());
		});

		return tags;
	}

	getTagNode(tag: string): HTMLElement
	{
		const tagLabel = new Label({
			text: tag,
			color: Label.Color.TAG_LIGHT,
			fill: true,
			size: Label.Size.SM,
			customClass: ''
		});

		return tagLabel.getContainer();
	}

	getColorPicker(pickerButton: HTMLElement): Object
	{
		const colorNode = pickerButton.querySelector('.tasks-scrum-epic-header-color-current');
		const epicId = Dom.attr(colorNode, 'data-epic-id');
		const pickerKey = `${this.id}_${epicId}`;

		if (!this.colorPickers.has(pickerKey))
		{
			const popupOptions = {
				angle: {
					position: 'top',
					offset: 46,
				},
				className: 'tasks-scrum-epic-color-popup',
				ariaLabel: Loc.getMessage('TASKS_SCRUM_EPIC_COLOR_DIALOG_LABEL'),
				events: {
					onPopupClose: (popup) => {
						const popupContainer = popup.getPopupContainer();
						const activeNode = document.activeElement;

						Dom.attr(pickerButton, 'aria-expanded', false);

						if (!activeNode || activeNode === document.body || popupContainer.contains(activeNode))
						{
							pickerButton.focus();
						}
					},
				},
			};

			/* eslint-disable */
			const picker =  new BX.ColorPicker({
				bindElement: pickerButton,
				defaultColor: this.defaultColor,
				selectedColor: this.selectedColor ? this.selectedColor : this.defaultColor,
				onColorSelected: (color, picker) => {
					this.selectedColor = color;
					colorNode.style.backgroundColor = color;
				},
				popupOptions,
				allowCustomColor: false,
				colors: [
					['#aae9fc', '#bbecf1', '#98e1dc', '#e3f299', '#ffee95', '#ffdd93', '#dfd3b6', '#e3c6bb'],
					['#ffad97', '#ffbdbb', '#ffcbd8', '#ffc4e4', '#c4baed', '#dbdde0', '#bfc5cd', '#a2a8b0']
				]
			});
			/* eslint-enable */

			picker.getPopupWindow().getPopupContainer().dataset.testid = 'tasks-scrum-epic-color-popup';

			this.colorPickers.set(pickerKey, picker);
		}

		return this.colorPickers.get(pickerKey);
	}

	onCloseFormComplete(formId: string)
	{
		this.destroyColorPickers(formId);

		if (this.id !== formId)
		{
			return;
		}

		this.releaseEditorShowSubscription();
		this.form = null;
	}

	destroyColorPickers(formId: string)
	{
		const pickerKeyPrefix = `${formId}_`;

		this.colorPickers.forEach((picker, pickerKey) => {
			if (!pickerKey.startsWith(pickerKeyPrefix))
			{
				return;
			}

			picker.getPopupWindow().destroy();
			this.colorPickers.delete(pickerKey);
		});
	}

	getRequestData()
	{
		const requestData = {};

		if (this.currentEpic)
		{
			requestData.epicId = this.currentEpic.id;
		}

		requestData.groupId = this.groupId;
		requestData.name = (this.#getNameInput()?.value ?? '').trim();
		requestData.description = this.editorHandler.getEditor().GetContent();
		requestData.color = this.selectedColor ? this.selectedColor : this.defaultColor;
		requestData.files = this.getAttachmentsFiles();

		return requestData;
	}

	getAttachmentsFiles(): Array
	{
		const files = [];

		if (
			!this.editorHandler
			|| !Type.isPlainObject(this.editorHandler.arFiles)
			|| !Type.isPlainObject(this.editorHandler.controllers)
		)
		{
			return files;
		}

		const fileControllers = [];
		Object.values(this.editorHandler.arFiles)
			.forEach((controller) => {
				if(!fileControllers.includes(controller))
				{
					fileControllers.push(controller);
				}
			})
		;

		fileControllers.forEach((fileController) => {
			if (
				this.editorHandler.controllers[fileController]
				&& Type.isPlainObject(this.editorHandler.controllers[fileController].values)
			)
			{
				Object.keys(this.editorHandler.controllers[fileController].values)
					.forEach((fileId) => {
						if (!files.includes(fileId))
						{
							files.push(fileId);
						}
					})
				;
			}
		});

		return files;
	}
}
