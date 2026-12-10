import { Text as TypographyText } from 'ui.system.typography';

const NAME_TEST_ID = 'bizproc-ai-agents-grid-agent-title';

export function createAgentNameNode(agentName: string): HTMLElement
{
	const nameNode = TypographyText.render(
		agentName,
		{
			size: 'md',
			accent: true,
			tag: 'div',
			className: 'bizproc-ai-agents-grid-agent-name bizproc-ai-agents-one-line-height',
		},
	);

	nameNode.dataset.testId = NAME_TEST_ID;
	nameNode.title = agentName;

	return nameNode;
}

export function setAgentNameInteractive(nameNode: HTMLElement, interactive: boolean): HTMLElement
{
	const tagName = interactive ? 'BUTTON' : 'DIV';
	if (nameNode.tagName === tagName)
	{
		return nameNode;
	}

	const replacement = document.createElement(tagName.toLowerCase());
	for (const attribute of nameNode.attributes)
	{
		replacement.setAttribute(attribute.name, attribute.value);
	}
	replacement.textContent = nameNode.textContent;
	if (interactive)
	{
		replacement.type = 'button';
		replacement.removeAttribute('tabindex');
	}
	else
	{
		replacement.removeAttribute('type');
	}

	nameNode.replaceWith(replacement);

	return replacement;
}
