import {Tag, Dom, Type} from 'main.core';
import {BaseEvent, EventEmitter} from 'main.core.events';
import {FocusNavigator} from 'ui.a11y';

import {Sprint} from '../sprint';

import {Name} from './name';
import {Stats} from './stats';
import {Info} from './info/info';
import {Button} from './button';
import {Tick} from './tick';

export class Header extends EventEmitter
{
	constructor(sprint: Sprint)
	{
		super(sprint);

		this.setEventNamespace('BX.Tasks.Scrum.Sprint.Header');

		this.sprint = sprint;

		this.node = null;

		this.name = null;
		this.stats = null;
		this.info = null;
		this.button = null;
		this.tick = null;

		this.isNameUpdateDeferred = false;
	}

	static buildHeader(sprint: Sprint): Header
	{
		const header = new Header(sprint);

		header.setName(sprint);

		if (sprint.isCompleted())
		{
			header.setStats(sprint);
		}
		else
		{
			header.setInfo(sprint);
			header.setButton(sprint);
		}

		header.setTick(sprint);

		return header;
	}

	// A rebuild throws away the editor together with its instance: the text the user has typed, the
	// keydown and blur bindings and the editing flag all belong to the Name being replaced. While the
	// editor is open the update waits instead; the sprint keeps the new data and the rebuild replays it
	// the moment editing ends.
	setName(sprint: Sprint)
	{
		if (this.name && this.name.isEditing())
		{
			this.isNameUpdateDeferred = true;

			return;
		}

		this.isNameUpdateDeferred = false;

		const name = new Name(sprint);

		if (sprint.isPlanned())
		{
			name.setDate(sprint);
		}

		if (sprint.isActive())
		{
			name.setStats(sprint);
		}

		if (this.name)
		{
			this.replaceKeepingFocus(this.name.getNode(), name.render());
		}

		this.name = name;

		this.name.subscribe('startEdit', () => this.activateEditMode());
		this.name.subscribe('endEdit', () => {
			this.deactivateEditMode();
			this.applyDeferredNameUpdate();
		});
		this.name.subscribe('changeName', (baseEvent) => {
			this.emit('changeName', baseEvent.getData());
		});
		this.name.subscribe('removeSprint', () => this.emit('removeSprint'));
		this.name.subscribe('changeSprintDeadline', (baseEvent) => {
			this.emit('changeSprintDeadline', baseEvent.getData());
		});
	}

	getName(): Name
	{
		return this.name;
	}

	applyDeferredNameUpdate()
	{
		if (!this.isNameUpdateDeferred)
		{
			return;
		}

		this.setName(this.sprint);
	}

	setStats(sprint: Sprint)
	{
		if (!sprint.isCompleted())
		{
			return;
		}

		const stats = new Stats(sprint);

		if (this.stats)
		{
			this.replaceKeepingFocus(this.stats.getNode(), stats.render());
		}

		this.stats = stats;
	}

	setInfo(sprint: Sprint)
	{
		const info = new Info(sprint);

		if (this.info)
		{
			this.replaceKeepingFocus(this.info.getNode(), info.render());
		}

		this.info = info;

		this.info.subscribe('showBurnDownChart', () => this.emit('showBurnDownChart'));
		this.info.subscribe(
			'showCreateMenu',
			(baseEvent: BaseEvent) => this.emit('showCreateMenu', baseEvent.getData())
		);
	}

	setButton(sprint: Sprint)
	{
		const button = new Button(sprint);

		if (this.button)
		{
			this.replaceKeepingFocus(this.button.getNode(), button.render());
		}

		this.button = button;

		this.button.subscribe('click', () => {
			const opener = this.button.getNode();

			if (this.sprint.isActive())
			{
				this.emit('completeSprint', opener);
			}
			else if (this.sprint.isPlanned())
			{
				this.emit('startSprint', opener);
			}
		});
	}

	setTick(sprint: Sprint)
	{
		this.tick = new Tick(sprint);

		this.tick.subscribe('click', () => {
			this.emit('toggleVisibilityContent');
		});
	}

	render(): HTMLElement
	{
		this.node = Tag.render`
			<div class="tasks-scrum__content-header ${this.getHeaderClass()}" data-testid="scrum-sprint-header">
				${this.name ? this.name.render() : ''}
				${this.stats ? this.stats.render() : ''}
				${this.info ? this.info.render() : ''}
				${this.button ? this.button.render() : ''}
				${this.tick ? this.tick.render(): ''}
			</div>
		`;

		return this.node;
	};

	getNode(): ?HTMLElement
	{
		return this.node;
	}

	// A push or a counter update rebuilds whole containers, and the control the user is standing
	// on dies with them. The rebuilt subtree repeats the structure, so the same position gets the focus back.
	// A container built but not rendered yet has nothing to replace, just as Dom.replace has nothing to do.
	replaceKeepingFocus(currentNode: ?HTMLElement, newNode: HTMLElement)
	{
		if (!Type.isDomNode(currentNode))
		{
			return;
		}

		const currentControls = this.getFocusableControls(currentNode);
		const focusedIndex = currentControls.indexOf(document.activeElement);

		Dom.replace(currentNode, newNode);

		if (focusedIndex === -1)
		{
			return;
		}

		const newControl = this.getFocusableControls(newNode)[focusedIndex];

		if (newControl && newControl.className === currentControls[focusedIndex].className)
		{
			newControl.focus({preventScroll: true});
		}
	}

	getFocusableControls(node: HTMLElement): Array<HTMLElement>
	{
		const selector = FocusNavigator.FOCUSABLE_SELECTOR;
		const controls = [...node.querySelectorAll(selector)];

		return (node.matches(selector) ? [node, ...controls] : controls);
	}

	getHeaderClass(): string
	{
		return 'tasks-scrum__content-header --' + this.sprint.getStatus();
	}

	activateEditMode()
	{
		Dom.addClass(this.getNode(), '--editing');
	}

	deactivateEditMode()
	{
		Dom.removeClass(this.getNode(), '--editing');
	}

	upTick()
	{
		if (!this.tick)
		{
			return;
		}

		this.tick.upTick();
	}

	downTick()
	{
		if (!this.tick)
		{
			return;
		}

		this.tick.downTick();
	}

	disableButton()
	{
		if (this.button)
		{
			this.button.disable();
		}
	}

	unDisableButton()
	{
		if (this.button)
		{
			this.button.unDisable();
		}
	}
}
