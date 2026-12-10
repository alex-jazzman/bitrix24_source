import { Dom, Loc, Type } from 'main.core';
import { type Button } from 'ui.buttons';

import { type TaskButtonViews } from './air-views';
import { renderAirButtons, type AirButtonsOptions, type AirTaskButton } from './air-buttons';
import { TEST_ID } from './test-id';

/**
 * Draws the decisions of the task and «Делегировать» into the panel in the view the server chose for the card
 * and returns them in the order drawn: the card takes the panel out of reach and back through them.
 */
export function renderTaskButtons(
	panel: HTMLElement,
	options: AirButtonsOptions,
	useAirDesign: boolean,
	views: TaskButtonViews,
): Array<Button>
{
	if (useAirDesign)
	{
		return renderAirButtons(panel, options, views);
	}

	return renderLegacyButtons(panel, options, views);
}

function renderLegacyButtons(
	panel: HTMLElement,
	options: AirButtonsOptions,
	views: TaskButtonViews,
): Array<Button>
{
	const buttons = [];

	if (options.taskButtons)
	{
		Dom.clean(panel);
		options.taskButtons.forEach((taskButton: AirTaskButton) => {
			const button = new views.Button({
				color: buttonColor(taskButton, views),
				round: true,
				size: views.ButtonSize.MEDIUM,
				text: taskButton.TEXT,
				onclick: (btn) => options.onDecision(taskButton, btn),
			});

			Dom.style(button.getContainer(), 'minWidth', '160px');
			Dom.style(button.getContainer(), 'maxWidth', '200px');
			Dom.attr(button.getContainer(), 'title', taskButton.TEXT);
			// the decision is named by the field of the task, the same name the list of processes
			// offers a group decision by - so a test says which decision it takes, not which caption
			Dom.attr(button.getContainer(), 'data-testid', `${TEST_ID.decision}${taskButton.NAME}`);
			Dom.append(button.getContainer(), panel);
			buttons.push(button);
		});
	}

	if (options.canDelegateTask)
	{
		const button = new views.Button({
			color: views.ButtonColor.LINK,
			size: views.ButtonSize.MEDIUM,
			text: Loc.getMessage('BPWFI_SLIDER_BUTTON_DELEGATE'),
			onclick: (btn) => options.onDelegate(btn),
		});

		Dom.style(button.getContainer(), 'minWidth', '160px');
		Dom.style(button.getContainer(), 'maxWidth', '200px');
		Dom.attr(button.getContainer(), 'data-testid', TEST_ID.delegate);
		Dom.append(button.getContainer(), panel);
		buttons.push(button);
	}

	return buttons;
}

/**
 * The palette of an answer. An activity that lets its author pick one names it in the contract of the
 * button; everywhere else - every legacy task of the module - the colour still follows the status the
 * answer leads to.
 */
function buttonColor(taskButton: AirTaskButton, views: TaskButtonViews): string
{
	if (Type.isStringFilled(taskButton.STYLE))
	{
		return taskButton.STYLE;
	}

	const targetStatus = new views.UserStatus(taskButton.TARGET_USER_STATUS);
	const isDecline = targetStatus.isNo() || targetStatus.isCancel();

	return isDecline ? views.ButtonColor.LIGHT_BORDER : views.ButtonColor.SUCCESS;
}
