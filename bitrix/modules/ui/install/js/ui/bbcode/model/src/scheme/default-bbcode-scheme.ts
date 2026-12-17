import { Type } from 'main.core';
import { type BBCodeToStringOptions } from '../nodes/root-node';
import { BBCodeScheme, type BBCodeSchemeOptions } from './bbcode-scheme';
import { BBCodeTagScheme, type NotAllowedChildrenCallbackOptions } from './node-schemes/tag-scheme';
import { type BBCodeContentNode, BBCodeNode, propagateChildrenSymbol } from '../nodes/node';
import { type BBCodeElementNode } from '../nodes/element-node';
import { type BBCodeFragmentNode } from '../nodes/fragment-node';

export type DefaultBBCodeSchemeOptions = BBCodeSchemeOptions & {
	fileTag?: 'disk' | 'file' | 'none';
};

/**
 * [icode] holds raw text only: a tag inside is turned back into text, a line break or a tab
 * becomes a space, so the inline code stays on a single line.
 */
function createInlineCodeScheme(): BBCodeTagScheme
{
	return new BBCodeTagScheme({
		name: 'icode',
		group: ['#inline', '#format'],
		allowedChildren: ['#text'],
		canBeEmpty: false,
		convertChild: (child: BBCodeContentNode, scheme: BBCodeScheme): BBCodeContentNode => {
			const childName: string = child.getName();
			if (childName === '#text')
			{
				return child;
			}

			if (['#linebreak', '#tab'].includes(childName))
			{
				return scheme.createText(' ');
			}

			// A tag inside keeps its own line breaks and tabs in its text, so they become spaces as well.
			// The text node holds the tag as it reads, and encodes its brackets once it is written out itself.
			const text: string = child.toString({ encode: false });

			return scheme.createText(text.replaceAll(/\r\n|[\t\n\r]/g, ' '));
		},
	});
}

const HEADING_CONTENT_TAGS: Set<string> = new Set(['b', 'i', 'u', 's', 'url', 'img', 'icode']);

// An inline tag a heading does not accept, while it accepts the text inside: formatting or a mention.
// A void tag ([disk], [file]) has nothing inside to leave behind, and [video] is more than the text
// of its address, so both leave the heading whole, as a block does.
function isUnwrappableInHeading(node: BBCodeContentNode): boolean
{
	// getType() does not narrow the node, while only an element passes the first check
	return (
		node.getType() === BBCodeNode.ELEMENT_NODE
		&& !HEADING_CONTENT_TAGS.has(node.getName())
		&& (node as BBCodeElementNode).hasGroup('#inline')
		&& !(node as BBCodeElementNode).isVoid()
	);
}

// What an unwrapped tag leaves behind: copies of its children and of the children it was still
// to hoist once mounted. Copies, so that a tag the caller keeps -- the mobile editor puts the same
// mention node back on every save -- is not emptied by the heading it went into.
function contentOfUnwrapped(node: BBCodeContentNode): Array<BBCodeContentNode>
{
	return [...node.getChildren(), ...node.getDelayedChildren()].map((child: BBCodeContentNode) => {
		return child.clone({ deep: true });
	});
}

/**
 * Replaces every inline tag a heading does not accept with its children, at any depth below the
 * given node. The children are cleaned first, and the node is rebuilt once through setChildren from
 * the children it holds after that: a cleaned child may have hoisted into it what the child does
 * not take. What the node does not take itself is hoisted further, the way any tag hoists it.
 */
function unwrapDescendantsInHeading(node: BBCodeContentNode): void
{
	if (node.getType() !== BBCodeNode.ELEMENT_NODE || ['img', 'icode'].includes(node.getName()))
	{
		return;
	}

	node.getChildren().forEach((child: BBCodeContentNode) => {
		unwrapDescendantsInHeading(child);
	});

	const children: Array<BBCodeContentNode> = node.getChildren();
	if (children.some((child: BBCodeContentNode) => isUnwrappableInHeading(child)))
	{
		node.setChildren(
			children.flatMap((child: BBCodeContentNode) => {
				return isUnwrappableInHeading(child) ? contentOfUnwrapped(child) : child;
			}),
		);
	}
}

/**
 * [h1]-[h6] hold text, line breaks, [b], [i], [u], [s], [url], [img] and [icode] only.
 * Any other inline tag is unwrapped in place, at any depth: the tag goes away, its text stays.
 * Directly in the heading a tab becomes a space, so the words around it stay apart, and a block,
 * a file and a video are hoisted out; inside [b], [i], [u], [s] or [url] the rules of that tag apply.
 */
