/* eslint-disable no-underscore-dangle */

import {
	$getEditor,
	$isTextNode,
	type LexicalEditor,
	type LexicalNode,
	type LexicalNodeConfig,
	type LexicalNodeReplacement,
	TextNode,
} from 'ui.lexical.core';

import {
	$isAutoLinkNode,
	AutoLinkNode,
	registerAutoLink,
	type LinkMatcher,
	LinkNode,
} from 'ui.lexical.link';

import { $isInsideUnformatted } from '../../helpers/is-unformatted';
import { exportLinkNode } from '../link';
import { $createCustomAutoLinkNode, CustomAutoLinkNode } from './custom-autolink-node';
import { type LinkMatch } from './link-match';
import { SEPARATOR, TextReadings } from './link-parser-reading';
import { type RunReading } from './run-reading';
import { $reconcileLinkWithWord } from './word-continuation';

import { BasePlugin } from '../base-plugin';
import { type TextEditor } from '../../text-editor';

import { type BBCodeExportConversion, type BBCodeExportOutput } from '../../bbcode';
import { type SchemeValidationOptions } from '../../types/scheme-validation-options';

export type { LinkMatcher };

// what the auto-link plugin of an editor is told of each auto-link node made in it
const linkCreationListeners: WeakMap<LexicalEditor, (link: CustomAutoLinkNode) => void> = new WeakMap();

/**
 * Auto-links are the links of ui.link-parser (decision 2026-10-14): one matcher reads the text with
 * `new LinkParser()`, the parser the BBCode links are made with, and links its tokens whose href the url policy
 * of ui.bbcode.parser takes. Typing, a paste, a load and an edit of an auto-link all go through it.
 */
export class AutoLinkPlugin extends BasePlugin
{
	// how the texts of the current update read; dropped once the update is over
	#readings: TextReadings = new TextReadings();
	#matchContext: MatchContext | null = null;
	// the readings that links of this update were made of, by the key of each link
	#remainders: Map<string, Remainder> = new Map();
	#lastLinkKey: string | null = null;

	constructor(editor: TextEditor)
	{
		super(editor);

		const lexicalEditor = editor.getLexicalEditor();
		linkCreationListeners.set(lexicalEditor, (link: CustomAutoLinkNode): void => {
			this.#lastLinkKey = link.getKey();
		});
		this.cleanUpRegister((): void => {
			linkCreationListeners.delete(lexicalEditor);
		});

		this.#registerListeners();
	}

	static getName(): string
	{
		return 'AutoLink';
	}

	static getNodes(editor: TextEditor): Array<LexicalNodeConfig>
	{
		return [
			AutoLinkNode,
			CustomAutoLinkNode,
			{
				replace: AutoLinkNode,
				with: (node: AutoLinkNode) => {
					const link = $createCustomAutoLinkNode(node.__url, {
						isUnlinked: node.__isUnlinked,
						rel: node.__rel,
						target: node.__target,
						title: node.__title,
					});
					linkCreationListeners.get($getEditor())?.(link);

					return link;
				},
				withKlass: CustomAutoLinkNode,
			} satisfies LexicalNodeReplacement,
		];
	}

	exportBBCode(): BBCodeExportConversion
	{
		return {
			autolink: (lexicalNode: LexicalNode): BBCodeExportOutput => {
				return exportLinkNode(lexicalNode as LinkNode, this.getEditor());
			},
			'custom-autolink': (lexicalNode: LexicalNode): BBCodeExportOutput => {
				return exportLinkNode(lexicalNode as LinkNode, this.getEditor());
			},
		};
	}

	validateScheme(): SchemeValidationOptions | null
	{
		return {
			nodes: [
				{
					nodeClass: CustomAutoLinkNode,
				},
			],
			bbcodeMap: {
				autolink: 'url',
				'custom-autolink': 'url',
			},
		};
	}

