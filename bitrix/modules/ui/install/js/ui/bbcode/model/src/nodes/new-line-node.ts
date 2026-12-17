import { nameSymbol } from './node';
import {
	BBCodeTextNode,
	contentSymbol,
	type BBCodeTextNodeContent,
	type BBCodeTextNodeConstructorOptions,
} from './text-node';

export class BBCodeNewLineNode extends BBCodeTextNode
{
	[nameSymbol]: string = '#linebreak';
	[contentSymbol]: string = '\n';

	constructor(options: BBCodeTextNodeConstructorOptions = {})
	{
		super(options);
	}

	setContent(options: BBCodeTextNodeContent | undefined): void
	{}

	clone(options?: { deep?: boolean }): BBCodeNewLineNode
	{
		return this.getScheme().createNewLine();
	}
}