function createHeadingScheme(): BBCodeTagScheme
{
	return new BBCodeTagScheme({
		name: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'],
		group: ['#block'],
		allowedChildren: ['#text', '#linebreak', 'b', 'i', 'u', 's', 'url', 'img', 'icode'],
		stringify: BBCodeTagScheme.defaultBlockStringifier,
		onParse: BBCodeTagScheme.defaultOnBlockParseHandler,
		allowedIn: ['#root', 'quote', 'spoiler', 'td', 'th'],
		// the conversion happens on every way a child gets in -- append, prepend, replace -- and
		// the content of an unwrapped tag takes the place the tag would have taken
		convertChild: (
			child: BBCodeContentNode,
			scheme: BBCodeScheme,
		): BBCodeContentNode | BBCodeFragmentNode => {
			if (child.getName() === '#tab')
			{
				return scheme.createText(' ');
			}

			if (isUnwrappableInHeading(child))
			{
				unwrapDescendantsInHeading(child);
				// the tag goes away as a moved node would leave its previous parent
				child.remove();

				return scheme.createFragment({ children: contentOfUnwrapped(child) });
			}

			if (HEADING_CONTENT_TAGS.has(child.getName()))
			{
				unwrapDescendantsInHeading(child);
			}

			return child;
		},
		onNotAllowedChildren: ({ node, children }: NotAllowedChildrenCallbackOptions): void => {
			node[propagateChildrenSymbol](children);
		},
	});
}

const HEADING_NAMES: Set<string> = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);

/**
 * A list item holds no heading: a heading in it gives the item its content and goes away, so the
 * order of the items stays and no item is left empty -- the way the editor treats it.
 */
function unwrapHeadingInListItem(
	child: BBCodeContentNode,
	scheme: BBCodeScheme,
): BBCodeContentNode | BBCodeFragmentNode
{
	if (!HEADING_NAMES.has(child.getName()))
	{
		return child;
	}

	child.remove();

	return scheme.createFragment({ children: contentOfUnwrapped(child) });
}

function createContainerSchemes(): Array<BBCodeTagScheme>
{
	return [
		new BBCodeTagScheme({
			name: 'p',
			group: ['#block'],
			allowedChildren: ['#text', '#linebreak', '#inline', '#inlineBlock'],
			stringify: BBCodeTagScheme.defaultBlockStringifier,
			onParse: BBCodeTagScheme.defaultOnBlockParseHandler,
			allowedIn: ['#root', '#shadowRoot'],
		}),
		new BBCodeTagScheme({
			name: 'hr',
			group: ['#block'],
			void: true,
			allowedIn: ['#root', '#shadowRoot'],
		}),
		new BBCodeTagScheme({
			name: 'list',
			group: ['#block'],
			allowedChildren: ['*'],
			stringify: BBCodeTagScheme.defaultBlockStringifier,
			onParse: BBCodeTagScheme.defaultOnBlockParseHandler,
			allowedIn: ['#root', '#shadowRoot'],
			canBeEmpty: false,
			onNotAllowedChildren: BBCodeTagScheme.stripFormatting,
		}),
		new BBCodeTagScheme({
			name: ['*'],
			group: ['#shadowRoot'],
			allowedChildren: ['#text', '#linebreak', '#inline', '#inlineBlock', '#block'],
			stringify: (node: BBCodeElementNode, scheme: BBCodeScheme, toStringOptions: BBCodeToStringOptions) => {
				const openingTag: string = node.getOpeningTag();
				const content: string = node.getContent(toStringOptions).trim();

				return `${openingTag}${content}`;
			},
			allowedIn: ['list'],
			convertChild: unwrapHeadingInListItem,
			onNotAllowedChildren: ({ node, children }: NotAllowedChildrenCallbackOptions): void => {
				const bePropagated: Array<BBCodeContentNode> = [];
				children.forEach((child: BBCodeContentNode) => {
					if (child.getName() === '#tab')
					{
						child.remove();
					}
					else
					{
						bePropagated.push(child);
					}
				});

				node[propagateChildrenSymbol](bePropagated);
			},
		}),
		new BBCodeTagScheme({
			name: 'table',
			group: ['#block'],
			allowedChildren: ['tr'],
			stringify: BBCodeTagScheme.defaultBlockStringifier,
			onParse: BBCodeTagScheme.defaultOnBlockParseHandler,
			onNotAllowedChildren: BBCodeTagScheme.stripFormatting,
			allowedIn: ['#root', 'td', 'th', 'quote', 'spoiler'],
			canBeEmpty: false,
		}),
		new BBCodeTagScheme({
			name: 'tr',
			allowedChildren: ['th', 'td'],
			onNotAllowedChildren: BBCodeTagScheme.stripFormatting,
			allowedIn: ['table'],
			canBeEmpty: false,
		}),
		new BBCodeTagScheme({
			name: ['th', 'td'],
			group: ['#shadowRoot'],
			allowedChildren: ['#text', '#linebreak', '#inline', '#inlineBlock', '#block'],
			allowedIn: ['tr'],
		}),
		new BBCodeTagScheme({
			name: 'quote',
			group: ['#block', '#shadowRoot'],
			allowedChildren: ['#text', '#linebreak', '#inline', '#inlineBlock', '#block'],
			allowedIn: ['#root', '#shadowRoot'],
		}),
	];
}

