import {Event, Loc, Tag} from 'main.core';
import {EventEmitter} from 'main.core.events';

import {Sprint} from '../../sprint';

export class ChartIcon extends EventEmitter
{
	constructor(sprint: Sprint)
	{
		super(sprint);

		this.setEventNamespace('BX.Tasks.Scrum.Sprint.Header.Info.ChartIcon');

		this.sprint = sprint;

		this.node = null;
	}

	render(): HTMLElement
	{
		const uiChartStyles = 'ui-btn ui-btn-xs ui-btn-light ui-btn-round';

		this.node = Tag.render`
			<button
				type="button"
				class="tasks-scrum__sprint--btn-burn-down-chart"
				aria-label="${Loc.getMessage('TASKS_SCRUM_SPRINT_HEADER_INFO_CHART_BUTTON')}"
				data-testid="scrum-sprint-header-chart-btn"
			>
				<span class="tasks-scrum__sprint--icon-burn-down-chart ${uiChartStyles}"></span>
			</button>
		`;

		Event.bind(this.node, 'click', this.onClick.bind(this));

		return this.node;
	}

	onClick()
	{
		this.emit('click');
	}
}