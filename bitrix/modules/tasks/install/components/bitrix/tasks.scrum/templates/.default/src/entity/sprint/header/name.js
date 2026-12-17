import {Dom, Event, Loc, Tag, Text} from 'main.core';
import {EventEmitter} from 'main.core.events';
import {FocusNavigator} from 'ui.a11y';
import {MessageBox, MessageBoxButtons} from 'ui.dialogs.messagebox';

import {Sprint} from '../sprint';

import {announceResult} from './announcer';
import {Date} from './date';
import {Stats} from './stats';

export class Name extends EventEmitter
{
	#isEditing = false;

	constructor(sprint: Sprint)
	{
		super(sprint);

		this.setEventNamespace('BX.Tasks.Scrum.Sprint.Header.Name');

		this.sprint = sprint;

		this.date = null;
		this.stats = null;

		this.node = null;

		this.editExitKey = null;
		this.editKeydownHandler = this.handleEditKeydown.bind(this);
	}

	setDate(sprint: Sprint)
	{
		const date = new Date(sprint);

		if (this.date)
		{
			Dom.replace(this.date.getNode(), date.render());
		}

		this.date = date;

		this.date.subscribe('changeSprintDeadline', (baseEvent) => {
			this.emit('changeSprintDeadline', baseEvent.getData());
		});
	}

	getDate(): ?Date
	{
		return this.date;
	}

	setStats(sprint: Sprint)
	{
		const stats = new Stats(sprint);

		if (this.stats)
		{
			Dom.replace(this.stats.getNode(), stats.render());
		}

		this.stats = stats;
	}

	render(): HTMLElement
	{
		this.node = Tag.render`
			<div class="tasks-scrum__name-container" data-testid="scrum-sprint-header-name">
				${this.renderEditInput()}
				<div class="tasks-scrum__title" data-testid="scrum-sprint-header-name-title">
					${Text.encode(this.sprint.getName())}
				</div>
				${this.renderEdit()}
				${this.renderRemove()}
				${this.date ? this.date.render() : ''}
				${this.stats ? this.stats.render() : ''}
			</div>
		`;

		const titleNode = this.node.querySelector('.tasks-scrum__title');
		const editNode = this.node.querySelector('.tasks-scrum__sprint--edit');

		Event.bind(titleNode, 'click', () => this.startEditing());
		Event.bind(editNode, 'click', () => this.startEditing());

		if (this.sprint.isPlanned() && this.sprint.canManage())
		{
			const removeNode = this.node.querySelector('.tasks-scrum__sprint--remove');

			Event.bind(removeNode, 'click', () => {
				if (this.sprint.isEmpty())
				{
					this.focusNeighbourSprint(this.getNeighbourFocusTarget());

					this.emit('removeSprint');
				}
				else
				{
					this.confirmRemoving(removeNode);
				}
			});
		}

		return this.node;
	}

	confirmRemoving(removeButton: HTMLElement)
	{
		let isRemoveConfirmed = false;

		// The neighbour is looked up while the list is intact: by the time the popup closes
		// the removed sprint may already be detached
		const neighbourFocusTarget = this.getNeighbourFocusTarget();

		// The MessageBox.confirm() shortcut drops popupOptions on its way to create(), and without them
		// the dialog has no accessible name, ignores Esc and traps the focus only where the environment
		// setting happens to be on
		const messageBox = MessageBox.create({
			message: Loc.getMessage('TASKS_SCRUM_CONFIRM_TEXT_REMOVE_SPRINT'),
			buttons: MessageBoxButtons.OK_CANCEL,
			okCaption: Loc.getMessage('TASKS_SCRUM_BUTTON_TEXT_REMOVE'),
			onOk: () => {
				isRemoveConfirmed = true;
				this.emit('removeSprint');
				messageBox.close();
			},
			popupOptions: {
				ariaLabel: Loc.getMessage('TASKS_SCRUM_SPRINT_HEADER_NAME_REMOVE_CONFIRM'),
				closeByEsc: true,
				focusTrap: true,
			},
		});

		messageBox.show();

		messageBox.getPopupWindow().subscribeOnce('onAfterClose', () => {
			if (isRemoveConfirmed)
			{
				this.focusNeighbourSprint(neighbourFocusTarget);
			}
			else
			{
				removeButton.focus();
			}
		});
	}

	getNeighbourFocusTarget(): ?HTMLElement
	{
		const sprintNode = this.sprint.getNode();

		if (!sprintNode)
		{
			return null;
		}

		const neighbourSprint = (sprintNode.nextElementSibling || sprintNode.previousElementSibling);

		if (!neighbourSprint)
		{
			return sprintNode.parentElement;
		}

		return (neighbourSprint.querySelector('.tasks-scrum__content-header') || neighbourSprint);
	}

	focusNeighbourSprint(neighbourFocusTarget: ?HTMLElement)
	{
		if (neighbourFocusTarget)
		{
			FocusNavigator.focusContainer(neighbourFocusTarget);
		}
	}

