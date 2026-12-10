import { type BBCodeNode } from 'ui.bbcode.model';
import { $isTextNode, type LexicalNode, type LexicalNodeConfig, TextNode } from 'ui.lexical.core';
import { registerLexicalTextEntity } from 'ui.lexical.text';

import { type BBCodeImportConversion, type BBCodeExportConversion, type BBCodeExportOutput } from '../../bbcode';
import { type TextEditor } from '../../text-editor';
import { type SchemeValidationOptions } from '../../types/scheme-validation-options';
import { BasePlugin } from '../base-plugin';
import { HashtagNode, $createHashtagNode } from './hashtag-node';

export class HashtagPlugin extends BasePlugin
{
	#matchContext: MatchContext | null = null;

	constructor(editor: TextEditor)
	{
		super(editor);

		this.#registerListeners();
	}

	static getName(): string
	{
		return 'Hashtag';
	}

	static getNodes(editor: TextEditor): Array<LexicalNodeConfig>
	{
		return [HashtagNode];
	}

	importBBCode(): BBCodeImportConversion | null
	{
		return null;
	}

	exportBBCode(): BBCodeExportConversion
	{
		return {
			hashtag: (lexicalNode: LexicalNode): BBCodeExportOutput => {
				const scheme = this.getEditor().getBBCodeScheme();

				return {
					node: scheme.createText(lexicalNode.getTextContent()) as unknown as BBCodeNode,
				};
			},
		};
	}

	validateScheme(): SchemeValidationOptions | null
	{
		return {
			bbcodeMap: {
				hashtag: '#text',
			},
		};
	}

	#registerListeners(): void
	{
		const createHashtagNode = (textNode: TextNode): HashtagNode => {
			return $createHashtagNode(textNode.getTextContent());
		};

		const getHashtagMatch = (text: string) => {
			// a single \s: with \s+ WebKit walks back the whole whitespace run of blanked code at every offset
			const match: RegExpExecArray | null = /(?<=\s|^)#([^\s,.<>[\]]+)/is.exec(text);
			if (match === null)
			{
				return null;
			}

			const hashtagLength = match[0].length;
			const startOffset = match.index;
			const endOffset = startOffset + hashtagLength;

			return {
				end: endOffset,
				start: startOffset,
			};
		};

		// registered ahead of the text entity, so they are the first to see every node it transforms
		const prepareMatchContext = (node: TextNode): void => {
			const previous = node.getPreviousSibling();
			const next = node.getNextSibling();
			const context: MatchContext = {
				previous: $isTextNode(previous) ? toSegment(previous) : null,
				node: toSegment(node),
				next: $isTextNode(next) ? toSegment(next) : null,
			};
			// without inline code around the node the text entity matches as it always does
			const hasCode = [context.previous, context.node, context.next].some((segment) => segment?.code === true);
			this.#matchContext = hasCode ? context : null;
		};

		this.cleanUpRegister(
			this.getEditor().registerNodeTransform(TextNode, prepareMatchContext),
			this.getEditor().registerNodeTransform(HashtagNode, prepareMatchContext),
			...registerLexicalTextEntity(
				this.getLexicalEditor(),
				(text: string) => this.#outsideInlineCode(text, getHashtagMatch),
				HashtagNode,
				createHashtagNode,
			),
			// the context is of one node only; a transform after the text entity would miss a node it detaches
			this.getEditor().registerUpdateListener((): void => {
				this.#matchContext = null;
			}),
		);
	}

	/**
	 * Inline code is a text format, so the text entity would find hashtags in it. The match is handed the text
	 * alone, and where it lies is known from the context prepared for the node being transformed. The entity
	 * matches the node, its tails, the previous text joined with the node, and what is left of the node joined
	 * with the next text. Each of these is matched with inline code blanked out:
	 * - a hashtag in the code does not count, and a hashtag made inline code turns back into text;
	 * - the code ends a hashtag next to it the way a space does, whichever side of it is matched. Were one side
	 *   to see the code as text, the node there would undo the hashtag the other one makes, over and over, and
	 *   lexical would drop the whole update.
	 * Any other text is matched as is.
	 */
	#outsideInlineCode<T>(text: string, getMatch: (text: string) => T | null): T | null
	{
		const context = this.#matchContext;
		if (context === null)
		{
			return getMatch(text);
		}

		const { previous, node, next } = context;
		const through = (previous?.text ?? '') + node.text;
		if (through.endsWith(text))
		{
			return getMatch((blankIfCode(previous) + blankIfCode(node)).slice(through.length - text.length));
		}

		const ahead = node.text + (next?.text ?? '');
		if (next !== null && text.length > next.text.length && ahead.endsWith(text))
		{
			return getMatch((blankIfCode(node) + blankIfCode(next)).slice(ahead.length - text.length));
		}

		return getMatch(text);
	}
}

type TextSegment = { text: string, code: boolean };

type MatchContext = {
	previous: TextSegment | null,
	node: TextSegment,
	next: TextSegment | null,
};

function toSegment(node: TextNode): TextSegment
{
	return { text: node.getTextContent(), code: node.hasFormat('code') };
}

function blankIfCode(segment: TextSegment | null): string
{
	if (segment === null)
	{
		return '';
	}

	return segment.code ? ' '.repeat(segment.text.length) : segment.text;
}
