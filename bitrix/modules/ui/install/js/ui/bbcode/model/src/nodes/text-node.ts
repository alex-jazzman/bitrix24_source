import { Type } from 'main.core';
import { BBCodeNode, privateStorage, nameSymbol, toSplitOffset, type BBCodeNodeOptions } from './node';
import { type BBCodeToStringOptions } from './root-node';

export const contentSymbol: unique symbol = Symbol('content');

export type BBCodeTextNodeContent = string | number;

// the constructor wraps only a string into options; BBCodeScheme#createText wraps a number as well
export type BBCodeTextNodeConstructorOptions = string | BBCodeNodeOptions & {
	content?: BBCodeTextNodeContent;
};

export type BBCodeTextNodeOptions = BBCodeTextNodeContent | BBCodeTextNodeConstructorOptions;

export type BBCodeSerializedTextNode = {
	name: string;
	content: BBCodeTextNodeContent;
};

export class BBCodeTextNode extends BBCodeNode
{
	[nameSymbol]: string = '#text';
	[contentSymbol]: BBCodeTextNodeContent = '';

	constructor(options: BBCodeTextNodeConstructorOptions = {})
	{
		const nodeOptions = (
			Type.isString(options) ? { content: options } : options
		) as BBCodeNodeOptions & { content?: BBCodeTextNodeContent };
		super(nodeOptions);
		privateStorage(this).type = BBCodeNode.TEXT_NODE;
		this.setContent(nodeOptions.content);
		BBCodeNode.makeNonEnumerableProperty(this, 'children');
	}

	static isTextNodeContent(value: unknown): value is BBCodeTextNodeContent
	{
		return Type.isString(value) || Type.isNumber(value);
	}

	setName(name: string | undefined): void
	{}

	setContent(content: BBCodeTextNodeContent | undefined): void
	{
		if (BBCodeTextNode.isTextNodeContent(content))
		{
			this[contentSymbol] = content;
		}
	}

	getContent(): BBCodeTextNodeContent
	{
		return this[contentSymbol];
	}

	adjustChildren(): void
	{}

	getLength(): number
	{
		return String(this[contentSymbol]).length;
	}

	isEmpty(): boolean
	{
		return this.getLength() === 0;
	}

	clone(options?: { deep?: boolean }): BBCodeTextNode
	{
		return this.getScheme().createText({
			content: this.getContent(),
		});
	}

	split(options: { offset: number; byWord?: boolean }): Array<this | null>
	{
		const { byWord = false } = options;
		const sourceOffset: number = toSplitOffset(options.offset);

		if (!Type.isNumber(sourceOffset))
		{
			throw new TypeError('offset is not a number');
		}

		const contentLength = this.getLength();
		if (sourceOffset < 0 || sourceOffset > contentLength)
		{
			throw new TypeError(`offset '${sourceOffset}' is out of range ${0}-${contentLength}`);
		}

		const content: string = String(this.getContent());

		const offset = (() => {
			if (byWord && sourceOffset !== contentLength)
			{
				const lastIndex = content.lastIndexOf(' ', sourceOffset);
				if (lastIndex !== -1)
				{
					if (sourceOffset > lastIndex)
					{
						return lastIndex + 1;
					}

					return lastIndex;
				}

				return 0;
			}

			return sourceOffset;
		})();

		const leftNode = (() => {
			if (offset === contentLength)
			{
				return this;
			}

			if (offset === 0)
			{
				return null;
			}

			const node = this.clone();
			node.setContent(content.slice(0, offset));

			return node;
		})();

		const rightNode = (() => {
			if (offset === 0)
			{
				return this;
			}

			if (offset === contentLength)
			{
				return null;
			}

			const node = this.clone();
			node.setContent(content.slice(offset, contentLength));

			return node;
		})();

		// clone() of every text node class returns an instance of that class
		return [leftNode, rightNode] as Array<this | null>;
	}

	toString(options: BBCodeToStringOptions = {}): string
	{
		const content: string = String(this.getContent());
		if (options.encode !== false)
		{
			return this.getEncoder().encodeText(content);
		}

		return content;
	}

	toPlainText(): string
	{
		return this.toString({ encode: false });
	}

	toJSON(): BBCodeSerializedTextNode
	{
		return {
			name: this.getName(),
			content: this.toString(),
		};
	}
}
