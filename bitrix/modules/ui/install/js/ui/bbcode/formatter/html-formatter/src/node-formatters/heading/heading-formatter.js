/* eslint-disable max-classes-per-file -- the formatter registry is keyed by a single name, one class per level */
import { Dom } from 'main.core';
import {
	NodeFormatter,
	type NodeFormatterOptions,
	type ConvertCallbackOptions,
	type BeforeConvertCallbackOptions,
} from 'ui.bbcode.formatter';
import { type BBCodeNode } from 'ui.bbcode.model';
import { normalizeLineBreaks } from '../../helpers/normalize-line-breaks';

export class HeadingNodeFormatter extends NodeFormatter
{
	constructor(options: NodeFormatterOptions = {})
	{
		super({
			convert({ node }: ConvertCallbackOptions): HTMLHeadingElement {
				return Dom.create({
					tag: node.getName(),
					attrs: {
						className: `ui-typography-heading-${node.getName()}`,
					},
				});
			},
			before({ node }: BeforeConvertCallbackOptions): BBCodeNode {
				return normalizeLineBreaks(node);
			},
			...options,
		});
	}
}

export class Heading1NodeFormatter extends HeadingNodeFormatter
{
	constructor(options: NodeFormatterOptions = {})
	{
		super({ name: 'h1', ...options });
	}
}

export class Heading2NodeFormatter extends HeadingNodeFormatter
{
	constructor(options: NodeFormatterOptions = {})
	{
		super({ name: 'h2', ...options });
	}
}

export class Heading3NodeFormatter extends HeadingNodeFormatter
{
	constructor(options: NodeFormatterOptions = {})
	{
		super({ name: 'h3', ...options });
	}
}

export class Heading4NodeFormatter extends HeadingNodeFormatter
{
	constructor(options: NodeFormatterOptions = {})
	{
		super({ name: 'h4', ...options });
	}
}

export class Heading5NodeFormatter extends HeadingNodeFormatter
{
	constructor(options: NodeFormatterOptions = {})
	{
		super({ name: 'h5', ...options });
	}
}

export class Heading6NodeFormatter extends HeadingNodeFormatter
{
	constructor(options: NodeFormatterOptions = {})
	{
		super({ name: 'h6', ...options });
	}
}