function createCodeScheme(): BBCodeTagScheme
{
	return new BBCodeTagScheme({
		name: 'code',
		group: ['#block'],
		stringify: BBCodeTagScheme.defaultBlockStringifier,
		onParse: BBCodeTagScheme.defaultOnBlockParseHandler,
		allowedChildren: ['#text', '#linebreak', '#tab'],
		allowedIn: ['#root', '#shadowRoot'],
		convertChild: (child: BBCodeContentNode, scheme: BBCodeScheme): BBCodeContentNode => {
			if (['#linebreak', '#tab', '#text'].includes(child.getName()))
			{
				return child;
			}

			return scheme.createText(child.toString());
		},
	});
}

function createUrlScheme(): BBCodeTagScheme
{
	return new BBCodeTagScheme({
		name: ['url'],
		group: ['#inline'],
		allowedChildren: ['#text', '#format', 'img'],
		canBeEmpty: false,
		// A label holds no line break, while the words around it stay apart. Without a value
		// the text is the address, which a space would break.
		convertChild: (
			child: BBCodeContentNode,
			scheme: BBCodeScheme,
			parent: BBCodeElementNode,
		): BBCodeContentNode => {
			if (child.getName() === '#linebreak' && parent.getValue() !== '')
			{
				return scheme.createText(' ');
			}

			return child;
		},
		stringify(node: BBCodeElementNode): string {
			const openingTag = node.getOpeningTag();
			const closingTag = node.getClosingTag();
			const content = node.getContent();

			return `${openingTag}${content}${closingTag}`;
		},
	});
}

export class DefaultBBCodeScheme extends BBCodeScheme
{
	constructor(options: DefaultBBCodeSchemeOptions = {})
	{
		const tagSchemes = [
			new BBCodeTagScheme({
				name: ['b', 'u', 'i', 's'],
				group: ['#inline', '#format'],
				allowedChildren: ['#text', '#linebreak', '#inline'],
				canBeEmpty: false,
			}),
			new BBCodeTagScheme({
				name: ['img'],
				group: ['#inlineBlock'],
				allowedChildren: ['#text'],
				canBeEmpty: false,
			}),
			createUrlScheme(),
			...createContainerSchemes(),
			createCodeScheme(),
			createInlineCodeScheme(),
			createHeadingScheme(),
			new BBCodeTagScheme({
				name: 'video',
				group: ['#inlineBlock'],
				allowedChildren: ['#text'],
				allowedIn: ['#root', '#shadowRoot', 'p'],
				canBeEmpty: false,
			}),
			new BBCodeTagScheme({
				name: 'spoiler',
				group: ['#block', '#shadowRoot'],
				allowedChildren: ['#text', '#linebreak', '#inline', '#inlineBlock', '#block'],
				allowedIn: ['#root', '#shadowRoot'],
			}),
			new BBCodeTagScheme({
				name: ['user', 'project', 'department'],
				group: ['#inline', '#mention'],
				allowedChildren: ['#text', '#format'],
				canBeEmpty: false,
			}),
			new BBCodeTagScheme({
				name: ['#root'],
			}),
			new BBCodeTagScheme({
				name: ['#fragment'],
			}),
			new BBCodeTagScheme({
				name: ['#text'],
			}),
			new BBCodeTagScheme({
				name: ['#linebreak'],
			}),
			new BBCodeTagScheme({
				name: ['#tab'],
				stringify: () => {
					return '';
				},
			}),
		];

		if (options?.fileTag !== 'none')
		{
			tagSchemes.push(
				new BBCodeTagScheme({
					name: options?.fileTag === 'file' ? 'file' : 'disk',
					group: ['#inline'],
					void: true,
				}),
			);
		}

		super({
			tagSchemes,
			outputTagCase: BBCodeScheme.Case.LOWER,
			unresolvedNodesHoisting: true,
		});

		if (Type.isPlainObject(options))
		{
			this.setTagSchemes(options.tagSchemes);
			this.setOutputTagCase(options.outputTagCase);
			this.setUnresolvedNodesHoisting(options.unresolvedNodesHoisting);
			this.setEncoder(options.encoder);
		}
	}
}
