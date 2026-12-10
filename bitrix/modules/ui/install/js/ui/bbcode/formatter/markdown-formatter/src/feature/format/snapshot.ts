import { Type } from 'main.core';
import { BBCodeNode, BBCodeElementNode, BBCodeTextNode, type BBCodeContentNode } from 'ui.bbcode.model';

import { styleFlags } from '../../const/tag';
import { normalizeLines } from '../../lib/escape/escape';
import { type DocumentNode } from '../../model/document/document';
import { isBlockName } from './block';
import { FormatState } from './state';

function valueText(value: unknown, node: DocumentNode, state: FormatState): string
{
	if (!Type.isString(value) && !Type.isNumber(value) && !Type.isBoolean(value) && !Type.isNull(value))
	{
		state.fail('invalid-source', node);
	}
	const text = Type.isNull(value) ? '' : String(value);
	state.consumeSource(text, node);

	return text;
}

type NodeFields = Pick<DocumentNode, 'text' | 'value' | 'void' | 'attributes'>;

function readFields(source: BBCodeNode | BBCodeContentNode, node: DocumentNode, state: FormatState): NodeFields
{
	const fields = { text: '', value: '', void: false, attributes: [] as [string, string][] };
	if (source instanceof BBCodeTextNode)
	{
		fields.text = valueText(source.getContent(), node, state);
	}

	if (!(source instanceof BBCodeElementNode))
	{
		return fields;
	}
	fields.value = valueText(source.getValue(), node, state);
	fields.void = source.isVoid();
	const attributes: [string, string][] = [];
	// eslint-disable-next-line no-restricted-syntax -- Enforce the budget before allocating all attribute keys.
	for (const key in source.attributes)
	{
		if (Object.hasOwn(source.attributes, key))
		{
			state.consumeSource(key, node);
			attributes.push([key, valueText(source.attributes[key], node, state)]);
		}
	}
	fields.attributes = attributes;

	return fields;
}

function leafText(node: DocumentNode): string
{
	if (node.name === '#text')
	{
		return normalizeLines(node.text);
	}

	if (node.name === '#linebreak')
	{
		return '\n';
	}

	return node.name === '#tab' ? '\t' : '';
}

function trimEdgeLinebreaks(node: DocumentNode): void
{
	let start = 0;
	while (node.children[start]?.name === '#linebreak')
	{
		start++;
	}

	let end = node.children.length;
	while (end > start && node.children[end - 1]?.name === '#linebreak')
	{
		end--;
	}

	if (start > 0 || end < node.children.length)
	{
		node.children.splice(end, node.children.length - end);
		node.children.splice(0, start);
	}
}

export function snapshot(source: BBCodeNode, state: FormatState): DocumentNode
{
	const pending: { source: BBCodeNode | BBCodeContentNode; parent: DocumentNode | null; depth: number }[] = [
		{ source, parent: null, depth: 0 },
	];
	const seen = new Set<BBCodeNode | BBCodeContentNode>();
	let root: DocumentNode | null = null;
	const nodes: DocumentNode[] = [];
	const content = { text: '' };
	const textParts: string[] = [];
	let textLength = 0;
	while (pending.length > 0)
	{
		const item = pending.pop()!;
		if (!(item.source instanceof BBCodeNode) || seen.has(item.source))
		{
			state.fail('invalid-source');
		}
		const node: DocumentNode = {
			index: seen.size,
			name: item.source.getName(),
			text: '',
			value: '',
			attributes: [],
			void: false,
			children: [],
			multiline: false,
			containsBlock: false,
			style: item.parent?.style ?? 0,
			content,
			start: textLength,
			end: textLength,
		};
		if (seen.size >= state.limits.maxNodes)
		{
			state.fail('node-count', node);
		}

		if (item.depth > state.limits.maxDepth)
		{
			state.fail('depth', node);
		}
		node.style |= styleFlags[node.name] ?? 0;
		seen.add(item.source);
		nodes.push(node);
		Object.assign(node, readFields(item.source, node, state));
		const text = leafText(node);
		textParts.push(text);
		textLength += text.length;
		node.end = textLength;

		if (item.parent)
		{
			item.parent.children.push(node);
		}
		else
		{
			root = node;
		}
		const children = item.source.children;
		if (!Array.isArray(children))
		{
			state.fail('invalid-source', node);
		}

		if (children.length + seen.size + pending.length > state.limits.maxNodes)
		{
			state.fail('node-count', node);
		}

		for (let index = children.length - 1; index >= 0; index--)
		{
			pending.push({ source: children[index], parent: node, depth: item.depth + 1 });
		}
	}

	content.text = textParts.join('');
	for (let index = nodes.length - 1; index >= 0; index--)
	{
		const node = nodes[index];
		node.end = node.children.at(-1)?.end ?? node.end;
		node.containsBlock = isBlockName(node.name)
			|| node.children.some((child) => child.containsBlock)
		;
		node.multiline = node.name === '#linebreak' || /[\n\r]/.test(node.text)
			|| /[\n\r]/.test(node.value) || node.children.some((child) => child.multiline)
		;
	}

	for (const node of nodes)
	{
		// Edge lines of a code block are its content, as they are on the paste side.
		if (isBlockName(node.name) && node.name !== 'code')
		{
			trimEdgeLinebreaks(node);
		}
	}

	return root!;
}