	#registerListeners(): void
	{
		const editor = this.getEditor();

		this.cleanUpRegister(
			// registered ahead of auto-linking, so it is the first to see every text node
			editor.registerNodeTransform(TextNode, (textNode: TextNode): void => {
				const parent = textNode.getParent();
				if (parent instanceof CustomAutoLinkNode)
				{
					// a format change marks the link dirty only in passing, so the transform of the link
					// does not run for it: the text inside is what brings it up
					$unwrapIfInlineCode(parent);
				}

				const remainder = this.#findRemainder(textNode);
				if (remainder === null)
				{
					// a link made in this update of the same reading as the text after it agrees with it already
					$reconcileLinkWithWord(textNode, this.#readings);
				}

				this.#matchContext = $prepareMatchContext(textNode, remainder);
			}),
			registerAutoLink(editor.getLexicalEditor(), {
				// one matcher: inline code is skipped in it
				matchers: [(text: string): LinkMatch => this.#match(text)],
				changeHandlers: [(url: string | null, previousUrl: string | null): void => {
					if (url !== null && previousUrl === null)
					{
						this.#onLinkCreated();
					}
				}],
				excludeParents: [$isInsideUnformatted],
				separatorRegex: SEPARATOR,
			}),
			// the readings are of one update: a text read in it may be edited before the next one
			editor.registerUpdateListener((): void => {
				this.#matchContext = null;
				this.#lastLinkKey = null;
				this.#remainders.clear();
				this.#readings.clear();
			}),
			editor.registerNodeTransform(CustomAutoLinkNode, (link: CustomAutoLinkNode): void => {
				$unwrapIfInlineCode(link);
			}),
		);
	}

	/**
	 * The text the matcher is handed is the run of the text node being transformed or a tail of it -- lexical
	 * matches the run and then what is left of it after each match -- or some other text: the one of a link being
	 * edited, a link joined with its neighbour. A run is read once and its tails are answered from that reading by
	 * the offset, skipping an address that is inline code through and through; other text is read alone.
	 */
	#match(text: string): LinkMatch
	{
		const context = this.#matchContext;
		const tail = context === null ? -1 : tailOffset(context, text);
		if (context === null || tail === -1)
		{
			return this.#readings.alone(text);
		}

		context.reading ??= this.#readings.run(context.text);
		const offset = context.offset + tail;
		const runEnd = context.offset + context.text.length;
		const isOutside = (start: number, end: number): boolean => {
			return end <= runEnd && !isInCode(context.code, start - context.offset, end - context.offset);
		};
		const match = context.reading.linkFrom(offset, isOutside, runEnd);

		const end = match === null ? -1 : tail + match.index + match.length;
		context.nextTail = match === null ? -1 : context.text.length - end;
		context.lastEnd = end;
		context.lastUrl = match === null ? '' : match.url;

		return match;
	}

	/**
	 * Lexical has made a link of the last answer. What it does not link in this pass is left after the link in a
	 * node of its own -- up to the next link it makes or to the end of the run -- and matched in a later transform
	 * as a run of its own. That run is a part of the run read here, so the reading of the run answers it too.
	 */
	#onLinkCreated(): void
	{
		const context = this.#matchContext;
		if (context === null || context.reading === null || context.lastEnd === -1 || this.#lastLinkKey === null)
		{
			return;
		}

		const end = context.offset + context.lastEnd;
		this.#remainders.set(this.#lastLinkKey, { reading: context.reading, end, url: context.lastUrl });
		this.#lastLinkKey = null;
	}

	/** The reading of which the run starting at the text node is a part, right after a link made of it. */
	#findRemainder(textNode: TextNode): Remainder | null
	{
		const previous = textNode.getPreviousSibling();
		if (!$isAutoLinkNode(previous))
		{
			return null;
		}

		const remainder = this.#remainders.get(previous.getKey());
		if (remainder === undefined)
		{
			return null;
		}

		// the link may have been edited since it was made, and a text may have been put after it
		const { reading, end } = remainder;
		const linkText = previous.getTextContent();
		const isSameLink = linkText === reading.text.slice(end - linkText.length, end)
			&& previous.getURL() === remainder.url
		;

		return isSameLink && reading.text.startsWith(runText(textNode), end) ? remainder : null;
	}
}

type Remainder = {
	reading: RunReading,
	// where the link ends in the run read and the text left after it begins
	end: number,
	url: string,
};

/** [start, end) of a stretch of the text that is inline code */
type CodeRange = [number, number];

type MatchContext = {
	text: string,
	/** the reading of the run, made when lexical first asks */
	reading: RunReading | null,
	/** where the run lies in the text of the reading */
	offset: number,
	/** the length of the tail lexical is to match next, or -1 when none is due */
	nextTail: number,
	/** where the last answer ends in the run, or -1 */
	lastEnd: number,
	lastUrl: string,
	/** the stretches of inline code, in order, the adjacent ones joined */
	code: CodeRange[],
};

/** The nodes getTextNodesToMatch of lexical collects: the node and the simple text nodes after it to a space */
function runNodes(textNode: TextNode): TextNode[]
{
	const nodes: TextNode[] = [textNode.getLatest()];
	let next = textNode.getNextSibling();
	while ($isTextNode(next) && next.isSimpleText())
	{
		nodes.push(next);
		if (/\s/.test(next.getTextContent()))
		{
			break;
		}

		next = next.getNextSibling();
	}

	return nodes;
}

function runText(textNode: TextNode): string
{
	return runNodes(textNode).map((node: TextNode): string => node.getTextContent()).join('');
}

/**
 * What the text transform of auto-linking is about to match for this node: the run of getTextNodesToMatch.
 * Null for a node inside a link or in text that auto-linking skips, which it does not match.
 *
 * The code is kept as ranges rather than a flag per character: the transform runs on every edit
 * of every editor with auto-linking, and a text node may be a line hundreds of thousands long.
 */
function $prepareMatchContext(textNode: TextNode, remainder: Remainder | null): MatchContext | null
{
	if (textNode.getParent() instanceof LinkNode || $isInsideUnformatted(textNode))
	{
		return null;
	}

	const context: MatchContext = {
		text: '',
		reading: remainder === null ? null : remainder.reading,
		offset: remainder === null ? 0 : remainder.end,
		nextTail: -1,
		lastEnd: -1,
		lastUrl: '',
		code: [],
	};

	for (const node of runNodes(textNode))
	{
		const start = context.text.length;
		context.text += node.getTextContent();
		const end = context.text.length;
		if (!node.hasFormat('code') || start === end)
		{
			continue;
		}

		const last = context.code.at(-1);
		if (last !== undefined && last[1] === start)
		{
			last[1] = end;
		}
		else
		{
			context.code.push([start, end]);
		}
	}

	// lexical matches the whole run first
	context.nextTail = context.text.length;

	return context;
}

/** Whether [start, end) lies within one of the ranges, found by bisection: a run may have many of them. */
function isInCode(code: CodeRange[], start: number, end: number): boolean
{
	// the last range that begins at start or before it is the only one that can hold it
	let low = 0;
	let high = code.length;
	while (low < high)
	{
		const middle = Math.floor((low + high) / 2);
		if (code[middle][0] <= start)
		{
			low = middle + 1;
		}
		else
		{
			high = middle;
		}
	}

	return low > 0 && end <= code[low - 1][1];
}

// how many characters at either edge tell a tail of the run from any other text of the same length
const TAIL_EDGE_LENGTH = 16;

/**
 * Where the text lies in the run, or -1 when it is not a tail of it. The creation of links matches the run and
 * then what is left of it after each match, so the length of the next tail is known ahead and such a text is
 * only checked at its edges: comparing each tail whole would cost the length of the run once per match.
 */
function tailOffset(context: MatchContext, text: string): number
{
	const offset = context.text.length - text.length;
	if (offset < 0 || text.length !== context.nextTail)
	{
		return -1;
	}

	const edge = Math.min(text.length, TAIL_EDGE_LENGTH);
	const isTail = context.text.startsWith(text.slice(0, edge), offset)
		&& context.text.endsWith(text.slice(text.length - edge))
	;

	return isTail ? offset : -1;
}

/** Takes the link off when all of its text is inline code. */
function $unwrapIfInlineCode(link: CustomAutoLinkNode): void
{
	const texts = link.getAllTextNodes();
	if (texts.length === 0 || !texts.every((text: TextNode): boolean => text.hasFormat('code')))
	{
		return;
	}

	for (const child of link.getChildren().reverse())
	{
		link.insertAfter(child);
	}

	link.remove();
}
