import { Dom, Loc } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { Button, ButtonColor, ButtonSize, ButtonStyle } from 'ui.buttons';
import { Main } from 'ui.icon-set.api.core';

export class BurnDownButton extends EventEmitter
{
	constructor()
	{
		super();

		this.setEventNamespace('BX.Tasks.Scrum.BurnDownButton');
	}

	render(): HTMLElement
	{
		const burnDownButton = new Button({
			text: Loc.getMessage('TASKS_SCRUM_ACTIVE_SPRINT_BUTTON'),
			color: ButtonColor.PRIMARY,
			size: ButtonSize.EXTRA_SMALL,
			round: true,
			noCaps: true,
			dataset: {
				testid: 'tasks-scrum-completed-sprint-burn-down-btn',
			},
			onclick: () => {
				this.onClick();
			},
		});

		const container = burnDownButton.render();
		let iconNode = null;
		const observer = new MutationObserver(() => {
			const isCollapsed = Dom.hasClass(container, ButtonStyle.COLLAPSED);
			if (isCollapsed === Boolean(iconNode))
			{
				return;
			}

			observer.disconnect();

			if (isCollapsed)
			{
				burnDownButton.setIcon(Main.GRAPHS_DIAGRAM);
				iconNode = container.firstElementChild;
			}
			else
			{
				Dom.remove(iconNode);
				iconNode = null;
				burnDownButton.setIcon(null);
			}

			observer.observe(container, { attributes: true, attributeFilter: ['class'] });
		});
		observer.observe(container, { attributes: true, attributeFilter: ['class'] });

		return container;
	}

	onClick()
	{
		this.emit('click');
	}
}
