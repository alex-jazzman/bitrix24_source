import { Type } from 'main.core';
import { type MarkdownInlineNode, type MarkdownNode } from 'ui.markdown.parser';

import { underlinePairs } from '../convert/underline';

function hasContent(node: MarkdownNode): boolean
{
	if ('value' in node)
	{
		return node.value.length > 0;
	}

	if (node.type === 'image')
	{
		return node.destination.length > 0 || node.alt.length > 0;
	}

	return 'children' in node && node.children.some((child) => hasContent(child));
}

// HTML the converter can make something of: a closed pair or an image. A lone opening tag is prose about HTML.
const HTML_EVIDENCE = /<(?:\/[a-z][^\t\n />]*|img)[\t\n />]/i;
// The formatter writes a sized picture as an img element inside a line.
const INLINE_IMAGE_EVIDENCE = /^<img[\t\n ]/i;

const INLINE_MARKER = /[&*<[\\_`|~]/;
const BLOCK_MARKER = /^(?: {0,3}(?:[#+=>-]|\d{1,9}[).](?=[\t ]|$))| {0,3}\t| {4})/m;
// Characters the formatter escapes wherever they stand in plain text.
const ESCAPED = /[*\\_`{|}~]/;
// It escapes brackets only where they could start markup, and inside the text of a link.
const BRACKET = /[[\]]/;
const REFERENCE = /^&(?:#\d{1,7}|#[Xx][\dA-Fa-f]{1,6}|[A-Za-z][\dA-Za-z]{1,31});/;
const WRITTEN_REFERENCE = /^&(?:lt|gt|amp|#9|#32);$/;
// The longest spelling REFERENCE matches: a slice this long is all it reads.
const MAX_REFERENCE_LENGTH = 34;

// A cheap necessary condition for hasMarkdownEvidence: every construct it counts needs one of these characters.
export function hasMarkdownMarker(source: string): boolean
{
	return INLINE_MARKER.test(source) || BLOCK_MARKER.test(source);
}

// A code span is formatting only where the target holds inline code: elsewhere it stays the text it is.
export function hasMarkdownEvidence(
	root: MarkdownNode,
	source: string,
	supportedTags: ReadonlySet<string> = new Set(),
): boolean
{
	return hasFormattingEvidence(root, source, supportedTags) || hasTextSyntax(root, source);
}

type Spelling = 'plain' | 'escaped' | 'foreign';

function lineBefore(source: string, position: number): string
{
	return source.slice(source.lastIndexOf('\n', position - 1) + 1, position);
}

// Reads back only to the first character that is not a space, where lineBefore would copy the whole line.
function isBlankBefore(source: string, position: number): boolean
{
	for (let index = position - 1; index >= 0; index--)
	{
		const character = source[index];
		if (character === '\n')
		{
			return true;
		}

		if (character !== ' ' && character !== '\t')
		{
			return false;
		}
	}

	return true;
}

const DASH_LINE_CHARACTER = /[\t :\\-]/;
const EQUALS_LINE_CHARACTER = /[\t =\\]/;

// The walk asks about the positions of a line in order, so each answer goes on from the one before.
class LinePrefix
{
	#source = '';
	#end = 0;
	#contentStart = -1;
	#onlyDashes = true;
	#onlyEquals = true;

	read(source: string, position: number): this
	{
		if (source !== this.#source || position < this.#end)
		{
			this.#source = source;
			this.#startLine(source.lastIndexOf('\n', position - 1) + 1);
		}

		while (this.#end < position)
		{
			const character = source[this.#end];
			this.#end += 1;
			if (character === '\n')
			{
				this.#startLine(this.#end);
				continue;
			}

			if (this.#contentStart === -1 && character !== ' ' && character !== '\t')
			{
				this.#contentStart = this.#end - 1;
			}
			this.#onlyDashes = this.#onlyDashes && DASH_LINE_CHARACTER.test(character);
			this.#onlyEquals = this.#onlyEquals && EQUALS_LINE_CHARACTER.test(character);
		}

		return this;
	}

	isBlank(): boolean
	{
		return this.#contentStart === -1;
	}

	opensWithEscapedSign(): boolean
	{
		const start = this.#contentStart;

		return start !== -1 && start + 2 <= this.#end
			&& this.#source[start] === '\\' && /[+-]/.test(this.#source[start + 1])
		;
	}

	hasOnlyDashes(): boolean
	{
		return this.#onlyDashes;
	}

	hasOnlyEquals(): boolean
	{
		return this.#onlyEquals;
	}

	#startLine(start: number): void
	{
		this.#end = start;
		this.#contentStart = -1;
		this.#onlyDashes = true;
		this.#onlyEquals = true;
	}
}

const linePrefix = new LinePrefix();

// The escapes escapeText of the formatter writes: its punctuation anywhere, block markers at the start of a line.
function isWrittenEscape(character: string, source: string, position: number): boolean
{
	if (ESCAPED.test(character) || BRACKET.test(character))
	{
		return true;
	}

	switch (character)
	{
		case '#':
		case '!': return isBlankBefore(source, position);
		case '+':
		case '-':
		{
			const line = linePrefix.read(source, position);

			return line.isBlank() || line.opensWithEscapedSign() || (character === '-' && line.hasOnlyDashes());
		}
		case '=': return linePrefix.read(source, position).hasOnlyEquals();
		case '.':
		case ')': return /^[\t ]*\d+$/.test(lineBefore(source, position));
		default: return false;
	}
}

// A reference the text needs: its character read as itself would start markup.
function isNeededReference(reference: string, source: string, end: number): boolean
{
	switch (reference)
	{
		case '&amp;': return REFERENCE.test(`&${source.slice(end, end + MAX_REFERENCE_LENGTH - 1)}`);
		case '&lt;': return /^[!/?A-Za-z]/.test(source.charAt(end));
		case '&gt;': return isBlankBefore(source, end - reference.length);
		default: return true;
	}
}

// A character of text, or the escape or reference it starts: its length and how the formatter would spell it.
function pieceAt(source: string, position: number, end: number): [length: number, spelling: Spelling]
{
	const character = source[position];
	if (character === '\\')
	{
		const written = position + 1 < end && isWrittenEscape(source[position + 1], source, position);

		return [2, written ? 'escaped' : 'foreign'];
	}

	if (character === '&')
	{
		const reference = REFERENCE.exec(source.slice(position, Math.min(end, position + MAX_REFERENCE_LENGTH)))?.[0] ?? '';
		if (!WRITTEN_REFERENCE.test(reference))
		{
			return [1, 'foreign'];
		}

		const needed = isNeededReference(reference, source, position + reference.length);

		return [reference.length, needed ? 'escaped' : 'plain'];
	}

	return [1, ESCAPED.test(character) || character === '<' || character === '>' ? 'foreign' : 'plain'];
}

function textSpelling(source: string, start: number, end: number): Spelling
{
	let spelling: Spelling = 'plain';
	for (let position = start; position < end;)
	{
		const [length, piece] = pieceAt(source, position, end);
		if (piece === 'foreign')
		{
			return piece;
		}
		spelling = piece === 'escaped' ? piece : spelling;
		position += length;
	}

	return spelling;
}

function nodeSpelling(node: MarkdownNode, source: string): Spelling | null
{
	switch (node.type)
	{
		case 'text': return textSpelling(source, node.range.start, node.range.end);
		case 'hardBreak':
			if (source[node.range.start] !== '\\')
			{
				return 'plain';
			}

			// the parser drops the indentation after a break, which the formatter never writes there
			return /^[\t ]/.test(source.slice(node.range.end)) ? 'foreign' : 'escaped';
		case 'inlineCode':
		case 'htmlInline': return 'foreign';
		case 'link':
		{
			const opening = source[node.range.start];
			if (opening === '[')
			{
				return null;
			}
			const address = source.slice(node.range.start + 1, node.range.end - 1);

			// the formatter writes an address as an autolink where its text would need an escape
			return opening === '<' && /["'*[\\\]_`{|}~]/.test(address) ? 'escaped' : 'plain';
		}
		default: return null;
	}
}

// Text spelled the way the formatter writes plain text: an escape, a reference or a backslash break the text needs.
// A backslash, a reference or a mark the formatter would spell otherwise shows the source is not its export.
// Two trailing spaces are left out: prose carries them by accident.
export function hasTextSyntax(root: MarkdownNode, source: string): boolean
{
	let escaped = false;
	const pending: MarkdownNode[] = [root];
	while (pending.length > 0)
	{
		const node = pending.pop()!;
		const spelling = nodeSpelling(node, source);
		if (spelling === 'foreign')
		{
			return false;
		}
		escaped ||= spelling === 'escaped';

		if (Type.isNull(spelling) && 'children' in node)
		{
			pending.push(...node.children);
		}
	}

	return escaped;
}

function hasFormattingEvidence(root: MarkdownNode, source: string, supportedTags: ReadonlySet<string>): boolean
{
	const inlineCode = supportedTags.has('icode');
	const pending: MarkdownNode[] = [root];
	while (pending.length > 0)
	{
		const node = pending.pop()!;
		if ((inlineCode && node.type === 'inlineCode' && hasContent(node))
			|| (supportedTags.has('hr') && node.type === 'thematicBreak') || isNodeEvidence(node, source)
			|| hasUnderlinePair(node))
		{
			return true;
		}

		if ('children' in node)
		{
			pending.push(...node.children);
		}
	}

	return false;
}

// Markdown has no underline of its own, so a paired and filled <ins> or <u> is the only way a source carries one.
function hasUnderlinePair(node: MarkdownNode): boolean
{
	if (!('children' in node))
	{
		return false;
	}
	const children = node.children as readonly MarkdownInlineNode[];

	return [...underlinePairs(children)].some(([open, close]) => close > open + 1);
}

function isNodeEvidence(node: MarkdownNode, source: string): boolean
{
	// strikethrough takes two tildes, and a single tilde is a range sign of prose
	if (node.type === 'strikethrough' && !source.startsWith('~~', node.range.start))
	{
		return false;
	}

	if (['heading', 'strong', 'emphasis', 'strikethrough', 'blockquote', 'codeBlock'].includes(node.type))
	{
		return hasContent(node);
	}

	// inline tags are written out as text, except a picture and the underline pair that hasUnderlinePair checks
	if (node.type === 'htmlBlock')
	{
		return HTML_EVIDENCE.test(node.value);
	}

	if (node.type === 'htmlInline')
	{
		return INLINE_IMAGE_EVIDENCE.test(node.value);
	}

	if (node.type === 'list')
	{
		return isListEvidence(node);
	}

	// the delimiter row is a shape prose does not reach by accident, so a table of a header alone is one as well
	if (node.type === 'table')
	{
		return hasContent(node);
	}

	return ['link', 'image'].includes(node.type)
		&& /^[![]/.test(source.slice(node.range.start, node.range.end))
	;
}

// Nesting under an item is a shape prose does not reach by accident.
function hasNestedList(item: Extract<MarkdownNode, { type: 'listItem' }>): boolean
{
	return item.children.some((child) => child.type === 'list' && hasContent(child));
}

function isListEvidence(node: Extract<MarkdownNode, { type: 'list' }>): boolean
{
	let filled = 0;
	for (const item of node.children)
	{
		if (!Type.isNull(item.checked) || hasNestedList(item))
		{
			return true;
		}

		if (hasContent(item) && ++filled >= 2)
		{
			return true;
		}
	}

	return false;
}
