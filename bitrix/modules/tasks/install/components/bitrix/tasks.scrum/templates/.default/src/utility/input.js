import {Dom, Event, Loc, Tag, Text, Type} from 'main.core';
import {EventEmitter} from 'main.core.events';

import '../css/input.css';

import type {Entity} from '../entity/entity';
import type {EpicType} from '../item/task/epic';

const TAG_PATTERN = '#([^\\s,\\[\\]<>]+)';
const EPIC_PATTERN = '@[^#@](?:[^#@]*[^\\s#@])?';

function getNamesFromText(inputText: string, pattern: string): string[]
{
	const regex = new RegExp(pattern, 'g');
	const matches = [];
	let match;

	while (match = regex.exec(inputText))
	{
		matches.push(match[0].substring(1));
	}

	return matches;
}

export class Input extends EventEmitter
{
	constructor()
	{
		super();

		this.setEventNamespace('BX.Tasks.Scrum.Input');

		this.entity = null;
		this.bindNode = null;

		this.node = null;
		this.focusOrigin = null;

		this.value = '';
		this.epic = null;
		this.taskCreated = false;

		this.selectedEpicLength = 0;
	}

	setEntity(entity: Entity)
	{
		this.entity = entity;
	}

	getEntity(): ?Entity
	{
		return this.entity;
	}

	hasEntity(entity: Entity): boolean
	{
		return this.entity && this.entity.getId() === entity.getId();
	}

	setBindNode(node: HTMLElement)
	{
		this.bindNode = node;
	}

	getBindNode(): ?HTMLElement
	{
		return this.bindNode;
	}

	cleanBindNode()
	{
		this.bindNode = null;
	}

	render(): HTMLElement
	{
		this.nodeId = Text.getRandom();
		const inputId = `${this.nodeId}-input`;
		const helpId = `${this.nodeId}-help`;
		const focusOrigin = this.focusOrigin;

		this.node = Tag.render`
			<div id="${Text.encode(this.nodeId)}" class="tasks-scrum__input --add-block" role="listitem" data-testid="tasks-scrum-add-item-input">
				<input
					id="${Text.encode(inputId)}"
					type="text"
					placeholder="${Loc.getMessage('TASKS_SCRUM_TASK_ADD_INPUT_TASK_PLACEHOLDER')}"
					class="tasks-scrum__input--textarea"
					value="${Text.encode(this.value)}"
					aria-label="${Text.encode(Loc.getMessage('TASKS_SCRUM_TASK_ADD_INPUT_TASK_PLACEHOLDER'))}"
					aria-describedby="${Text.encode(helpId)}"
					role="combobox"
					aria-autocomplete="list"
					aria-expanded="false"
					data-focus-origin="${Text.encode(focusOrigin)}"
				>
				<div id="${Text.encode(helpId)}" class="tasks-scrum__input--textarea-help">
					${Loc.getMessage('TASKS_SCRUM_TASK_ADD_INPUT_TASK_PLACEHOLDER_HELPER')}
				</div>
			</div>
		`;

		Event.bind(this.getInputNode(), 'input', (event) => {
			this.onTagSearch(event);
			this.onEpicSearch(event);
		});
		Event.bind(this.getInputNode(), 'keydown', this.onKeydown.bind(this));
		Event.bind(this.getInputNode(), 'blur', this.onBlur.bind(this));

		this.emit('render');

		this.taskCreated = false;

		return this.node;
	}

	onKeydown(event: KeyboardEvent)
	{
		const input = this.getInputNode();
		const autocompleteIsOpen = input.getAttribute('aria-expanded') === 'true';
		const autocompleteHasActiveOption = (
			autocompleteIsOpen
			&& input.hasAttribute('aria-activedescendant')
		);

		if (
			autocompleteIsOpen
			&& (event.key === 'ArrowDown' || event.key === 'ArrowUp')
		)
		{
			event.preventDefault();

			return;
		}

		if (event.key === 'Escape')
		{
			return;
		}

		const enterPressed = event.key === 'Enter';
		const spacePressed = event.key === ' ' || event.key === 'Spacebar';
		if (!enterPressed && !spacePressed)
		{
			return;
		}

		if (spacePressed && !autocompleteHasActiveOption)
		{
			return;
		}

		if (enterPressed && !autocompleteIsOpen)
		{
			event.preventDefault();
			event.stopImmediatePropagation();
			this.submit();

			return;
		}

		if (enterPressed && (event.ctrlKey || event.metaKey))
		{
			event.preventDefault();
			event.stopImmediatePropagation();
			this.emit('onMetaEnter', { event });

			return;
		}

		if (autocompleteHasActiveOption)
		{
			event.preventDefault();
			event.stopImmediatePropagation();
			this.emit('onAutocompleteSelect', { event });

			return;
		}

		if (enterPressed)
		{
			this.emit('onEnter', { event });
		}
	}

	onBlur()
	{
		const input = this.getInputNode();
		input.removeAttribute('data-focus-origin');

		if (!input.disabled && input.value === '')
		{
			this.removeYourself();
		}
	}

