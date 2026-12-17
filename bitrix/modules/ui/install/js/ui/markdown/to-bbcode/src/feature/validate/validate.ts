import { Type } from 'main.core';
import { mergeLimits } from 'ui.markdown.parser';

import {
	type MarkdownToBBCodeInput,
	type MarkdownToBBCodeOptions,
	type DiagnosticCode,
	type UnsupportedReason,
} from '../../model/result/result';
import { type ConversionBudgetName, type ConversionLimits, conversionBudgets } from '../../const/limits';

export class ConversionRefusal extends Error
{
	readonly code: DiagnosticCode;
	readonly status: 'unsupported' | 'invalid-source' | 'limit-exceeded';
	readonly reason: UnsupportedReason | null;

	constructor(
		code: DiagnosticCode,
		status: 'unsupported' | 'invalid-source' | 'limit-exceeded',
		reason: UnsupportedReason | null = null,
	)
	{
		super(code);
		this.code = code;
		this.status = status;
		this.reason = reason;
	}
}

export function settings(
	options: MarkdownToBBCodeOptions,
): { limits: ConversionLimits; rejectLoss: boolean; altAttribute: boolean }
{
	if (!Type.isPlainObject(options))
	{
		throw new TypeError('Expected conversion options');
	}

	if (options.lossPolicy !== undefined && !Type.isString(options.lossPolicy))
	{
		throw new TypeError('Expected a loss policy string');
	}

	if (options.lossPolicy !== undefined && !['simplify', 'reject'].includes(options.lossPolicy))
	{
		throw new RangeError('Unknown loss policy');
	}
	if (options.imageAlt !== undefined && !Type.isString(options.imageAlt))
	{
		throw new TypeError('Expected an image alt string');
	}

	if (options.imageAlt !== undefined && !['text', 'attribute'].includes(options.imageAlt))
	{
		throw new RangeError('Unknown image alt');
	}
	const limits = mergeLimits(conversionBudgets[budgetName(options.budget)], options.limits);

	return { limits, rejectLoss: options.lossPolicy === 'reject', altAttribute: options.imageAlt === 'attribute' };
}

function budgetName(budget: unknown): ConversionBudgetName
{
	if (budget === undefined)
	{
		return 'default';
	}

	if (!Type.isString(budget))
	{
		throw new TypeError('Expected a budget string');
	}

	if (budget !== 'default' && budget !== 'document')
	{
		throw new RangeError('Unknown budget');
	}

	return budget;
}

const blocks = ['paragraph', 'heading', 'blockquote', 'list', 'codeBlock', 'htmlBlock', 'thematicBreak', 'table'];
const inlines = ['text', 'softBreak', 'hardBreak', 'strong', 'emphasis', 'strikethrough', 'inlineCode',
	'link', 'image', 'htmlInline'];
const childTypes: Record<string, readonly string[]> = {
	root: blocks,
	blockquote: blocks,
	listItem: blocks,
	paragraph: inlines,
	heading: inlines,
	strong: inlines,
	emphasis: inlines,
	strikethrough: inlines,
	link: inlines,
	list: ['listItem'],
	table: ['tableRow'],
	tableRow: ['tableCell'],
	tableCell: inlines,
};

const valueTypes = new Set(['text', 'inlineCode', 'codeBlock', 'htmlBlock', 'htmlInline']);

function invalid(): never
{
	throw new ConversionRefusal('invalid-source', 'invalid-source');
}

function record(value: unknown): Record<string, unknown>
{
	if (!Type.isPlainObject(value))
	{
		invalid();
	}

	return value;
}

function integer(value: unknown, minimum: number, maximum: number): value is number
{
	return Type.isNumber(value) && Number.isInteger(value) && value >= minimum && value <= maximum;
}

function validateContext(input: MarkdownToBBCodeInput, limits: ConversionLimits): void
{
	if (!Type.isPlainObject(input))
	{
		throw new TypeError('Expected input');
	}

	if (!Type.isArray(input.supportedTags) || input.supportedTags.some((tag) => !Type.isString(tag))
		|| !Type.isString(input.targetTag) || !Type.isBoolean(input.allowBlocks)
		|| !Type.isPlainObject(input.parsed))
	{
		throw new TypeError('Invalid conversion context');
	}
	const parsed = input.parsed;
	if (!Type.isString(parsed.source))
	{
		throw new TypeError('Expected source');
	}

	if (parsed.status !== 'ok' || parsed.schemaVersion !== 1 || parsed.dialect !== 'gfm')
	{
		invalid();
	}

	if (parsed.source.length > limits.maxSourceLength)
	{
		throw new ConversionRefusal('source-length', 'limit-exceeded');
	}
}

function validateFields(node: Record<string, unknown>, type: string): void
{
	if (valueTypes.has(type) && !Type.isString(node.value))
	{
		invalid();
	}

	if (type === 'heading' && !integer(node.level, 1, 6))
	{
		invalid();
	}

	validateList(node, type);

	if (type === 'codeBlock' && (!Type.isString(node.info)
		|| (!Type.isNull(node.language) && !Type.isString(node.language))))
	{
		invalid();
	}

	validateLink(node, type);

	if (type === 'tableRow' && !Type.isBoolean(node.header))
	{
		invalid();
	}
}

