import { Type } from 'main.core';
import { AstProcessor } from 'ui.bbcode.ast-processor';
import { getByIndex } from '../../shared';
import {
	BBCodeScheme,
	DefaultBBCodeScheme,
	BBCodeNode,
	typeof BBCodeRootNode,
	typeof BBCodeElementNode,
	typeof BBCodeTextNode,
	typeof BBCodeTagScheme,
	type BBCodeContentNode,
} from 'ui.bbcode.model';
import { BBCodeEncoder } from 'ui.bbcode.encoder';
import { LinkParser, type LinkParserToken } from 'ui.link-parser';
import { ParserScheme } from './parser-scheme';
import { UNLINKED_TAGS } from './linkify-rule';
import {
	BBCodeTokenizer,
	type BBCodeToken,
} from './tokenizer';

const parserScheme = new ParserScheme();
const linkParser = new LinkParser();

// The model writes & as &#38; only in front of an entity that would be decoded, as in &#38;#34;
const AMPERSAND_ENTITY_REGEX: RegExp = /&#38;(?=(?:#(?:34|38|60|62|91|93)|quot|amp|lt|gt|apos);)/g;

type BBCodeParserOptions = {
	scheme?: BBCodeScheme,
	onUnknown?: (node: BBCodeContentNode, scheme: BBCodeScheme) => void,
	encoder?: BBCodeEncoder,
	linkify?: boolean,
	normalize?: boolean,
};

type NormalizeStackEntry = { name: string; tokenIndex: number; nearestListTokenIndex: number };

function getLastListTokenIndex(stack: Array<NormalizeStackEntry>): number
{
	for (let i = stack.length - 1; i >= 0; i--)
	{
		if (stack[i].name.toLowerCase() === 'list')
		{
			return stack[i].tokenIndex;
		}
	}

	return -1;
}

function popAndClose(stack: Array<NormalizeStackEntry>, result: Array<BBCodeToken>)
{
	const entry = stack.pop();
	if (!entry)
	{
		return;
	}

	const token = result[entry.tokenIndex];
	if (token?.type === 'OPEN_TAG')
	{
		token.unclosed = false;
	}

	result.push({ type: 'CLOSE_TAG', name: entry.name, autoClosed: true });
}

function closeUnclosedBeforeBlock(stack: Array<NormalizeStackEntry>, result: Array<BBCodeToken>)
{
	while (stack.length > 0)
	{
		const topOfStack = stack[stack.length - 1];
		const tokenInResult = result[topOfStack.tokenIndex];

		if (tokenInResult?.type === 'OPEN_TAG' && tokenInResult.unclosed === true)
		{
			if (topOfStack.name === '*' && topOfStack.nearestListTokenIndex !== -1)
			{
				break;
			}

			popAndClose(stack, result);
		}
		else
		{
			break;
		}
	}
}

function closePreviousListItem(
	stack: Array<NormalizeStackEntry>,
	result: Array<BBCodeToken>,
	lastListIdx: number,
)
{
	let prevStarIndex = -1;
	for (let i = stack.length - 1; i >= 0; i--)
	{
		if (stack[i].name === '*' && stack[i].nearestListTokenIndex === lastListIdx)
		{
			prevStarIndex = i;
			break;
		}
	}

	if (prevStarIndex !== -1)
	{
		while (stack.length - 1 >= prevStarIndex)
		{
			popAndClose(stack, result);
		}
	}
}

