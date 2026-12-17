import { Type } from 'main.core';
import { BBCodeEncoder } from 'ui.bbcode.encoder';
import { BBCodeTagScheme } from './node-schemes/tag-scheme';
import { BBCodeNode, type BBCodeNodeOptions } from '../nodes/node';
import { BBCodeRootNode, type RootNodeOptions } from '../nodes/root-node';
import { BBCodeFragmentNode, type FragmentNodeOptions } from '../nodes/fragment-node';
import { BBCodeElementNode, type BBCodeElementNodeOptions } from '../nodes/element-node';
import { BBCodeTextNode, type BBCodeTextNodeOptions } from '../nodes/text-node';
import { BBCodeNewLineNode } from '../nodes/new-line-node';
import { BBCodeTabNode } from '../nodes/tab-node';
import { BBCodeNodeScheme, type BBCodeGroupName, type BBCodeNodeName } from './node-schemes/node-scheme';

export type OutputTagCases = (typeof BBCodeScheme.Case)[keyof typeof BBCodeScheme.Case];

export type ParentChildMapEntry = {
	allowedChildren: Set<BBCodeNodeName | BBCodeGroupName>;
	allowedIn: Set<BBCodeNodeName | BBCodeGroupName>;
	aliases: Set<BBCodeNodeName | BBCodeGroupName>;
};

export type ParentChildMap = Map<BBCodeNodeName | BBCodeGroupName, ParentChildMapEntry>;

export type BBCodeSchemeOptions = {
	tagSchemes?: Array<BBCodeTagScheme>;
	outputTagCase?: OutputTagCases | null;
	unresolvedNodesHoisting?: boolean | null;
	encoder?: BBCodeEncoder;
};

export class BBCodeScheme
{
	static Case: { LOWER: 'lower'; UPPER: 'upper' } = {
		LOWER: 'lower',
		UPPER: 'upper',
	};

	tagSchemes: Array<BBCodeTagScheme> = [];
	outputTagCase: OutputTagCases = BBCodeScheme.Case.LOWER;
	unresolvedNodesHoisting: boolean = true;
	encoder: BBCodeEncoder = new BBCodeEncoder();
	parentChildMap: ParentChildMap | null = null;

	static isNodeScheme(value: unknown): boolean
	{
		return value instanceof BBCodeNodeScheme;
	}

	static getTagName(node: string | BBCodeNode): string | null
	{
		if (Type.isString(node))
		{
			return node;
		}

		if (Type.isObject(node) && node instanceof BBCodeNode)
		{
			return node.getName();
		}

		return null;
	}

	constructor(options: BBCodeSchemeOptions = {})
	{
		if (!Type.isPlainObject(options))
		{
			throw new TypeError('options is not a object');
		}

		this.onTagSchemeChange = this.onTagSchemeChange.bind(this);

		this.setTagSchemes(options.tagSchemes);
		this.setOutputTagCase(options.outputTagCase);
		this.setUnresolvedNodesHoisting(options.unresolvedNodesHoisting);
		this.setEncoder(options.encoder);
	}

	onTagSchemeChange(): void
	{
		this.parentChildMap = null;
	}

	setTagSchemes(tagSchemes: Array<BBCodeTagScheme> | undefined): void
	{
		if (Type.isArray(tagSchemes))
		{
			const invalidSchemeIndex: number = tagSchemes.findIndex((scheme: BBCodeTagScheme): boolean => {
				return !BBCodeScheme.isNodeScheme(scheme);
			});

			if (invalidSchemeIndex > -1)
			{
				throw new TypeError(`tagScheme #${invalidSchemeIndex} is not TagScheme instance`);
			}

			tagSchemes.forEach((tagScheme: BBCodeTagScheme) => {
				tagScheme.setOnChangeHandler(this.onTagSchemeChange);
			});

			this.tagSchemes = [...tagSchemes];
		}
	}

