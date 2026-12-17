import { nameSymbol } from './node';
import {
	BBCodeTextNode,
	contentSymbol,
	type BBCodeTextNodeContent,
	type BBCodeTextNodeConstructorOptions,
} from './text-node';

export class BBCodeTabNode extends BBCodeTextNode
{
	[nameSymbol]: string = '#tab';
	[contentSymbol]: string = '\t';

	constructor(options: BBCodeTextNodeConstructorOptions = {})
	{
		super(options);
	}

	setContent(options: BBCodeTextNodeContent | undefined): void
	{}

	clone(options?: { deep?: boolean }): BBCodeTabNode
	{
		return this.getScheme().createTab();
	}
}