	onTagSearch(event)
	{
		const currentPieceOfName = event.target.value.split(' ').pop();
		const enteredHashTags = getNamesFromText(currentPieceOfName, TAG_PATTERN);

		const query = enteredHashTags.length ? enteredHashTags.pop() : '';

		if (query || event.data === '#')
		{
			this.emit('tagsSearchOpen', query);
		}
		else
		{
			this.emit('tagsSearchClose');
		}
	}

	submit()
	{
		if (!this.isExists() || this.getInputNode().disabled)
		{
			return;
		}

		this.disable();

		if (this.isEmpty())
		{
			this.removeYourself();
		}
		else
		{
			this.createTaskItem();
		}
	}

	onEpicSearch(event)
	{
		const inputNode = event.target;
		const enteredHashEpics = getNamesFromText(inputNode.value, EPIC_PATTERN);

		const query = enteredHashEpics.length ? enteredHashEpics.pop() : '';
		const selectedEpicIsDetached = (
			this.epic !== null
			&& !inputNode.value.trim().endsWith(`@${this.epic.name.trim()}`)
		);
		const epicQueryIsAtEnd = (
			query !== ''
			&& inputNode.value.trim().endsWith(`@${query}`)
		);
		if (selectedEpicIsDetached)
		{
			this.setEpic(null);
			this.selectedEpicLength = 0;

			if (epicQueryIsAtEnd)
			{
				this.emit('epicSearchOpen', query);
			}
			else
			{
				this.emit('epicSearchClose');
			}

			return;
		}

		if (
			this.selectedEpicLength > 0
			&& this.selectedEpicLength <= [...query].length
		)
		{
			return;
		}

		this.selectedEpicLength = 0;

		if (query || event.data === '@')
		{
			this.emit('epicSearchOpen', query);
		}
		else
		{
			this.emit('epicSearchClose');
		}
	}

	focus()
	{
		const input = this.getInputNode();

		const length = input.value.length;

		input.focus();
		input.setSelectionRange(length, length);
	}

	disable()
	{
		Dom.addClass(this.node, '--disabled');

		this.getInputNode().disabled = true;
	}

	unDisable()
	{
		Dom.removeClass(this.node, '--disabled');

		this.getInputNode().disabled = false;

		this.emit('unDisable');
	}

	restoreAfterCreationError(value: string, epic: ?EpicType)
	{
		this.getInputNode().value = value;
		this.setEpic(epic);
		this.taskCreated = false;

		this.unDisable();
		this.focus();
	}

	isExists(): boolean
	{
		return !Type.isNull(this.node);
	}

	isEmpty(): boolean
	{
		if (!this.isExists())
		{
			return true;
		}

		const input = this.getInputNode();

		return input.value === '';
	}

	isTaskCreated(): boolean
	{
		return this.taskCreated;
	}

	setEpic(epic: ?EpicType)
	{
		this.epic = epic;
	}

	setFocusOrigin(focusOrigin: ?string)
	{
		this.focusOrigin = focusOrigin;
	}

	getNode(): HTMLElement
	{
		return this.node;
	}

	getNodeId(): String
	{
		return this.nodeId;
	}

	getInputNode(): HTMLInputElement
	{
		return this.node.querySelector('input');
	}

	getEpic(): ?EpicType
	{
		return this.epic;
	}

	removeYourself()
	{
		Dom.remove(this.node);

		this.node = null;

		this.emit('remove');
	}

	openAutocomplete(listboxId: string)
	{
		this.getInputNode().setAttribute('aria-expanded', 'true');
		this.setAutocompleteListbox(listboxId);
	}

	setAutocompleteListbox(listboxId: string)
	{
		const input = this.getInputNode();

		if (
			input.getAttribute('aria-expanded') !== 'true'
			|| input.getAttribute('aria-controls') === listboxId
		)
		{
			return;
		}

		input.setAttribute('aria-controls', listboxId);
		input.removeAttribute('aria-activedescendant');
	}

	setAutocompleteActiveOption(optionId: ?string)
	{
		const input = this.getInputNode();

		if (
			input.getAttribute('aria-expanded') !== 'true'
			|| !input.hasAttribute('aria-controls')
			|| !optionId
		)
		{
			input.removeAttribute('aria-activedescendant');
			return;
		}

		input.setAttribute('aria-activedescendant', optionId);
	}

	closeAutocomplete()
	{
		const input = this.getInputNode();

		input.setAttribute('aria-expanded', 'false');
		input.removeAttribute('aria-controls');
		input.removeAttribute('aria-activedescendant');
	}

	setSelectedEpicLength(length: number)
	{
		this.selectedEpicLength = parseInt(length, 10);
	}

	createTaskItem()
	{
		const input = this.getInputNode();

		if (input.value)
		{
			this.emit('createTaskItem', input.value);

			this.taskCreated = true;

			input.value = '';
		}
	}
}
