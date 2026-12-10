import { Dom, Loc, Tag, Type } from 'main.core';
import { SidePanel } from 'main.sidepanel';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { Headline, Text as TypographyText } from 'ui.system.typography';

import { type AccessRequestSliderParams } from '../types';

// One panel per agent: the id carries the copy, so a card of another agent is a panel of its own.
const SLIDER_ID_PREFIX = 'bizproc:ai-agent-access-request:';
const SLIDER_WIDTH = 700;

const TEST_ID = {
	CONTENT: 'bizproc-ai-agents-grid-access-request',
	DESCRIPTION: 'bizproc-ai-agents-grid-access-request-description',
	CONFIRM: 'bizproc-ai-agents-grid-access-request-confirm',
	CANCEL: 'bizproc-ai-agents-grid-access-request-cancel',
};

const renderTitle = (agentName: ?string): HTMLElement => {
	return Headline.render(
		Loc.getMessage('BIZPROC_AI_AGENTS_GRID_ACCESS_REQUEST_TITLE', { '#NAME#': agentName ?? '' }),
		{ size: 'md', tag: 'div' },
	);
};

const renderLine = (text: string, testId: ?string = null): HTMLElement => {
	const line = TypographyText.render(text, {
		size: 'md',
		tag: 'div',
		className: 'bizproc-ai-agents__access-request-line',
	});

	if (testId)
	{
		Dom.attr(line, 'data-test-id', testId);
	}

	return line;
};

/**
 * The description is written by the owner of the agent and arrives raw, so it goes into the card as
 * the text content of its own node: a node built out of it would run whatever markup it carries.
 *
 * An agent without a description gets no empty line.
 */
const renderDescription = (agentDescription: ?string): ?HTMLElement => {
	if (!Type.isStringFilled(agentDescription))
	{
		return null;
	}

	return renderLine(agentDescription, TEST_ID.DESCRIPTION);
};

const createButton = (phraseCode: string, style: string, testId: string, onclick: () => void): Button => {
	const button = new Button({
		text: Loc.getMessage(phraseCode),
		size: ButtonSize.LARGE,
		style,
		useAirDesign: true,
		onclick,
	});

	Dom.attr(button.getContainer(), 'data-test-id', testId);

	return button;
};

const renderButtons = (onConfirm: () => void): HTMLElement => {
	const confirmButton = createButton(
		'BIZPROC_AI_AGENTS_GRID_ACCESS_REQUEST_BUTTON',
		AirButtonStyle.FILLED,
		TEST_ID.CONFIRM,
		onConfirm,
	);

	const cancelButton = createButton(
		'BIZPROC_AI_AGENTS_GRID_ACCESS_REQUEST_BUTTON_CANCEL',
		AirButtonStyle.PLAIN,
		TEST_ID.CANCEL,
		() => SidePanel.Instance.close(),
	);

	return Tag.render`
		<div class="bizproc-ai-agents__access-request-buttons">
			${confirmButton.render()}
			${cancelButton.render()}
		</div>
	`;
};

const renderContent = (params: AccessRequestSliderParams, onConfirm: () => void): HTMLElement => {
	const lines = [
		renderTitle(params.agentName),
		renderLine(Loc.getMessage('BIZPROC_AI_AGENTS_GRID_ACCESS_REQUEST_AGENT_RUNNING')),
		renderDescription(params.agentDescription),
		renderLine(Loc.getMessage(
			'BIZPROC_AI_AGENTS_GRID_ACCESS_REQUEST_OWNER_DECIDES',
			{ '#OWNER#': params.ownerName ?? '' },
		)),
		renderButtons(onConfirm),
	].filter(Boolean);

	const content = Tag.render`
		<div class="ui-sidepanel-layout bizproc-ai-agents__access-request --ui-context-content-light">
			${lines}
		</div>
	`;

	Dom.attr(content, 'data-test-id', TEST_ID.CONTENT);

	return content;
};

/**
 * Asks the user to confirm the request for access to a foreign launched copy. The confirmation lives
 * in a side panel and not in a modal dialog: the card carries the name of the agent, its description
 * and the name of the owner who decides, and that is a page of content rather than a question.
 *
 * Resolves with the decision of the user; closing the panel by the cross, Esc or the cancel button
 * resolves with false, so the caller asks nothing of the server. The request itself belongs to the
 * caller.
 */
export const showRequestAccessSlider = (params: AccessRequestSliderParams): Promise<boolean> => {
	return new Promise((resolve) => {
		let isConfirmed = false;

		const confirm = (): void => {
			isConfirmed = true;
			SidePanel.Instance.close();
		};

		const isOpened = SidePanel.Instance.open(`${SLIDER_ID_PREFIX}${params.templateId}`, {
			width: SLIDER_WIDTH,
			cacheable: false,
			// The panel (role=dialog) takes its accessible name from this option; the visible heading
			// of the card lives in the content, so there is no duplicate.
			title: params.agentName ?? '',
			contentCallback: () => renderContent(params, confirm),
			events: {
				// The only place the decision leaves from: a panel closed in any way settles the
				// promise, so the caller is never left waiting.
				onCloseComplete: () => resolve(isConfirmed),
			},
		});

		if (isOpened !== true)
		{
			// A panel that refused to open sends no close event, and the caller would wait for it
			// forever - with its button stuck in the waiting state until the page is reloaded.
			resolve(false);
		}
	});
};
