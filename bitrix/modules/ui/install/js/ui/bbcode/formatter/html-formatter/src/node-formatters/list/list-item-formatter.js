import { Dom } from 'main.core';
import { NodeFormatter, type NodeFormatterOptions, type ConvertCallbackOptions } from 'ui.bbcode.formatter';
import { type BBCodeNode } from 'ui.bbcode.model';

function isListOrBlank(node: BBCodeNode): boolean
{
	const name = node.getName();

	return name === 'list'
		|| name === '#linebreak'
		|| (name === '#text' && node.getContent().trim() === '');
}

export class ListItemNodeFormatter extends NodeFormatter
{
	constructor(options: NodeFormatterOptions)
	{
		super({
			name: '*',
			convert({ node, formatter }: ConvertCallbackOptions): HTMLLIElement {
				// BBCode nests a list by an item of its own, which needs no marker; an item with its own content,
				// as Markdown nests a list, keeps it
				const children = node.getChildren();
				const nested = formatter.isMarkingEveryListItem?.() !== true
					&& children.some((child) => child.getName() === 'list')
					&& children.every((child) => isListOrBlank(child));

				return Dom.create({
					tag: 'li',
					attrs: {
						className: `ui-typography-li${nested ? ' --nested' : ''}`,
					},
				});
			},
			...options,
		});
	}
}