function appendTokens(parser: BBCodeParser, result: BBCodeRootNode, tokens: Array<BBCodeToken>)
{
	const stack = [result];
	const wasOpened = [];
	let level = 0;

	tokens.forEach((token: BBCodeToken) => {
		const parent = stack[level];

		switch (token.type)
		{
			case 'OPEN_TAG': {
				const tagScheme = parser.getScheme().getTagScheme(token.name);
				const isVoidTag = tagScheme && tagScheme.isVoid();

				if (isVoidTag)
				{
					const voidNode = parserScheme.createElement({
						name: token.name,
						value: parser.getEncoder().decodeAttribute(token.value),
						attributes: parser.decodeAttributes(token.attributes),
					});

					voidNode.setScheme(parser.getScheme());
					// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-dom-methods -- a BBCode node, not a DOM one
					parent.appendChild(voidNode);
				}
				else if (token.unclosed)
				{
					// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-dom-methods -- a BBCode node, not a DOM one
					parent.appendChild(parserScheme.createText(`[${token.name}]`));
				}
				else
				{
					const currentNode = parserScheme.createElement({
						name: token.name,
						value: parser.getEncoder().decodeAttribute(token.value),
						attributes: parser.decodeAttributes(token.attributes),
					});

					// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-dom-methods -- a BBCode node, not a DOM one
					parent.appendChild(currentNode);
					wasOpened.push(token.name);
					stack.push(currentNode);
					level++;
				}

				break;
			}

			case 'CLOSE_TAG': {
				if (wasOpened.includes(token.name))
				{
					const openedTagIndex = wasOpened.indexOf(token.name);
					wasOpened.splice(openedTagIndex, 1);
					stack.pop();
					level--;
				}
				else
				{
					// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-dom-methods -- a BBCode node, not a DOM one
					parent.appendChild(parserScheme.createText(`[/${token.name}]`));
				}

				break;
			}

			case 'TEXT': {
				// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-dom-methods -- a BBCode node, not a DOM one
				parent.appendChild(
					parserScheme.createText({
						content: parser.getEncoder().decodeText(token.content),
					}),
				);

				break;
			}

			case 'LINEBREAK': {
				// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-dom-methods -- a BBCode node, not a DOM one
				parent.appendChild(parserScheme.createNewLine());

				break;
			}

			case 'TAB': {
				// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-dom-methods -- a BBCode node, not a DOM one
				parent.appendChild(parserScheme.createTab());

				break;
			}

			default: {
				break;
			}
		}
	});
}

/**
 * Puts the linked nodes in place of the text nodes they come from, one rebuild of the child list per parent:
 * replacing the text nodes one by one walks the whole child list of the parent every time, which costs a square
 * of the number of lines in a text. The nodes are still parser scheme nodes here, which allows every child and
 * converts none, so a rebuilt list holds the same nodes as a list replaced node by node.
 */
function replaceLinkedNodes(linkedNodes: Map<BBCodeContentNode, Array<BBCodeContentNode>>)
{
	const parents: Set<BBCodeContentNode> = new Set();
	linkedNodes.forEach((nodes: Array<BBCodeContentNode>, node: BBCodeContentNode) => {
		if (node.hasParent())
		{
			parents.add(node.getParent());
		}
	});

	parents.forEach((parent: BBCodeContentNode) => {
		parent.setChildren(
			parent.getChildren().flatMap((child: BBCodeContentNode) => {
				return linkedNodes.get(child) ?? child;
			}),
		);
	});
}

class BBCodeParser
{
	scheme: BBCodeScheme;
	encoder: BBCodeEncoder;
	onUnknownHandler: () => any;
	allowedLinkify: boolean = true;
	allowedNormalize: boolean = true;

	constructor(options: BBCodeParserOptions = {})
	{
		if (options.scheme)
		{
			this.setScheme(options.scheme);
		}
		else
		{
			this.setScheme(new DefaultBBCodeScheme());
		}

		if (Type.isFunction(options.onUnknown))
		{
			this.setOnUnknown(options.onUnknown);
		}
		else
		{
			this.setOnUnknown(BBCodeParser.defaultOnUnknownHandler);
		}

		if (options.encoder instanceof BBCodeEncoder)
		{
			this.setEncoder(options.encoder);
		}
		else
		{
			this.setEncoder(new BBCodeEncoder());
		}

		if (Type.isBoolean(options.linkify))
		{
			this.setIsAllowedLinkify(options.linkify);
		}

		if (Type.isBoolean(options.normalize))
		{
			this.setIsAllowedNormalize(options.normalize);
		}
	}

	setScheme(scheme: BBCodeScheme)
	{
		this.scheme = scheme;
	}

	getScheme(): BBCodeScheme
	{
		return this.scheme;
	}

	setOnUnknown(handler: () => any)
	{
		if (!Type.isFunction(handler))
		{
			throw new TypeError('handler is not a function');
		}

		this.onUnknownHandler = handler;
	}

	getOnUnknownHandler(): () => any
	{
		return this.onUnknownHandler;
	}

	setEncoder(encoder: BBCodeEncoder)
	{
		if (encoder instanceof BBCodeEncoder)
		{
			this.encoder = encoder;
		}
		else
		{
			throw new TypeError('encoder is not BBCodeEncoder instance');
		}
	}

