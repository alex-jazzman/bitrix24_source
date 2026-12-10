import { Type } from 'main.core';
import { DefaultBBCodeScheme, type BBCodeContentNode, type BBCodeRootNode } from 'ui.bbcode.model';

import { type NodePlan } from '../../model/result/result';
import { type ConversionLimits, planDepthHeadroom } from '../../const/limits';
import { ConversionRefusal } from '../validate/validate';

export type Degradation = {
	readonly text: (value: string) => NodePlan[];
	readonly linebreak: () => NodePlan[];
	readonly loss: (plan: NodePlan) => void;
};

const cellSeparator = ' | ';

function createScheme(): DefaultBBCodeScheme
{
	return new DefaultBBCodeScheme({ fileTag: 'none' } as never);
}

const defaultScheme = createScheme();

/**
 * A block tag of the scheme: it needs a break of its own when replaced, and a line break beside it is layout.
 * Rows, cells and items are spaced by their container.
 */
export function isBlockPlan(name: string): boolean
{
	return defaultScheme.getTagScheme(name)?.hasGroup('#block') ?? false;
}

// Text as the BBCode reader decodes it.
export function decodeText(value: string): string
{
	return defaultScheme.getEncoder().decodeText(value);
}

// A node the scheme forbids in its place gives way to its content, and the loss is reported.
export function fit(plans: readonly NodePlan[], target: string, degradation: Degradation): NodePlan[]
{
	return fitAll(plans, target, createScheme(), degradation, null);
}

// Pictures lifted out of formatting that takes none; they stand before it, as the BBCode model places them.
type Lifted = NodePlan[] | null;

function fitAll(
	plans: readonly NodePlan[],
	parent: string,
	scheme: DefaultBBCodeScheme,
	degradation: Degradation,
	lifted: Lifted,
): NodePlan[]
{
	const result: NodePlan[] = [];
	for (const plan of plans)
	{
		if (scheme.isChildAllowed(parent, plan.name))
		{
			result.push(...fitAllowed(plan, parent, scheme, degradation, lifted));
			continue;
		}
		degradation.loss(plan);
		if (plan.name === 'img' && !Type.isNull(lifted))
		{
			lifted.push({ ...plan, children: fitAll(plan.children, plan.name, scheme, degradation, null) });
			continue;
		}

		// A terminal node has nothing to give way to but a space, so a parent that takes no text drops it.
		if (plan.name.startsWith('#') && !scheme.isChildAllowed(parent, '#text'))
		{
			continue;
		}
		const content = fitAll(unwrap(plan, parent, scheme, degradation), parent, scheme, degradation, lifted);
		if (content.length === 0)
		{
			continue;
		}

		if (result.length > 0 && isBlockPlan(plan.name))
		{
			result.push(...separator(parent, scheme, degradation));
		}
		result.push(...content);
	}

	return result;
}

function fitAllowed(
	plan: NodePlan,
	parent: string,
	scheme: DefaultBBCodeScheme,
	degradation: Degradation,
	lifted: Lifted,
): NodePlan[]
{
	const own: NodePlan[] = [];
	const inner = scheme.isChildAllowed(parent, 'img') ? own : lifted;
	// fitting the children fills the pictures that stand before the plan
	const children = fitAll(plan.children, plan.name, scheme, degradation, inner);

	return [...own, { ...plan, children }];
}

function unwrap(
	plan: NodePlan,
	parent: string,
	scheme: DefaultBBCodeScheme,
	degradation: Degradation,
): readonly NodePlan[]
{
	if (plan.name.startsWith('#'))
	{
		return degradation.text(' ');
	}

	if (plan.name === 'table')
	{
		const rows = plan.children
			.filter((row) => row.name === 'tr')
			.map((row) => row.children.map((cell) => cell.children))
		;

		return tableLines(rows, () => separator(parent, scheme, degradation), degradation.text);
	}
	const children = joined(plan, parent, scheme, degradation);
	if (plan.name === 'spoiler' && plan.value.length > 0)
	{
		return [...degradation.text(`${plan.value} `), ...children];
	}

	if (plan.name === 'url' && plan.value.length > 0)
	{
		return children.length > 0
			? [...children, ...degradation.text(` (${plan.value})`)]
			: degradation.text(plan.value)
		;
	}

	return children;
}

// The items of a list stand one under another, so what replaces them keeps a break between them.
function joined(
	plan: NodePlan,
	parent: string,
	scheme: DefaultBBCodeScheme,
	degradation: Degradation,
): readonly NodePlan[]
{
	if (plan.name !== 'list')
	{
		return plan.children;
	}

	return plan.children.flatMap((child, index) => (
		index === 0 ? [child] : [...separator(parent, scheme, degradation), child]
	));
}

// A table the output cannot hold becomes its rows one under another, with the cells of a row on one line.
export function tableLines(
	rows: readonly (readonly (readonly NodePlan[])[])[],
	gap: () => NodePlan[],
	text: (value: string) => NodePlan[],
): NodePlan[]
{
	return rows.flatMap((cells, row) => [
		...(row === 0 ? [] : gap()),
		...cells.flatMap((cell, index) => (index === 0 ? [...cell] : [...text(cellSeparator), ...cell])),
	]);
}

function separator(parent: string, scheme: DefaultBBCodeScheme, degradation: Degradation): NodePlan[]
{
	if (scheme.isChildAllowed(parent, '#linebreak'))
	{
		return degradation.linebreak();
	}

	return scheme.isChildAllowed(parent, '#text') ? degradation.text(' ') : [];
}

export function build(plans: readonly NodePlan[], target: string, limits: ConversionLimits): BBCodeRootNode
{
	const scheme = createScheme();
	// every node of the tree is a plan the conversion counted against the node budget when it made it
	const stack = plans.map((node) => ({ node, parent: target, depth: 1 }));
	while (stack.length > 0)
	{
		const frame = stack.pop()!;

		if (frame.depth > limits.maxDepth + planDepthHeadroom)
		{
			throw new ConversionRefusal('depth', 'limit-exceeded');
		}

		if (!scheme.isChildAllowed(frame.parent, frame.node.name))
		{
			throw new ConversionRefusal('invalid-context', 'unsupported', 'context');
		}

		for (const child of frame.node.children)
		{
			stack.push({ node: child, parent: frame.node.name, depth: frame.depth + 1 });
		}
	}

	const create = (plan: NodePlan): BBCodeContentNode => {
		if (plan.name === '#text')
		{
			return scheme.createText({ content: plan.value, scheme } as never);
		}

		if (plan.name === '#linebreak')
		{
			return scheme.createNewLine();
		}

		if (plan.name === '#tab')
		{
			return scheme.createTab();
		}
		const element = scheme.createElement(
			{ name: plan.name, value: plan.value, attributes: plan.attributes, scheme } as never,
		);
		const children = plan.children.map((child) => create(child));
		// BBCode nodes use their own tree API, not DOM.
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-dom-methods
		element.appendChild(...children as never[]);
		const actual = element.getChildren();
		if (actual.length !== children.length || actual.some((child, index) => child !== children[index]))
		{
			throw new Error('BBCode scheme changed the validated plan');
		}

		return element;
	};
	const root = scheme.createRoot();
	const children = plans.map((child) => create(child));
	// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-dom-methods
	root.appendChild(...children as never[]);
	if (root.getChildren().some((child, index) => child !== children[index])
		|| root.getChildren().length !== children.length)
	{
		throw new Error('BBCode scheme changed root children');
	}

	return root;
}