	setTagScheme(...tagSchemes: Array<BBCodeTagScheme>): void
	{
		const invalidSchemeIndex: number = tagSchemes.findIndex((scheme: BBCodeTagScheme): boolean => {
			return !BBCodeScheme.isNodeScheme(scheme);
		});

		if (invalidSchemeIndex > -1)
		{
			throw new TypeError(`tagScheme #${invalidSchemeIndex} is not TagScheme instance`);
		}

		const newTagSchemesNames: Array<string> = tagSchemes.flatMap((scheme: BBCodeTagScheme) => {
			return scheme.getName();
		});

		// A scheme fully covered by the new names is dropped without mutation: it may be shared with another scheme
		const filteredCurrentTagSchemes: Array<BBCodeTagScheme> = this.getTagSchemes().filter(
			(scheme: BBCodeTagScheme): boolean => {
				if (tagSchemes.includes(scheme))
				{
					return false;
				}

				const names: Array<string> = scheme.getName();
				const restNames: Array<string> = names.filter((name: string): boolean => {
					return !newTagSchemesNames.includes(name);
				});

				if (restNames.length === names.length)
				{
					return true;
				}

				if (Type.isArrayFilled(restNames))
				{
					scheme.removeName(...newTagSchemesNames);

					return true;
				}

				return false;
			},
		);

		// a dropped scheme is not mutated, so its change handler does not reset the cached child rules
		this.onTagSchemeChange();

		this.setTagSchemes([
			...filteredCurrentTagSchemes,
			...tagSchemes,
		]);
	}

	getTagSchemes(): Array<BBCodeTagScheme>
	{
		return [...this.tagSchemes];
	}

	getTagScheme(node: string | BBCodeNode): BBCodeTagScheme | null | undefined
	{
		const tagName: string | null = BBCodeScheme.getTagName(node);
		if (Type.isString(tagName))
		{
			return this.getTagSchemes().find((scheme: BBCodeTagScheme): boolean => {
				return scheme.getName().includes(tagName.toLowerCase());
			});
		}

		return null;
	}

	setOutputTagCase(tagCase: OutputTagCases | null | undefined): void
	{
		if (!Type.isNil(tagCase))
		{
			const allowedCases = Object.values(BBCodeScheme.Case);
			if (allowedCases.includes(tagCase))
			{
				this.outputTagCase = tagCase;
			}
			else
			{
				throw new TypeError(`'${tagCase}' is not allowed`);
			}
		}
	}

	getOutputTagCase(): OutputTagCases
	{
		return this.outputTagCase;
	}

	setUnresolvedNodesHoisting(value: boolean | null | undefined): void
	{
		if (!Type.isNil(value))
		{
			if (Type.isBoolean(value))
			{
				this.unresolvedNodesHoisting = value;
			}
			else
			{
				throw new TypeError(`'${value}' is not allowed value`);
			}
		}
	}

	isAllowedUnresolvedNodesHoisting(): boolean
	{
		return this.unresolvedNodesHoisting;
	}

	setEncoder(encoder: BBCodeEncoder | undefined): void
	{
		if (encoder instanceof BBCodeEncoder)
		{
			this.encoder = encoder;
		}
	}

	getEncoder(): BBCodeEncoder
	{
		return this.encoder;
	}

	getAllowedTags(): Array<string>
	{
		return this.getTagSchemes().flatMap((tagScheme: BBCodeTagScheme) => {
			return tagScheme.getName();
		});
	}

	isAllowedTag(node: string | BBCodeNode): boolean
	{
		const allowedTags: Array<string> = this.getAllowedTags();
		const tagName: string | null = BBCodeScheme.getTagName(node);

		return allowedTags.includes(String(tagName).toLowerCase());
	}

	isVoid(node: string | BBCodeNode): boolean
	{
		const tagScheme: BBCodeTagScheme | null | undefined = this.getTagScheme(node);
		if (tagScheme)
		{
			return tagScheme.isVoid();
		}

		return false;
	}

	isElement(node: BBCodeNode): boolean
	{
		return node && node.getType() === BBCodeNode.ELEMENT_NODE;
	}

	isRoot(node: BBCodeNode): boolean
	{
		return node && node.getName() === '#root';
	}

	isFragment(node: BBCodeNode): boolean
	{
		return node && node.getName() === '#fragment';
	}

	isAnyText(node: BBCodeNode): boolean
	{
		return node && node.getType() === BBCodeNode.TEXT_NODE;
	}

	isText(node: BBCodeNode): boolean
	{
		return node && node.getName() === '#text';
	}

	isNewLine(node: BBCodeNode): boolean
	{
		return node && node.getName() === '#linebreak';
	}

	isTab(node: BBCodeNode): boolean
	{
		return node && node.getName() === '#tab';
	}