	getEncoder(): BBCodeEncoder
	{
		return this.encoder;
	}

	setIsAllowedLinkify(value: boolean)
	{
		this.allowedLinkify = Boolean(value);
	}

	isAllowedLinkify(): boolean
	{
		return this.allowedLinkify;
	}

	setIsAllowedNormalize(value: boolean)
	{
		this.allowedNormalize = Boolean(value);
	}

	isAllowedNormalize(): boolean
	{
		return this.allowedNormalize;
	}

	canBeLinkified(node: BBCodeTextNode | BBCodeElementNode): boolean
	{
		if (node.getName() === '#text')
		{
			const inNotAllowedNode = [...UNLINKED_TAGS].some((name: string) => {
				return Boolean(AstProcessor.findParentNodeByName(node, name));
			});

			return !inNotAllowedNode;
		}

		return false;
	}

	static defaultOnUnknownHandler(node: BBCodeContentNode, scheme: BBCodeScheme): ?Array<BBCodeContentNode>
	{
		if (node.getType() === BBCodeNode.ELEMENT_NODE)
		{
			const nodeName: string = node.getName();
			if (['left', 'center', 'right', 'justify'].includes(nodeName))
			{
				const newNode = scheme.createElement({
					name: 'p',
				});
				node.replace(newNode);
				newNode.setChildren(node.getChildren());
			}
			else if (['background', 'color', 'size'].includes(nodeName))
			{
				const newNode = scheme.createElement({
					name: 'b',
				});
				node.replace(newNode);
				newNode.setChildren(node.getChildren());
			}
			else if (['span', 'font'].includes(nodeName))
			{
				const fragment = scheme.createFragment({ children: node.getChildren() });
				node.replace(fragment);
			}
			else
			{
				const openingTag: string = node.getOpeningTag();
				const closingTag: string = node.getClosingTag();

				node.replace(
					scheme.createText(openingTag),
					...node.getChildren(),
					scheme.createText(closingTag),
				);
			}
		}
	}

	decodeAttributes(sourceAttributes: Array<string, string>): Array<string, string>
	{
		if (Type.isArrayFilled(sourceAttributes))
		{
			return sourceAttributes.map(([key, value]) => {
				return [
					key,
					this.decodeAttributeValue(value),
				];
			});
		}

		if (Type.isPlainObject(sourceAttributes))
		{
			return Object.fromEntries(
				Object.entries(sourceAttributes).map(([key, value]) => {
					return [key, this.decodeAttributeValue(value)];
				}),
			);
		}

		return sourceAttributes;
	}

	decodeAttributeValue(value: string): string
	{
		// &#38; goes last, so that a literal entity written by the model as &#38;#34; stays &#34;
		return this.getEncoder()
			.decodeAttribute(value)
			.replaceAll('&#34;', '"')
			.replaceAll('&#60;', '<')
			.replaceAll('&#62;', '>')
			.replaceAll(AMPERSAND_ENTITY_REGEX, '&');
	}

	normalizeTokens(tokens: Array<BBCodeToken>): Array<BBCodeToken>
	{
		const result: Array<BBCodeToken> = [];
		const stack: Array<NormalizeStackEntry> = [];

		for (const token of tokens)
		{
			if (token.type === 'OPEN_TAG')
			{
				const { name, value = '', attributes = {}, unclosed = false } = token;
				const tagScheme = this.getScheme().getTagScheme(name);
				const isVoid = tagScheme && tagScheme.isVoid();
				const isBlock = tagScheme && tagScheme.hasGroup('#block');

				if (isBlock)
				{
					closeUnclosedBeforeBlock(stack, result);
				}

				let shouldAddToStack = !isVoid;

				if (name === '*')
				{
					const lastListIdx = getLastListTokenIndex(stack);
					if (lastListIdx === -1)
					{
						shouldAddToStack = false;
					}
					else
					{
						closePreviousListItem(stack, result, lastListIdx);
					}
				}

				result.push({
					type: 'OPEN_TAG',
					name,
					value,
					attributes: { ...attributes },
					unclosed,
				});

				if (shouldAddToStack)
				{
					stack.push({
						name,
						tokenIndex: result.length - 1,
						nearestListTokenIndex: getLastListTokenIndex(stack),
					});
				}
			}
			else if (token.type === 'CLOSE_TAG')
			{
				const { name } = token;
				let matchIdx = -1;

				for (let i = stack.length - 1; i >= 0; i--)
				{
					if (stack[i].name === name)
					{
						matchIdx = i;
						break;
					}
				}

				if (matchIdx === -1)
				{
					result.push({ type: 'CLOSE_TAG', name, orphaned: true });
				}
				else
				{
					while (stack.length - 1 > matchIdx)
					{
						popAndClose(stack, result);
					}

					stack.pop();
					result.push({ type: 'CLOSE_TAG', name });
				}
			}
			else
			{
				result.push(token);
			}
		}

		while (stack.length > 0)
		{
			popAndClose(stack, result);
		}

		return result;
	}

