import { BBCodeParser, UNLINKED_TAGS, WRAPPING_QUOTES_REGEX } from 'ui.bbcode.parser';
import {
	DefaultBBCodeScheme,
	type BBCodeRootNode,
	type BBCodeContentNode,
	type BBCodeElementNode,
} from 'ui.bbcode.model';

import { type ConversionLimits, planDepthHeadroom } from '../../const/limits';
import { isBlockPlan } from '../build/build';
import { holdsLink, linklessTexts } from '../linkify/linkify';
import { ConversionRefusal } from '../validate/validate';

type ComparableNode = { name: string; value: string; attributes: string; children: ComparableNode[] };

function loss(): never
{
	throw new ConversionRefusal('metadata-dropped', 'unsupported', 'lossy-content');
}

function inspect(root: BBCodeRootNode, limits: ConversionLimits): ComparableNode[]
{
	const result: ComparableNode[] = [];
	const stack = [{ nodes: root.getChildren(), target: result, depth: 1 }];
	let count = 1;
	while (stack.length > 0)
	{
		const frame = stack.pop()!;

		for (const [index, node] of frame.nodes.entries())
		{
			if (isBlockSeparator(frame.nodes, index))
			{
				continue;
			}
			const name = node.getName();
			const value = readValue(node);
			const previous = frame.target.at(-1);
			if (name === '#text' && previous?.name === '#text')
			{
				previous.value += value;
				continue;
			}
			// Only what is compared is charged: the separator and the split of a text are layout of the output.
			checkStructure(++count, frame.depth, limits);
			const comparable = { name, value, attributes: readAttributes(node), children: [] };
			frame.target.push(comparable);
			stack.push({ nodes: node.getChildren(), target: comparable.children, depth: frame.depth + 1 });
		}
	}

	return result;
}

function isBlockSeparator(nodes: BBCodeContentNode[], index: number): boolean
{
	if (nodes[index].getName() !== '#linebreak')
	{
		return false;
	}

	// A line break next to a block tag separates blocks rather than carrying content.
	return isBlockPlan(nodes[index - 1]?.getName() ?? '')
		|| isBlockPlan(nodes[index + 1]?.getName() ?? '')
	;
}

function checkStructure(count: number, depth: number, limits: ConversionLimits): void
{
	if (count > limits.maxBBCodeNodes)
	{
		throw new ConversionRefusal('output-nodes', 'limit-exceeded');
	}

	if (depth > limits.maxDepth + planDepthHeadroom)
	{
		throw new ConversionRefusal('depth', 'limit-exceeded');
	}
}

// Attributes such as a cell span are compared as sorted pairs: reading back may change their order.
function readAttributes(node: BBCodeContentNode): string
{
	if (!('getAttributes' in node))
	{
		return '';
	}

	return Object.entries(node.getAttributes())
		.map(([key, value]) => `${key}=${String(value)}`)
		.sort()
		.join(' ')
	;
}

function readValue(node: BBCodeContentNode): string
{
	if (node.getName() === '#text')
	{
		return String(node.getContent());
	}

	if ('getValue' in node)
	{
		return String(node.getValue());
	}

	return '';
}

type WrittenValue = { node: BBCodeElementNode; value: string };

// The tokenizer strips one pair of wrapping quotes from a tag value, so such a value is written with another pair.
function quoteValues(root: BBCodeRootNode): WrittenValue[]
{
	const written: WrittenValue[] = [];
	const stack: BBCodeContentNode[] = [...root.getChildren()];
	while (stack.length > 0)
	{
		const node = stack.pop()!;
		stack.push(...node.getChildren());
		if (node.getName().startsWith('#') || !('setValue' in node))
		{
			continue;
		}
		const value = String(node.getValue());
		if (!WRAPPING_QUOTES_REGEX.test(value))
		{
			continue;
		}
		written.push({ node, value });
		node.setValue(`"${value}"`);
	}

	return written;
}

function stringify(root: BBCodeRootNode, limits: ConversionLimits): string
{
	const fragments: string[] = [];
	let length = 0;
	for (const node of root.getChildren())
	{
		const fragment = node.toString();
		length += fragment.length;
		if (length > limits.maxBBCodeLength)
		{
			throw new ConversionRefusal('output-length', 'limit-exceeded');
		}
		fragments.push(fragment);
	}

	return fragments.join('');
}

// Compared node by node to stop at the first difference without building large strings.
function isSameTree(before: readonly ComparableNode[], after: readonly ComparableNode[]): boolean
{
	return before.length === after.length
		&& before.every((node, index) => node.name === after[index].name
			&& node.value === after[index].value
			&& node.attributes === after[index].attributes
			&& isSameTree(node.children, after[index].children))
	;
}

// Asks once per text node the reader would linkify, and not about a text the prediction read whole already.
function holdsReaderLink(root: BBCodeRootNode, linkless: ReadonlySet<string>): boolean
{
	const stack: BBCodeContentNode[] = [...root.getChildren()];
	while (stack.length > 0)
	{
		const node = stack.pop()!;

		if (node.getName() === '#text')
		{
			const text = String(node.getContent());
			if (!linkless.has(text) && holdsLink(text))
			{
				return true;
			}
			continue;
		}

		if (!UNLINKED_TAGS.has(node.getName()))
		{
			stack.push(...node.getChildren());
		}
	}

	return false;
}

// Reads the output back as the editor does and refuses output that does not mean the tree it was built from.
export function serialize(root: BBCodeRootNode, limits: ConversionLimits, linkify: boolean): string
{
	const before = inspect(root, limits);
	const written = quoteValues(root);
	try
	{
		const bbcode = stringify(root, limits);
		const scheme = new DefaultBBCodeScheme({ fileTag: 'none' } as never);
		const parsed = new BBCodeParser({ scheme, linkify: false }).parse(bbcode);
		const linkless = linklessTexts.get(root) ?? new Set();
		// whatever the encoder could not escape comes back as markup
		if (!isSameTree(before, inspect(parsed, limits)) || (linkify && holdsReaderLink(parsed, linkless)))
		{
			loss();
		}

		return bbcode;
	}
	finally
	{
		for (const { node, value } of written)
		{
			node.setValue(value);
		}
	}
}
