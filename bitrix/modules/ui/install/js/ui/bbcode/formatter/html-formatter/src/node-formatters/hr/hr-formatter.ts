import { Tag } from 'main.core';
import { NodeFormatter } from 'ui.bbcode.formatter';

export class HrNodeFormatter extends NodeFormatter
{
	constructor(options = {})
	{
		super({
			name: 'hr',
			convert() {
				return Tag.render`<hr class="ui-typography-hr">`;
			},
			...options,
		});
	}
}
