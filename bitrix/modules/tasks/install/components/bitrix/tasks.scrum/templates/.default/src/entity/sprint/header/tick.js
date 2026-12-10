import {Dom, Event, Loc, Tag} from 'main.core';
import {EventEmitter} from 'main.core.events';

import {Sprint} from '../sprint';

export class Tick extends EventEmitter
{
	constructor(sprint: Sprint)
	{
		super(sprint);

		this.setEventNamespace('BX.Tasks.Scrum.Sprint.Header.Tick');

		this.sprint = sprint;

		this.node = null;
	}

	render(): HTMLElement
	{
		const uiClasses = 'ui-btn ui-btn-sm ui-btn-icon-angle-down';

		this.node = Tag.render`
			<button
				type="button"
				class="tasks-scrum__sprint--btn-dropdown ${uiClasses}"
				data-testid="scrum-sprint-header-tick-btn"
			></button>
		`;

		Event.bind(this.node, 'click', this.onClick.bind(this));

		this.setExpanded(!this.sprint.isHideContent());

		return this.node;
	}

	onClick()
	{
		this.emit('click');
	}

	upTick()
	{
		this.setExpanded(true);
	}

	downTick()
	{
		this.setExpanded(false);
	}

	setExpanded(isExpanded: boolean)
	{
		if (!this.node)
		{
			return;
		}

		Dom.toggleClass(this.node, '--up', isExpanded);
		Dom.attr(this.node, 'aria-expanded', isExpanded ? 'true' : 'false');
		Dom.attr(this.node, 'aria-label', this.getLabel(isExpanded));
	}

	getLabel(isExpanded: boolean): string
	{
		return Loc.getMessage(
			isExpanded
				? 'TASKS_SCRUM_SPRINT_HEADER_TICK_BUTTON_COLLAPSE'
				: 'TASKS_SCRUM_SPRINT_HEADER_TICK_BUTTON_EXPAND'
		);
	}
}