	getParentChildMap(): ParentChildMap
	{
		if (Type.isNull(this.parentChildMap))
		{
			const tagSchemes: Array<BBCodeTagScheme> = this.getTagSchemes();
			const map: ParentChildMap = new Map();

			tagSchemes.forEach((tagScheme: BBCodeTagScheme) => {
				const groups: Array<BBCodeGroupName> = tagScheme.getGroup();
				const schemeNames: Array<string> = [
					...tagScheme.getName(),
					...groups,
					...(tagScheme.isVoid() ? ['#void'] : []),
				];

				const allowedChildren = tagScheme.getAllowedChildren();
				const allowedIn = tagScheme.getAllowedIn();

				schemeNames.forEach((name) => {
					if (!map.has(name))
					{
						map.set(
							name,
							{
								allowedChildren: new Set(),
								allowedIn: new Set(),
								aliases: new Set(),
							},
						);
					}

					// the entry is set above when the name has none yet
					const entry: ParentChildMapEntry = map.get(name)!;

					// #void names the form of a tag, a tag without a closing one; where it may stand is the tag's
					// own rule, so the inline [disk] and the block [hr] lend the group neither limits nor groups
					const placed: boolean = name !== '#void';
					const newEntry = {
						allowedChildren: new Set([...entry.allowedChildren, ...(placed ? allowedChildren : [])]),
						allowedIn: new Set([...entry.allowedIn, ...(placed ? allowedIn : [])]),
						aliases: placed
							? new Set([name, ...groups, ...(tagScheme.isVoid() ? ['#void'] : [])])
							: new Set([name]),
					};

					map.set(name, newEntry);
				});
			});

			this.parentChildMap = map;
		}

		return this.parentChildMap;
	}

	isChildAllowed(parent: string | BBCodeNode, child: string | BBCodeNode): boolean
	{
		const parentName: string | null = BBCodeScheme.getTagName(parent);
		const childName: string | null = BBCodeScheme.getTagName(child);

		if (
			Type.isStringFilled(parentName)
			&& Type.isStringFilled(childName)
		)
		{
			if (parentName === '#fragment')
			{
				return true;
			}

			const parentChildMap = this.getParentChildMap();
			const parentMap = parentChildMap.get(parentName);
			const childMap = parentChildMap.get(childName);

			if (
				Type.isPlainObject(parentMap)
				&& Type.isPlainObject(childMap)
			)
			{
				return (
					(
						parentMap.allowedChildren.size === 0
						|| [...childMap.aliases].some((name) => {
							return parentMap.allowedChildren.has(name);
						})
					)
					&& (
						childMap.allowedIn.size === 0
						|| [...parentMap.aliases].some((name) => {
							return childMap.allowedIn.has(name);
						})
					)
				);
			}
		}

		return false;
	}

	createRoot(options: Omit<RootNodeOptions, 'scheme'> = {}): BBCodeRootNode
	{
		return new BBCodeRootNode({
			...options,
			scheme: this,
		});
	}

	createNode(options: BBCodeNodeOptions): BBCodeNode
	{
		if (!Type.isPlainObject(options))
		{
			throw new TypeError('options is not a object');
		}

		if (!Type.isStringFilled(options.name))
		{
			throw new TypeError('options.name is required');
		}

		if (!this.isAllowedTag(options.name))
		{
			throw new TypeError(`Scheme for "${options.name}" tag is not specified.`);
		}

		return new BBCodeNode({
			...options,
			scheme: this,
		});
	}

	createElement(options: Omit<BBCodeElementNodeOptions, 'scheme' | 'name'> & { name: string }): BBCodeElementNode;
	// the default {} is kept from the Flow source; without a name the method throws, as before
	createElement(options: Omit<BBCodeElementNodeOptions, 'scheme'> = {}): BBCodeElementNode
	{
		if (!Type.isPlainObject(options))
		{
			throw new TypeError('options is not a object');
		}

		if (!Type.isStringFilled(options.name))
		{
			throw new TypeError('options.name is required');
		}

		if (!this.isAllowedTag(options.name))
		{
			throw new TypeError(`Scheme for "${options.name}" tag is not specified.`);
		}

		return new BBCodeElementNode({
			...options,
			scheme: this,
		});
	}

	createText(options: BBCodeTextNodeOptions = {}): BBCodeTextNode
	{
		const preparedOptions = Type.isPlainObject(options) ? options : { content: options };

		return new BBCodeTextNode({
			...preparedOptions,
			scheme: this,
		});
	}

	createNewLine(options: BBCodeTextNodeOptions = {}): BBCodeNewLineNode
	{
		const preparedOptions = Type.isPlainObject(options) ? options : { content: options };

		return new BBCodeNewLineNode({
			...preparedOptions,
			scheme: this,
		});
	}

	createTab(options: BBCodeTextNodeOptions = {}): BBCodeTabNode
	{
		const preparedOptions = Type.isPlainObject(options) ? options : { content: options };

		return new BBCodeTabNode({
			...preparedOptions,
			scheme: this,
		});
	}

	createFragment(options: Omit<FragmentNodeOptions, 'scheme'> = {}): BBCodeFragmentNode
	{
		return new BBCodeFragmentNode({
			...options,
			scheme: this,
		});
	}
}
