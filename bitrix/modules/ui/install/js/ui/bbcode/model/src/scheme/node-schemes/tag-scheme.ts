import { Type } from 'main.core';
import { type BBCodeToStringOptions } from '../../nodes/root-node';
import { type BBCodeScheme } from '../bbcode-scheme';
import {
	BBCodeNodeScheme,
	type BBCodeNodeSchemeOptions,
	type BBCodeNodeConverter,
	type BBCodeNodeName,
} from './node-scheme';
import { type BBCodeElementNode } from '../../nodes/element-node';
import { BBCodeNode, type BBCodeContentNode, propagateChildrenSymbol } from '../../nodes/node';

// The parser runs the handler with the parsed node only, the scheme is never passed
export type BBCodeNodeOnParse = (node: BBCodeContentNode, scheme?: BBCodeScheme) => void;

export type NotAllowedChildrenCallbackOptions = {
	node: BBCodeElementNode;
	scheme: BBCodeScheme;
	children: Array<BBCodeContentNode>;
};

export type BBCodeTagSchemeOptions = BBCodeNodeSchemeOptions & {
	void?: boolean;
	canBeEmpty?: boolean;
	convertChild?: BBCodeNodeConverter | null;
	allowedChildren?: Array<BBCodeNodeName>;
	onNotAllowedChildren?: (options: NotAllowedChildrenCallbackOptions) => void;
	onParse?: BBCodeNodeOnParse;
};

const canBeEmptySymbol: unique symbol = Symbol('@canBeEmpty');
const tagSchemeVoidSymbol: unique symbol = Symbol('@void');

export class BBCodeTagScheme extends BBCodeNodeScheme
{
	[tagSchemeVoidSymbol]: boolean = false;
	[canBeEmptySymbol]: boolean = true;
	childConverter: BBCodeNodeConverter | null = null;
	allowedChildren: Array<BBCodeNodeName> = [];
	notAllowedChildrenCallback: ((options: NotAllowedChildrenCallbackOptions) => void) | null | undefined = null;
	onParseHandler: BBCodeNodeOnParse | null | undefined = null;

	constructor(options: BBCodeTagSchemeOptions)
	{
		super(options);
		this.setVoid(options.void);
		this.setCanBeEmpty(options.canBeEmpty);
		this.setChildConverter(options.convertChild);
		this.setAllowedChildren(options.allowedChildren);
		this.setOnChangeHandler(options.onChange);
		this.setNotAllowedChildrenCallback(options.onNotAllowedChildren);
		this.setOnParseHandler(options.onParse);
	}

	static defaultBlockStringifier(
		node: BBCodeElementNode,
		scheme: BBCodeScheme,
		options: BBCodeToStringOptions = {},
	): string
	{
		const isAllowNewlineBeforeOpeningTag: boolean | null | undefined = (() => {
			const previewsSibling: BBCodeContentNode | null | undefined = node.getPreviewsSibling();

			return previewsSibling && previewsSibling.getName() !== '#linebreak';
		})();
		const isAllowNewlineAfterClosingTag: boolean | null | undefined = (() => {
			const nextSibling: BBCodeContentNode | null | undefined = node.getNextSibling();

			return (
				nextSibling
				&& nextSibling.getName() !== '#linebreak'
				&& !(
					nextSibling.getType() === BBCodeNode.ELEMENT_NODE
					&& !nextSibling.getTagScheme().getGroup().includes('#inline')
				)
			);
		})();

		const openingTag: string = node.getOpeningTag();
		const content: string = node.getContent(options);
		const closingTag: string = node.getClosingTag();

		const isAllowContentLinebreaks: boolean = content.length > 0;

		return [
			isAllowNewlineBeforeOpeningTag ? '\n' : '',
			openingTag,
			isAllowContentLinebreaks ? '\n' : '',
			content,
			isAllowContentLinebreaks ? '\n' : '',
			closingTag,
			isAllowNewlineAfterClosingTag ? '\n' : '',
		].join('');
	}

	static defaultOnBlockParseHandler(node: BBCodeContentNode): void
	{
		if (node)
		{
			// the handler is set only on the schemes of block tags, so the parser runs it with their elements
			(node as BBCodeElementNode).trimLinebreaksOnce();
		}
	}

	static stripFormatting({ node, children }: NotAllowedChildrenCallbackOptions): void
	{
		const notAllowedChildren: Set<string> = new Set(['#tab', '#linebreak']);
		const bePropagated: Array<BBCodeContentNode> = [];
		children.forEach((child: BBCodeContentNode) => {
			if (
				notAllowedChildren.has(child.getName())
				|| (
					child.getName() === '#text'
					// a numeric content of a text node is matched as its string, the way RegExp.test reads it
					&& /^\s+$/.test(child.getContent() as string)
				)
			)
			{
				child.remove();
			}
			else
			{
				bePropagated.push(child);
			}
		});

		node[propagateChildrenSymbol](bePropagated);
	}

	setVoid(value: boolean | undefined): void
	{
		if (Type.isBoolean(value))
		{
			this[tagSchemeVoidSymbol] = value;
			this.runOnChangeHandler();
		}
	}

	isVoid(): boolean
	{
		return this[tagSchemeVoidSymbol];
	}

	setCanBeEmpty(value: boolean | undefined): void
	{
		if (Type.isBoolean(value))
		{
			this[canBeEmptySymbol] = value;
			this.runOnChangeHandler();
		}
	}

	canBeEmpty(): boolean
	{
		return this[canBeEmptySymbol];
	}

	setChildConverter(converter: BBCodeNodeConverter | null | undefined): void
	{
		if (Type.isFunction(converter) || Type.isNull(converter))
		{
			this.childConverter = converter;
		}
	}

	getChildConverter(): BBCodeNodeConverter | null
	{
		return this.childConverter;
	}

	setAllowedChildren(allowedChildren: Array<BBCodeNodeName> | undefined): void
	{
		if (Type.isArray(allowedChildren))
		{
			this.allowedChildren = allowedChildren;
			this.runOnChangeHandler();
		}
	}

	getAllowedChildren(): Array<BBCodeNodeName>
	{
		return this.allowedChildren;
	}

	isChildAllowed(tagName: string): boolean
	{
		const allowedChildren: Array<BBCodeNodeName> = this.getAllowedChildren();

		return (
			!Type.isArrayFilled(allowedChildren)
			|| (
				Type.isArrayFilled(allowedChildren)
				&& allowedChildren.includes(tagName)
			)
		);
	}

	setNotAllowedChildrenCallback(
		callback: ((options: NotAllowedChildrenCallbackOptions) => void) | undefined,
	): void
	{
		this.notAllowedChildrenCallback = callback;
	}

	hasNotAllowedChildrenCallback(): boolean
	{
		return Type.isFunction(this.notAllowedChildrenCallback);
	}

	runNotAllowedChildrenCallback(options: NotAllowedChildrenCallbackOptions): void
	{
		if (Type.isFunction(this.notAllowedChildrenCallback))
		{
			this.notAllowedChildrenCallback(options);
		}
	}

	setOnParseHandler(handler: BBCodeNodeOnParse | undefined): void
	{
		this.onParseHandler = handler;
	}

	getOnParseHandler(): BBCodeNodeOnParse | null | undefined
	{
		return this.onParseHandler;
	}

	// the parser runs it for every node below the root, so a handler gets any content node
	runOnParseHandler(node: BBCodeContentNode): void
	{
		const handler = this.getOnParseHandler();
		if (Type.isFunction(handler))
		{
			handler(node);
		}
	}
}