	parse(bbcode: string): BBCodeRootNode
	{
		const result: BBCodeRootNode = parserScheme.createRoot();

		const tokenizer = new BBCodeTokenizer();
		let tokens = tokenizer.tokenize(bbcode);
		if (this.isAllowedNormalize())
		{
			tokens = this.normalizeTokens(tokens);
		}

		appendTokens(this, result, tokens);

		const getFinalLineBreaksIndexes = (node: BBCodeContentNode) => {
			let skip = false;

			return node
				.getChildren()
				.reduceRight((acc: Array<BBCodeContentNode>, child: BBCodeContentNode, index: number) => {
					if (!skip && child.getName() === '#linebreak')
					{
						acc.push(index);
					}
					else if (!skip && child.getName() !== '#tab')
					{
						skip = true;
					}

					return acc;
				}, []);
		};

		const linkedNodes: Map<BBCodeContentNode, Array<BBCodeContentNode>> = new Map();

		BBCodeNode.flattenAst(result).forEach((node: BBCodeContentNode) => {
			if (node.getName() === '*')
			{
				const finalLinebreaksIndexes: Array<number> = getFinalLineBreaksIndexes(node);
				if (finalLinebreaksIndexes.length === 1)
				{
					node.setChildren(
						node.getChildren().slice(0, getByIndex(finalLinebreaksIndexes, 0)),
					);
				}

				if (finalLinebreaksIndexes.length > 1 && (finalLinebreaksIndexes & 2) === 0)
				{
					node.setChildren(
						node.getChildren().slice(0, getByIndex(finalLinebreaksIndexes, 0)),
					);
				}
			}

			if (
				this.isAllowedLinkify()
				&& this.canBeLinkified(node)
			)
			{
				const content = node.toString({ encode: false });
				const linkTokens: Array<LinkParserToken> = linkParser.parse(content);

				const nodes = linkTokens.map((token: LinkParserToken) => {
					if (token.type === 'text')
					{
						return parserScheme.createText(token.value);
					}

					return parserScheme.createElement({
						name: 'url',
						value: token.href,
						children: [
							parserScheme.createText(token.value),
						],
					});
				});

				linkedNodes.set(node, nodes);
			}
		});

		replaceLinkedNodes(linkedNodes);

		BBCodeNode.flattenAst(result).forEach((node: BBCodeNode) => {
			const tagScheme: BBCodeTagScheme = this.getScheme().getTagScheme(node);
			if (tagScheme)
			{
				tagScheme.runOnParseHandler(node);
			}
		});

		result.setScheme(
			this.getScheme(),
			this.getOnUnknownHandler(),
		);

		return result;
	}
}

export {
	BBCodeParser,
};

export {
	encodeTagValue,
	isAllowedDestination,
	isAllowedUrl,
	isUrl,
	sanitizeUrl,
	URL_REGEX,
	validateUrl,
	validateImageUrl,
	validateVideoUrl,
} from './url-policy';
export { isConversionLossCode } from './diagnostics';
export type { ConversionDiagnosticCode, ConversionLimitCode, ConversionLossCode } from './diagnostics';
export { conversionBudget } from './conversion-budget';
export { CELL_SPAN_REGEX, CODE_LANGUAGE_REGEX, IMAGE_SIZE_REGEX, WRAPPING_QUOTES_REGEX } from './tag-value';
export { UNLINKED_TAGS } from './linkify-rule';
export { findRawContents } from './tokenizer';
export type { RawContent } from './tokenizer';
export type { ConversionBudget } from './conversion-budget';
