import { Type } from 'main.core';
import { BBCodeElementNode, BBCodeNode, BBCodeScheme } from 'ui.bbcode.model';
import { createEmptyParagraphs } from './create-empty-paragraphs';
import { shouldWrapInParagraph } from './should-wrap-in-paragraph';

export function wrapTextNodes(nodes: Array<BBCodeNode>, scheme: BBCodeScheme): Array<BBCodeElementNode>
{
	const result = [];
	let currentParagraph = null;
	let lineBreaks = 0;
	const dropsTabs = paragraphDropsTabs(scheme);

	for (const node of nodes)
	{
		if (scheme.isNewLine(node))
		{
			lineBreaks++;

			continue;
		}

		if (shouldWrapInParagraph(node))
		{
			if (currentParagraph === null || lineBreaks >= 2)
			{
				result.push(...createEmptyParagraphs(scheme, lineBreaks - 2));
				currentParagraph = scheme.createElement({ name: 'p' });
				result.push(currentParagraph);
			}
			else if (lineBreaks === 1)
			{
				currentParagraph.appendChild(scheme.createNewLine());
			}

			// A paragraph that takes no tab drops it once it is in the tree. Handed over one by one, the tabs
			// are copied into its list of refused children anew each time: a square of their number
			if (!dropsTabs || !scheme.isTab(node))
			{
				currentParagraph.appendChild(node);
			}
		}
		else
		{
			if (lineBreaks > 2)
			{
				result.push(...createEmptyParagraphs(scheme, lineBreaks - 2));
			}

			result.push(node);
			currentParagraph = null;
		}

		lineBreaks = 0;
	}

	// to avoid a height collapsing for empty elements
	if (result.length === 0)
	{
		return [scheme.createElement({ name: 'p' })];
	}

	return result;
}

// The paragraph drops a tab on its own when it neither takes it, nor converts its children, nor decides on refused ones
function paragraphDropsTabs(scheme: BBCodeScheme): boolean
{
	const paragraph = scheme.getTagScheme('p');

	return Boolean(paragraph)
		&& !scheme.isChildAllowed('p', '#tab')
		&& !Type.isFunction(paragraph.getChildConverter())
		&& !paragraph.hasNotAllowedChildrenCallback();
}
