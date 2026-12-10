import { BaseEvent, EventEmitter } from 'main.core.events';
import { FocusNavigator, InteractivityChecker } from 'ui.a11y';
import { SidePanel } from '../../service/side.panel';
import { ViewInfo, Views } from '../../view/view';
import { Sprint } from './sprint';

type Params = {
	groupId: number,
	sidePanel: SidePanel,
	views: Views,
	pathToBurnDown: string
};

const SLIDER_CLOSE_EVENT = 'SidePanel.Slider:onCloseComplete';

function getFocusedNode(): ?HTMLElement
{
	return (FocusNavigator.isFocusLost() ? null : FocusNavigator.getActiveElement());
}

export class SprintSidePanel extends EventEmitter
{
	constructor(params: Params)
	{
		super(params);

		this.setEventNamespace('BX.Tasks.Scrum.SprintSidePanel');

		this.sidePanel = params.sidePanel;
		this.groupId = parseInt(params.groupId, 10);
		this.views = params.views;
		this.pathToBurnDown = params.pathToBurnDown ?? '';
	}

	showStartForm(sprint: Sprint, opener: ?HTMLElement = null)
	{
		const triggerNode = getFocusedNode();

		this.sidePanel.showByExtension(
			'Sprint-Start-Form',
			{
				groupId: this.groupId,
				sprintId: sprint.getId(),
				opener,
			}
		)
			.then((extension) => {
				if (extension)
				{
					const stopFocusReturn = this.returnFocusOnClose(triggerNode);

					extension.subscribe('afterStart', (baseEvent: BaseEvent) => {
						stopFocusReturn();
						location.href = this.views.find((view: ViewInfo) => view.id === 'activeSprint')?.url;
					});
				}
			})
		;
	}

	showCompletionForm(opener: ?HTMLElement = null)
	{
		const triggerNode = getFocusedNode();

		this.sidePanel.showByExtension(
			'Sprint-Completion-Form',
			{
				groupId: this.groupId,
				opener,
			}
		)
			.then((extension) => {
				if (extension)
				{
					const stopFocusReturn = this.returnFocusOnClose(triggerNode);

					extension.subscribe('afterComplete', (baseEvent: BaseEvent) => {
						stopFocusReturn();
						location.href = this.views.find((view: ViewInfo) => view.id === 'plan')?.url;
					});
					extension.subscribe('taskClick', (baseEvent: BaseEvent) => {
						this.emit('showTask', baseEvent.getData());
					});
				}
			})
		;
	}

	showBurnDownChart(sprint: Sprint)
	{
		if (this.pathToBurnDown)
		{
			const triggerNode = getFocusedNode();

			this.sidePanel.openSidePanel(this.pathToBurnDown.replace('#sprint_id#', sprint.getId()));

			this.returnFocusOnClose(triggerNode);
		}
		else
		{
			throw new Error('Could not find a page to display the chart.');
		}
	}

	/**
	 * The slider gives the focus back to its own captured trigger, so this only covers what its trap
	 * leaves open: the focus was lost or stayed inside the closing slider. A trigger detached from the
	 * document is out of reach here as well: the guard below refuses it.
	 * Returns a canceller for the paths that leave the page after the action.
	 */
	returnFocusOnClose(triggerNode: ?HTMLElement): () => void
	{
		const sidePanel = this.sidePanel.getTopSidePanel();

		if (triggerNode === null || sidePanel === null)
		{
			return () => {};
		}

		const returnFocus = () => {
			const activeNode = FocusNavigator.getActiveElement();
			const isFocusInsideSidePanel = (activeNode !== null && sidePanel.getContainer().contains(activeNode));

			if (
				(FocusNavigator.isFocusLost() || isFocusInsideSidePanel)
				&& InteractivityChecker.isFocusable(triggerNode)
			)
			{
				triggerNode.focus();
			}
		};

		EventEmitter.subscribeOnce(sidePanel, SLIDER_CLOSE_EVENT, returnFocus);

		return () => EventEmitter.unsubscribe(sidePanel, SLIDER_CLOSE_EVENT, returnFocus);
	}
}
