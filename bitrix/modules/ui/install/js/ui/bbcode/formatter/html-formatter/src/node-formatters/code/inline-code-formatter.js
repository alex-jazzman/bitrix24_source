import { Dom } from 'main.core';
import { NodeFormatter, type NodeFormatterOptions } from 'ui.bbcode.formatter';

export class InlineCodeNodeFormatter extends NodeFormatter
{
	constructor(options: NodeFormatterOptions = {})
	{
		super({
			name: 'icode',
			// the text inside comes as it is: the text formatter leaves code text alone
			convert(): HTMLElement {
				return Dom.create({
					tag: 'code',
					attrs: {
						className: 'ui-typography-text-code',
					},
				});
			},
			...options,
		});
	}
}
