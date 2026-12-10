import { Type } from 'main.core';
import { type ParseContext } from '../parse/context';
import { fence, htmlBlockType, interruptsParagraph, listMarker, opensBlock, thematicBreak } from './syntax';
import { indentation, stripIndent } from './line';
import { tableAlignmentFromText } from './table';

type Prefix = { kind: 'quote' } | { kind: 'list', indent: number };

// the simulated content keeps the column it starts at, so a tab inside it measures against the real tab stop
type Content = { text: string, column: number };

export class ParagraphContinuation
{
	#paragraph: boolean = false;
	#fence: string | null = null;
	#htmlType: number = 0;
	#table: boolean = false;
	#tableHeader: string | null = null;
	#prefixes: Prefix[] = [];
	#context: ParseContext;
	#depth: number;

	constructor(context: ParseContext, depth: number)
	{
		this.#context = context;
		this.#depth = depth;
	}

	get active(): boolean
	{
		return this.#paragraph;
	}

	get leafOpen(): boolean
	{
		return !Type.isNull(this.#fence) || this.#htmlType > 0;
	}

	// a fence and an HTML block of the first five types keep a blank line as their own content
	get keepsBlankLine(): boolean
	{
		return !Type.isNull(this.#fence) || (this.#htmlType > 0 && this.#htmlType < 6);
	}

	accept(value: string, column: number = 0): void
	{
		const line: Content = { text: value, column };
		if (this.#continueTable(line))
		{
			return;
		}

		if (!Type.isNull(this.#fence) || this.#htmlType > 0)
		{
			const kept = this.#continuePrefixes(line);
			if (!Type.isNull(kept))
			{
				this.#continueLeaf(kept.text);

				return;
			}
			this.#fence = null;
			this.#htmlType = 0;
		}
		const content = this.#openPrefixes(line);
		const open = fence(content.text);
		if (open)
		{
			this.#fence = open[1];
			this.#paragraph = false;

			return;
		}
		const html = htmlBlockType(content.text);
		if (html > 0 && (html < 7 || !this.#paragraph))
		{
			this.#htmlType = endsHtmlBlock(content.text, html) ? 0 : html;
			this.#paragraph = false;

			return;
		}
		this.#paragraph = this.#continuesParagraph(content);
		this.#tableHeader = this.#paragraph && indentation(content.text, content.column) < 4 ? content.text : null;
	}

	#continuesParagraph(content: Content): boolean
	{
		if (/^[\t ]*$/.test(content.text) || interruptsParagraph(content.text))
		{
			return false;
		}

		// an underline closes an open paragraph into a heading; with no paragraph open it is one itself
		if (this.#paragraph)
		{
			return !/^ {0,3}(?:=+|-+)[\t ]*$/.test(content.text);
		}

		return indentation(content.text, content.column) < 4;
	}

	#continueTable(line: Content): boolean
	{
		const content = this.#continuePrefixes(line);
		const indent = Type.isNull(content) ? 0 : indentation(content.text, content.column);
		const opens = this.#paragraph && !Type.isNull(this.#tableHeader) && !Type.isNull(content)
			&& indent < 4 && !Type.isNull(tableAlignmentFromText(this.#tableHeader, content.text));
		const continues = this.#table && !Type.isNull(content) && !/^[\t ]*$/.test(content.text)
			&& indent < 4 && !opensBlock(content.text);
		this.#tableHeader = null;
		this.#table = opens || continues;
		if (this.#table)
		{
			this.#paragraph = false;
		}

		return this.#table;
	}

	#openPrefixes(line: Content): Content
	{
		let { text, column } = line;
		let depth = this.#depth;
		this.#prefixes = [];
		while (text.length > 0)
		{
			const quote = /^ {0,3}>/.exec(text);
			if (quote)
			{
				this.#context.factory.checkDepth(depth++);
				this.#prefixes.push({ kind: 'quote' });
				({ text, column } = stripQuoteMarker(text, column, quote[0].length));
				continue;
			}
			const marker = listMarker(text, column);
			if (marker && !thematicBreak(text) && (!this.#paragraph || interruptsParagraph(text)))
			{
				this.#context.factory.checkDepth(depth + 1);
				depth += 2;
				const indent = marker.contentOffset + marker.padding;
				this.#prefixes.push({ kind: 'list', indent });
				text = stripIndent(text.slice(marker.contentOffset), marker.padding, column + marker.contentOffset);
				column += indent;
				continue;
			}
			break;
		}

		return { text, column };
	}

	#continuePrefixes(line: Content): Content | null
	{
		let { text, column } = line;
		for (const prefix of this.#prefixes)
		{
			if (prefix.kind === 'quote')
			{
				const quote = /^ {0,3}>/.exec(text);
				if (!quote)
				{
					return null;
				}
				({ text, column } = stripQuoteMarker(text, column, quote[0].length));
			}
			else
			{
				// a blank line continues a list item whatever its indentation
				if (!/^[\t ]*$/.test(text) && indentation(text, column) < prefix.indent)
				{
					return null;
				}
				text = stripIndent(text, prefix.indent, column);
				column += prefix.indent;
			}
		}

		return { text, column };
	}

	#continueLeaf(text: string): void
	{
		this.#paragraph = false;
		if (!Type.isNull(this.#fence))
		{
			const close = /^ {0,3}(`+|~+)[\t ]*$/.exec(text);
			if (close && close[1][0] === this.#fence[0] && close[1].length >= this.#fence.length)
			{
				this.#fence = null;
			}
		}
		else if (endsHtmlBlock(text, this.#htmlType) || (this.#htmlType >= 6 && /^[\t ]*$/.test(text)))
		{
			this.#htmlType = 0;
		}
	}
}

// the marker takes a single column behind it, so a tab after it keeps the columns it fills beyond that one
function stripQuoteMarker(text: string, column: number, length: number): Content
{
	const rest = text.slice(length);
	const marked = column + length;
	if (rest[0] !== ' ' && rest[0] !== '\t')
	{
		return { text: rest, column: marked };
	}

	return { text: stripIndent(rest, 1, marked), column: marked + 1 };
}

export function endsHtmlBlock(text: string, type: number): boolean
{
	switch (type)
	{
		case 1: return /<\/(?:script|pre|style|textarea)>/i.test(text);
		case 2: return text.includes('-->');
		case 3: return text.includes('?>');
		case 4: return text.includes('>');
		case 5: return text.includes(']]>');
		default: return false;
	}
}
