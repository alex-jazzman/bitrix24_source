import {Event, Loc, Tag, Dom} from 'main.core';
import {EventEmitter} from 'main.core.events';

import {Sprint} from '../sprint';

import {initMouseHint} from './hint';

export class Button extends EventEmitter
{
	constructor(sprint: Sprint)
	{
		super(sprint);

		this.setEventNamespace('BX.Tasks.Scrum.Sprint.Header.Button');

		this.sprint = sprint;

		this.disabled = false;

		this.node = null;
	}

	render(): HTMLElement
	{
		if (this.sprint.isCompleted())
		{
			return this.node;
		}

		const buttonText = this.getButtonText();

		this.node = Tag.render`
			<button
				type="button"
				class="tasks-scrum__sprint--btn-run ${this.getUiClasses()}"
				aria-label="${buttonText}"
				data-hint="${buttonText}"
				data-hint-no-icon
				data-hint-interactivity
				data-role="${this.getDataRole()}"
				data-testid="tasks-scrum-sprint-header-${this.getDataRole()}-btn"
			>
				<span class="tasks-scrum__sprint--btn-run-text">${buttonText}</span>
			</button>
		`;

		initMouseHint(this.node);

		this.updateDisabledState();

		Event.bind(this.node, 'click', this.onClick.bind(this));

		return this.node;
	}

	getNode(): ?HTMLElement
	{
		return this.node;
	}

	onClick()
	{
		if (this.isDisabled())
		{
			return;
		}

		this.emit('click');
	}

	getUiClasses(): string
	{
		return 'ui-btn ui-btn-sm ui-btn-primary ui-btn-round ui-btn-no-caps';
	}

	getButtonText(): string
	{
		return Loc.getMessage('TASKS_SCRUM_SPRINT_HEADER_BUTTON_' + this.sprint.getStatus().toUpperCase());
	}

	getDataRole(): string
	{
		return this.sprint.isActive() ? 'complete-sprint' : 'start-sprint';
	}

	disable()
	{
		this.disabled = true;

		this.updateDisabledState();
	}

	unDisable()
	{
		this.disabled = false;

		this.updateDisabledState();
	}

	updateDisabledState()
	{
		if (!this.node)
		{
			return;
		}

		const isDisabled = this.isDisabled();

		Dom.toggleClass(this.node, 'ui-btn-disabled', isDisabled);
		this.node.disabled = isDisabled;
		Dom.attr(this.node, 'aria-disabled', isDisabled ? 'true' : null);
	}

	isDisabled(): boolean
	{
		return (this.disabled || this.isAccessDenied());
	}

	isAccessDenied(): boolean
	{
		return (
			this.sprint.isActive() && !this.sprint.canComplete()
			|| this.sprint.isPlanned() && !this.sprint.canStart()
		);
	}
}