function validateList(node: Record<string, unknown>, type: string): void
{
	if (type === 'list' && (!Type.isBoolean(node.ordered) || !Type.isBoolean(node.tight)
		|| (node.ordered ? !integer(node.start, 0, 999_999_999) : !Type.isNull(node.start))))
	{
		invalid();
	}

	if (type === 'listItem' && !Type.isNull(node.checked) && !Type.isBoolean(node.checked))
	{
		invalid();
	}
}

function validateLink(node: Record<string, unknown>, type: string): void
{
	if (type === 'link' || type === 'image')
	{
		if (!Type.isString(node.destination) || (!Type.isNull(node.title) && !Type.isString(node.title))
			|| (!Type.isNull(node.referenceId) && !Type.isString(node.referenceId)))
		{
			invalid();
		}

		if (type === 'image' && !Type.isString(node.alt))
		{
			invalid();
		}
	}
}

function validateTable(node: Record<string, unknown>): void
{
	if (!Type.isArray(node.align) || node.align.length === 0
		|| !Type.isArray(node.children) || node.children.length === 0
		|| node.align.some((align) => !Type.isNull(align)
			&& (!Type.isString(align) || !['left', 'center', 'right'].includes(align))))
	{
		invalid();
	}

	for (const [index, row] of node.children.entries())
	{
		const entry = record(row);
		if (!Type.isArray(entry.children) || entry.children.length !== node.align.length
			|| entry.header !== (index === 0))
		{
			invalid();
		}
	}
}

// A node may hold more text than it spans, such as an autolink label and address,
// so only text far beyond the source is refused.
const textBudgetFactor = 8;

function createBudget(limits: ConversionLimits)
{
	const maxTextLength = limits.maxSourceLength * textBudgetFactor;
	const seen = new Set<unknown>();
	let count = 0;
	let textLength = 0;

	return (node: Record<string, unknown>, depth: number, start: number, end: number): void => {
		if (seen.has(node))
		{
			invalid();
		}
		seen.add(node);
		if (++count > limits.maxMarkdownNodes)
		{
			throw new ConversionRefusal('node-count', 'limit-exceeded');
		}

		if (depth > limits.maxDepth)
		{
			throw new ConversionRefusal('depth', 'limit-exceeded');
		}
		const range = record(node.range);
		if (!integer(range.start, start, end) || !integer(range.end, range.start, end))
		{
			invalid();
		}

		for (const [key, value] of Object.entries(node))
		{
			if (key !== 'type' && Type.isString(value))
			{
				textLength += value.length;
			}
		}

		if (textLength > maxTextLength)
		{
			throw new ConversionRefusal('source-length', 'limit-exceeded');
		}
	};
}

type Frame = { node: Record<string, unknown>; depth: number; start: number; end: number; allowed: readonly string[] };

function queueChildren(
	node: Record<string, unknown>,
	type: string,
	depth: number,
	stack: Frame[],
	limits: ConversionLimits,
): void
{
	const expected = childTypes[type];
	if (expected)
	{
		if (!Type.isArray(node.children))
		{
			invalid();
		}

		if (node.children.length + stack.length > limits.maxMarkdownNodes)
		{
			throw new ConversionRefusal('node-count', 'limit-exceeded');
		}
		const parentRange = record(node.range);
		let previous = parentRange.start as number;
		for (const child of node.children)
		{
			const childNode = record(child);
			const childRange = record(childNode.range);
			if (!integer(childRange.start, previous, parentRange.end as number)
				|| !integer(childRange.end, childRange.start, parentRange.end as number))
			{
				invalid();
			}
			previous = childRange.end;
			stack.push({
				node: childNode,
				depth: depth + 1,
				start: parentRange.start as number,
				end: parentRange.end as number,
				allowed: expected,
			});
		}

		if (type === 'table')
		{
			validateTable(node);
		}
	}
	else if ('children' in node)
	{
		invalid();
	}
}

export function validate(input: MarkdownToBBCodeInput, limits: ConversionLimits): void
{
	validateContext(input, limits);
	const parsed = input.parsed;
	const root = record(parsed.root);
	if (root.type !== 'root' || !Type.isArray(root.definitions))
	{
		invalid();
	}
	const stack = [{ node: root, depth: 0, start: 0, end: parsed.source.length, allowed: ['root'] }];
	const visitValue = createBudget(limits);

	for (const item of root.definitions)
	{
		const definition = record(item);
		visitValue(definition, 1, 0, parsed.source.length);
		if (!Type.isString(definition.identifier) || !Type.isString(definition.destination)
			|| (!Type.isNull(definition.title) && !Type.isString(definition.title)))
		{
			invalid();
		}
	}

	while (stack.length > 0)
	{
		const frame = stack.pop()!;
		const { node, depth, start, end, allowed } = frame;
		visitValue(node, depth, start, end);
		if (!Type.isString(node.type) || !allowed.includes(node.type))
		{
			invalid();
		}
		const type = node.type;
		validateFields(node, type);
		queueChildren(node, type, depth, stack, limits);
	}
	const range = record(root.range);
	if (range.start !== 0 || range.end !== parsed.source.length)
	{
		invalid();
	}
}
