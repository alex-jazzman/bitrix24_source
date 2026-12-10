import { $isElementNode, $isDecoratorNode, type LexicalNode, type RangeSelection } from 'ui.lexical.core';
import { $isListItemNode } from 'ui.lexical.list';
import { $isTableCellNode } from 'ui.lexical.table';

import { type SchemeValidation } from '../../scheme-validation';

/**
 * The node types a paste may land in. Which bbcode tag each of them stands for is the declaration of
 * the plugin that owns the node, read out of the scheme rather than repeated here; the one thing the
 * declaration cannot carry is the header cell, which a table cell only knows about itself.
 */
const CONTAINER_TYPES: ReadonlySet<string> = new Set(['root', 'listitem', 'quote', 'spoiler-content', 'tablecell']);

export type MarkdownPasteContext = { key: string; targetTag: string; allowBlocks: boolean };

function getTargetTag(node: LexicalNode, scheme: SchemeValidation): string | undefined
{
	if ($isTableCellNode(node))
	{
		return node.hasHeader() ? 'th' : 'td';
	}

	return scheme.getBBCodeType(node.getType());
}

/**
 * Where pasted blocks land: lexical splits the list of an item and puts them into the parent of
 * the list, so the conversion is shaped for that container rather than for the item.
 */
function getTarget(container: LexicalNode, scheme: SchemeValidation): Omit<MarkdownPasteContext, 'key'> | null
{
	const landing = $isListItemNode(container) ? container.getParent()?.getParent() : container;
	if (!landing || !CONTAINER_TYPES.has(landing.getType()))
	{
		return null;
	}

	const targetTag = getTargetTag(landing, scheme);

	return targetTag === undefined ? null : { targetTag, allowBlocks: !$isTableCellNode(landing) };
}

function getContext(node: LexicalNode, scheme: SchemeValidation): MarkdownPasteContext | null
{
	let container: MarkdownPasteContext | null = null;
	let current: LexicalNode | null = node;
	while (current)
	{
		const type = current.getType();
		if (type === 'code' || type === 'spoiler-title' || $isDecoratorNode(current))
		{
			return null;
		}

		if (!container && CONTAINER_TYPES.has(type))
		{
			const target = getTarget(current, scheme);
			if (!target)
			{
				return null;
			}

			container = { key: current.getKey(), ...target };
		}
		else if (!container && $isElementNode(current) && current.isShadowRoot())
		{
			return null;
		}

		current = current.getParent();
	}

	return container;
}

export function $getMarkdownPasteContext(
	selection: RangeSelection,
	scheme: SchemeValidation,
): MarkdownPasteContext | null
{
	const context = getContext(selection.anchor.getNode(), scheme);
	if (!context)
	{
		return null;
	}

	const nodes = [...selection.getNodes(), selection.focus.getNode()];

	return nodes.every((node) => getContext(node, scheme)?.key === context.key) ? context : null;
}
