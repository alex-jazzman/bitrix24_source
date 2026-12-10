import { Loc } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { Button, ButtonColor, ButtonIcon, ButtonSize } from 'ui.buttons';

type Params = {
	canCompleteSprint: boolean
}

export class CompleteSprintButton extends EventEmitter
{
	constructor(params: Params)
	{
		super();

		this.canCompleteSprint = params.canCompleteSprint;
		this.node = null;

		this.setEventNamespace('BX.Tasks.Scrum.ActiveSprintButton');
	}

	render(): HTMLElement
	{
		if (this.node)
		{
			return this.node;
		}

		const completeBtn = this.createButton();

		if (!this.canCompleteSprint)
		{
			completeBtn.setDisabled();
		}

		this.node = completeBtn.render();
		this.node.dataset.role = 'complete-sprint';
		this.node.dataset.testid = 'tasks-scrum-active-sprint-complete-btn';

		return this.node;
	}

	createButton(): Button
	{
		return new Button({
			text: Loc.getMessage('TASKS_SCRUM_ACTIONS_COMPLETE_SPRINT'),
			collapsedIcon: ButtonIcon.CHECK,
			color: ButtonColor.PRIMARY,
			size: ButtonSize.EXTRA_SMALL,
			round: true,
			noCaps: true,
			onclick: () => {
				this.onCompleteSprintClick();
			},
		});
	}

	onCompleteSprintClick()
	{
		if (this.canCompleteSprint)
		{
			this.emit('completeSprint', this.node);
		}
	}
}
