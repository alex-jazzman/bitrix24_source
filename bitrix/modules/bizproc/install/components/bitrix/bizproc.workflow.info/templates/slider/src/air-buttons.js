import { Dom, Loc } from 'main.core';
import { type Button } from 'ui.buttons';

import { type AirViews } from './air-views';
import { TEST_ID } from './test-id';

export type AirTaskButton = {
	TARGET_USER_STATUS: number,
	NAME: string,
	TEXT: string,
	STYLE?: ?string,
};

export type AirButtonsOptions = {
	taskButtons: ?Array<AirTaskButton>,
	canDelegateTask: boolean,
	onDecision: (taskButton: AirTaskButton, button: Button) => void,
	onDelegate: (button: Button) => void,
};

/**
 * Draws the decisions of the task and «Делегировать» into the panel as Air buttons and returns them in the order
 * drawn: the card takes the panel out of reach and back through them. The style of a decision is the one the
 * table of `bizproc.task` gives - the same the row of the grid draws it with.
 */
export function renderAirButtons(
	panel: HTMLElement,
	options: AirButtonsOptions,
	views: AirViews,
): Array<Button>
{
	const buttons = [];

	if (options.taskButtons)
	{
		Dom.clean(panel);
		options.taskButtons.forEach((taskButton: AirTaskButton) => {
			const button = new views.Button({
				useAirDesign: true,
				...views.taskButtonAirAppearance(taskButton),
				size: views.ButtonSize.MEDIUM,
				text: taskButton.TEXT,
				onclick: (btn) => options.onDecision(taskButton, btn),
			});

			fitWidth(button);
			Dom.attr(button.getContainer(), 'title', taskButton.TEXT);
			Dom.attr(button.getContainer(), 'data-testid', `${TEST_ID.decision}${taskButton.NAME}`);
			Dom.append(button.getContainer(), panel);
			buttons.push(button);
		});
	}

	if (options.canDelegateTask)
	{
		const button = new views.Button({
			useAirDesign: true,
			style: views.DELEGATE_AIR_STYLE,
			size: views.ButtonSize.MEDIUM,
			text: Loc.getMessage('BPWFI_SLIDER_BUTTON_DELEGATE'),
			onclick: (btn) => options.onDelegate(btn),
		});

		fitWidth(button);
		Dom.attr(button.getContainer(), 'data-testid', TEST_ID.delegate);
		Dom.append(button.getContainer(), panel);
		buttons.push(button);
	}

	return buttons;
}

// the width of a button of the panel, the same as in the legacy view
function fitWidth(button: Button): void
{
	Dom.style(button.getContainer(), 'minWidth', '160px');
	Dom.style(button.getContainer(), 'maxWidth', '200px');
}
