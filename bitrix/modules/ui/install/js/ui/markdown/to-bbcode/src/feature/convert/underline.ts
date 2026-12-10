import { Type } from 'main.core';
import { type MarkdownInlineNode } from 'ui.markdown.parser';

const underlineTag = /^<(\/?)(ins|u)\s*>$/i;

/**
 * Maps the index of every opening <ins> or <u> among siblings to the index of its closing tag;
 * a tag without its pair is left out.
 */
export function underlinePairs(nodes: readonly MarkdownInlineNode[]): Map<number, number>
{
	const pairs = new Map<number, number>();
	const open = new Map<string, number[]>();
	for (const [index, node] of nodes.entries())
	{
		const match = node.type === 'htmlInline' ? underlineTag.exec(node.value) : null;
		if (Type.isNull(match))
		{
			continue;
		}
		const name = match[2].toLowerCase();
		const stack = open.get(name) ?? [];
		open.set(name, stack);
		if (match[1] === '')
		{
			stack.push(index);
		}
		else if (stack.length > 0)
		{
			pairs.set(stack.pop()!, index);
		}
	}

	return pairs;
}
