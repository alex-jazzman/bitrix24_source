import { Dom, Event, Tag, Text } from 'main.core';
import { Hint } from 'ui.hint';
import { Text as TypographyText } from 'ui.system.typography';

import { type AgentInfoFieldType } from '../types';
import { createAgentNameNode } from './agent-name-control';
import { BaseField } from './base-field';

const descriptionHint = Hint.createInstance();

export class AgentInfoField extends BaseField
{
	render(params: AgentInfoFieldType): void
	{
		const agentName = params.name ?? '';
		const agentDescription = params.description ?? '';

		const nameNode = createAgentNameNode(agentName);
		const nameContainer = Tag.render`<div class="bizproc-ai-agents-grid-agent-name-container"></div>`;
		Dom.append(nameNode, nameContainer);

		if (agentDescription !== '')
		{
			this.appendDescriptionHint(nameContainer, agentDescription);
		}

		const descriptionNode = this.createAgentDescriptionNode(agentDescription);

		Dom.attr(descriptionNode, 'title', agentDescription);

		this.appendToFieldNode(nameContainer);
		this.appendToFieldNode(descriptionNode);
	}

	appendDescriptionHint(nameContainer: HTMLElement, description: string): void
	{
		const hintNode = Tag.render`<button type="button" class="bizproc-ai-agents-grid-agent-description-hint" data-hint-outline></button>`;
		const encodedDescription = Text.encode(description).replaceAll(/\r?\n/g, '<br>');

		Dom.attr(hintNode, 'aria-label', description);
		Dom.attr(hintNode, 'data-hint', description);
		Dom.attr(hintNode, 'data-test-id', 'bizproc-ai-agents-grid-agent-description-hint');

		descriptionHint.initNode(hintNode);

		Event.bind(hintNode, 'focus', () => descriptionHint.show(hintNode, encodedDescription, false, true));
		Event.bind(hintNode, 'blur', () => descriptionHint.hide());
		Event.bind(hintNode, 'keydown', (event) => {
			if (event.key === 'Escape')
			{
				descriptionHint.hide();
			}
		});

		Dom.append(hintNode, nameContainer);
	}

	createAgentDescriptionNode(agentDescription: string): HTMLElement
	{
		return TypographyText.render(
			agentDescription,
			{
				size: 'xs',
				accent: false,
				tag: 'div',
				className: 'bizproc-ai-agents-grid-agent-description bizproc-ai-agents-two-lines-height',
			},
		);
	}
}