	getNode(): ?HTMLElement
	{
		return this.node;
	}

	getEditInput(): ?HTMLInputElement
	{
		return (this.node ? this.node.querySelector('.tasks-scrum__title-editing-input') : null);
	}

	isEditing(): boolean
	{
		return this.#isEditing;
	}

	startEditing()
	{
		const input = this.getEditInput();

		if (this.#isEditing || !input)
		{
			return;
		}

		this.#isEditing = true;

		this.emit('startEdit');

		// WebKit can reject focus until it recalculates the input revealed by the editing class.
		input.getBoundingClientRect();
		input.focus();

		if (document.activeElement !== input)
		{
			this.#isEditing = false;

			this.emit('endEdit');

			return;
		}

		input.setSelectionRange(input.value.length, input.value.length);

		Event.bind(input, 'keydown', this.editKeydownHandler);
		Event.bindOnce(input, 'blur', () => this.finishEditing());
	}

	finishEditing()
	{
		if (!this.#isEditing)
		{
			return;
		}

		this.#isEditing = false;

		const exitKey = this.editExitKey;
		this.editExitKey = null;

		const input = this.getEditInput();
		const headerNode = this.node.parentNode;

		Event.unbind(input, 'keydown', this.editKeydownHandler);

		const isRenamed = (this.sprint.getName() !== input.value);

		if (isRenamed && input.value.trim() === '')
		{
			input.value = this.sprint.getName();
			this.emit('endEdit');

			if (exitKey !== null)
			{
				this.focusEditButton(headerNode);
			}

			MessageBox.alert(Loc.getMessage('TASKS_SCRUM_SPRINT_HEADER_NAME_REQUIRED'));
			return;
		}

		if (isRenamed)
		{
			this.emit('changeName', input.value);
		}

		this.emit('endEdit');

		if (exitKey !== null)
		{
			this.focusEditButton(headerNode);
		}

		this.announceEditResult(isRenamed, exitKey === 'Escape');
	}

	focusEditButton(headerNode: ?HTMLElement)
	{
		const editButton = (headerNode ? headerNode.querySelector('.tasks-scrum__sprint--edit') : null);

		if (editButton)
		{
			// WebKit can reject focus until it recalculates the button revealed after editing.
			editButton.getBoundingClientRect();
			FocusNavigator.restoreFocus(editButton);
		}
	}

	announceEditResult(isRenamed: boolean, isCanceled: boolean)
	{
		if (isRenamed)
		{
			announceResult('TASKS_SCRUM_SPRINT_HEADER_NAME_RENAMED', true);
		}
		else if (isCanceled)
		{
			announceResult('TASKS_SCRUM_SPRINT_HEADER_NAME_EDIT_CANCELED', true);
		}
	}

	handleEditKeydown(event: KeyboardEvent)
	{
		if (event.isComposing || (event.key !== 'Escape' && event.key !== 'Enter'))
		{
			return;
		}

		if (event.key === 'Escape')
		{
			event.currentTarget.value = this.sprint.getName();
		}

		this.editExitKey = event.key;

		// Without this the same key press reaches the edit button as a keypress once the focus is
		// back on it, and the browser turns that into a click reopening the editor
		event.preventDefault();
		event.stopImmediatePropagation();

		event.currentTarget.blur();
	}

	renderEditInput(): HTMLElement
	{
		const uiClasses = 'ui-ctl ui-ctl-sm ui-ctl-textbox ui-ctl-underline ui-ctl-no-padding';

		return Tag.render`
			<div class="tasks-scrum__title-editing ${uiClasses}">
				<input
					type="text"
					class="tasks-scrum__title-editing-input ui-ctl-element"
					value="${Text.encode(this.sprint.getName())}"
					aria-label="${Loc.getMessage('TASKS_SCRUM_SPRINT_HEADER_NAME_INPUT')}"
					data-testid="scrum-sprint-header-name-input"
				>
			</div>
		`;
	}

	renderEdit(): HTMLElement
	{
		return Tag.render`
			<button
				type="button"
				class="tasks-scrum__sprint--edit"
				aria-label="${Loc.getMessage('TASKS_SCRUM_SPRINT_HEADER_NAME_EDIT_BUTTON')}"
				data-testid="scrum-sprint-header-name-edit-btn"
			></button>
		`;
	}

	renderRemove(): ?HTMLElement
	{
		if (this.sprint.isPlanned() && this.sprint.canManage())
		{
			return Tag.render`
				<button
					type="button"
					class="tasks-scrum__sprint--remove"
					aria-label="${Loc.getMessage('TASKS_SCRUM_SPRINT_HEADER_NAME_REMOVE_BUTTON')}"
					data-testid="scrum-sprint-header-name-remove-btn"
				></button>
			`;
		}
		else
		{
			return '';
		}
	}
}
