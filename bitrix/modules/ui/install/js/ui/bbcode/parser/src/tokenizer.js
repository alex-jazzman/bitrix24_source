import { Type } from 'main.core';
import { WRAPPING_QUOTES_REGEX } from './tag-value';

export type BBCodeTokenType =
	| 'OPEN_TAG'
	| 'CLOSE_TAG'
	| 'TEXT'
	| 'LINEBREAK'
	| 'TAB';

type BaseBBCodeToken = {
	type: BBCodeTokenType,
};

export type BBCodeOpenTagToken = BaseBBCodeToken & {
	type: 'OPEN_TAG',
	name: string,
	value: ?string,
	attributes: {
		[key: string]: string,
	},
	unclosed: boolean,
};

export type BBCodeCloseTagToken = BaseBBCodeToken & {
	type: 'CLOSE_TAG',
};

export type BBCodeTextToken = BaseBBCodeToken & {
	type: 'TEXT',
	content: string,
};

export type BBCodeLinebreakToken = BaseBBCodeToken & {
	type: 'LINEBREAK',
};

export type BBCodeTabToken = BaseBBCodeToken & {
	type: 'TAB',
};

export type BBCodeToken =
	BBCodeOpenTagToken
	| BBCodeCloseTagToken
	| BBCodeTextToken
	| BBCodeLinebreakToken
	| BBCodeTabToken;

const TAG_REGEX_GS: RegExp = /\[(\/)?((?!\d)\w+|\*)(?=]|=|\s)(.*?)]/gs;

// The start of a named attribute with a value in quotes, as in alt="…" or alt='…'
const QUOTED_ATTRIBUTE_START_REGEX: RegExp = /^([^ =]+)=(["'])/;
const QUOTE_ENTITY = '&#34;';

const LF = '\n';
const CR = '\r';
const CRLF = '\r\n';
const LINE_SEPARATOR = '\u2028';
const PARAGRAPH_SEPARATOR = '\u2029';
const TAB = '\t';

// The tokenizer keeps the content of these tags as text.
// Nested tags of the same name are counted, so the content ends at the matching closing tag.
const NESTING_RAW_TAGS: Set<string> = new Set(['code']);

// The tokenizer keeps the content of these tags as text too, but they do not nest:
// the content ends at the nearest closing tag.
// Without a closing tag further on the opening tag is kept as text,
// so that it does not take the rest of the document as its content.
// Each maps to the regular expression of its closing tag, which takes whatever TAG_REGEX_GS takes for one:
// a space or a value after the name, as in [/icode ], still closes the tag.
const NON_NESTING_RAW_TAGS: Map<string, RegExp> = new Map([['icode', /\[\/icode(?=]|=|\s).*?]/gis]]);

export type RawContent = {
	/** the index of the opening tag */
	open: number,
	/** the bounds of the content */
	start: number,
	end: number,
	/** the index right after the closing tag, or null for a content that runs unclosed to the end of the text */
	close: ?number,
};

type ClosingTagMatch = {
	0: string,
	index: number,
};

/**
 * Finds the nearest closing tag of a non-nesting raw tag from an index on. The text is searched only when such a
 * closing tag is ahead, and the caller goes on after the one found, so each part of the text is searched once and
 * many unclosed tags are found in linear time.
 */
function createClosingTagFinder(bbcode: string): (name: string, from: number) => ?ClosingTagMatch
{
	const lastIndexes: Map<string, number> = new Map();

	return (name: string, from: number): ?ClosingTagMatch => {
		const closingTagRegex: RegExp = NON_NESTING_RAW_TAGS.get(name);
		if (!lastIndexes.has(name))
		{
			let lastIndex = -1;
			// matchAll starts where the expression stopped last time, and exec below moves it
			closingTagRegex.lastIndex = 0;
			for (const match of bbcode.matchAll(closingTagRegex))
			{
				lastIndex = match.index;
			}
			lastIndexes.set(name, lastIndex);
		}

		if (lastIndexes.get(name) < from)
		{
			return null;
		}

		closingTagRegex.lastIndex = from;

		return closingTagRegex.exec(bbcode);
	};
}

/**
 * Where the tokenizer keeps the text raw, in order. The content of [code] ends at its matching closing tag, nested
 * [code] counted, or runs to the end of the text. The content of [icode] ends at the nearest closing tag, and an
 * [icode] without one further on is text itself. A reader that looks for tags in the source by itself skips these
 * stretches to see the very tags the tokenizer does.
 */
export function findRawContents(bbcode: string): Array<RawContent>
{
	const contents: Array<RawContent> = [];
	const findClosingTag = createClosingTagFinder(bbcode);
	let nesting: ?{ name: string, open: number, start: number, depth: number } = null;
	let skipUntil = 0;
	for (const match of bbcode.matchAll(TAG_REGEX_GS))
	{
		const [fullTag, slash, tagName] = match;
		const index: number = match.index;
		if (index < skipUntil)
		{
			continue;
		}

		const isOpeningTag: boolean = Boolean(slash) === false;
		const lowerCaseTagName: string = tagName.toLowerCase();
		if (nesting !== null)
		{
			if (lowerCaseTagName === nesting.name)
			{
				nesting.depth += isOpeningTag ? 1 : -1;
				if (nesting.depth === 0)
				{
					contents.push({ open: nesting.open, start: nesting.start, end: index, close: index + fullTag.length });
					nesting = null;
				}
			}

			continue;
		}

		const start: number = index + fullTag.length;
		if (isOpeningTag && NESTING_RAW_TAGS.has(lowerCaseTagName))
		{
			nesting = { name: lowerCaseTagName, open: index, start, depth: 1 };
		}
		else if (isOpeningTag && NON_NESTING_RAW_TAGS.has(lowerCaseTagName))
		{
			const closingTag: ?ClosingTagMatch = findClosingTag(lowerCaseTagName, start);
			if (closingTag)
			{
				skipUntil = closingTag.index + closingTag[0].length;
				contents.push({ open: index, start, end: closingTag.index, close: skipUntil });
			}
		}
	}

	if (nesting !== null)
	{
		contents.push({ open: nesting.open, start: nesting.start, end: bbcode.length, close: null });
	}

	return contents;
}

const isLinebreak = (symbol: string): boolean => {
	return [LF, CRLF, CR, LINE_SEPARATOR, PARAGRAPH_SEPARATOR].includes(symbol);
};

const isTab = (symbol: string): boolean => {
	return symbol === TAB;
};

export class BBCodeTokenizer
{
	static trimQuotes(value: string): string
	{
		const source = String(value);
		if (WRAPPING_QUOTES_REGEX.test(source))
		{
			return source.slice(1, -1);
		}

		return value;
	}

	static toLowerCase(value: string): string
	{
		if (Type.isStringFilled(value))
		{
			return value.toLowerCase();
		}

		return value;
	}

	tokenize(bbcode: string): Array<BBCodeToken>
	{
		const tokens: Array<BBCodeToken> = [];
		const rawContents: Array<RawContent> = findRawContents(bbcode);
		let rawContentIndex = 0;
		let lastIndex = 0;

		bbcode.replaceAll(
			TAG_REGEX_GS,
			(fullTag: string, slash: ?string, tagName: string, attrs: ?string, index: number) => {
				// The match is inside a raw content that is already tokenized.
				if (index < lastIndex)
				{
					return;
				}

				tokens.push(...this.parseText(bbcode.slice(lastIndex, index)));

				const isOpeningTag: boolean = Boolean(slash) === false;
				const lowerCaseTagName: string = BBCodeTokenizer.toLowerCase(tagName);
				const rawContent: ?RawContent = rawContents[rawContentIndex];
				if (rawContent?.open === index)
				{
					rawContentIndex++;
					tokens.push(
						this.createOpenTagToken(lowerCaseTagName, attrs),
						...this.parseText(bbcode.slice(rawContent.start, rawContent.end)),
					);

					if (rawContent.close === null)
					{
						lastIndex = bbcode.length;

						return;
					}

					tokens.push({ type: 'CLOSE_TAG', name: lowerCaseTagName });
					lastIndex = rawContent.close;

					return;
				}

				if (isOpeningTag && NON_NESTING_RAW_TAGS.has(lowerCaseTagName))
				{
					// not closed further on: see NON_NESTING_RAW_TAGS
					tokens.push(...this.parseText(fullTag));
				}
				else if (isOpeningTag)
				{
					tokens.push(this.createOpenTagToken(lowerCaseTagName, attrs));
				}
				else
				{
					tokens.push({ type: 'CLOSE_TAG', name: lowerCaseTagName });
				}

				lastIndex = index + fullTag.length;
			},
		);

		if (lastIndex < bbcode.length)
		{
			const remainingText = bbcode.slice(lastIndex);
			tokens.push(...this.parseText(remainingText));
		}

		BBCodeTokenizer.markUnclosed(tokens);

		return tokens;
	}

	/** An opening tag, which markUnclosed tells to be closed or not once all the closing tags are known. */
	createOpenTagToken(lowerCaseTagName: string, attrs: ?string): BBCodeOpenTagToken
	{
		const attributes = this.parseAttributes(attrs);

		return {
			type: 'OPEN_TAG',
			name: lowerCaseTagName,
			value: attributes.value,
			attributes: Object.fromEntries(attributes.attributes),
			unclosed: true,
		};
	}

	/**
	 * Marks as unclosed the opening tags without a closing tag of the same name further on.
	 * Only the tokenized closing tags count, not those inside the raw content of a tag.
	 */
	static markUnclosed(tokens: Array<BBCodeToken>): void
	{
		const closedNames: Set<string> = new Set();
		for (let i = tokens.length - 1; i >= 0; i--)
		{
			const token: BBCodeToken = tokens[i];
			if (token.type === 'CLOSE_TAG')
			{
				closedNames.add(token.name);
			}
			else if (token.type === 'OPEN_TAG')
			{
				token.unclosed = !closedNames.has(token.name);
			}
		}
	}

	parseText(text: string): Array<BBCodeToken>
	{
		const tokens: Array<BBCodeToken> = [];

		if (Type.isStringFilled(text))
		{
			const regex = /\\r\\n|\\n|\\t|\\.|.|\r\n|[\n\r\u2028\u2029]|\t/g;
			const matches = [...text.matchAll(regex)];

			let textBuffer = '';

			for (const match of matches)
			{
				const char = match[0];

				if (isLinebreak(char))
				{
					if (textBuffer)
					{
						tokens.push({
							type: 'TEXT',
							content: textBuffer,
						});

						textBuffer = '';
					}

					tokens.push({
						type: 'LINEBREAK',
					});
				}
				else if (isTab(char))
				{
					if (textBuffer)
					{
						tokens.push({
							type: 'TEXT',
							content: textBuffer,
						});

						textBuffer = '';
					}

					tokens.push({
						type: 'TAB',
					});
				}
				else
				{
					textBuffer += char;
				}
			}

			if (textBuffer)
			{
				tokens.push({
					type: 'TEXT',
					content: textBuffer,
				});
			}
		}

		return tokens;
	}

	parseAttributes(sourceAttributes: string): { value: ?string, attributes: Array<[string, string]> }
	{
		const result: {value: string, attributes: Array<Array<string, string>>} = { value: '', attributes: [] };

		if (Type.isStringFilled(sourceAttributes))
		{
			if (sourceAttributes.startsWith('='))
			{
				result.value = BBCodeTokenizer.trimQuotes(
					sourceAttributes.slice(1),
				);

				return result;
			}

			const trimmedAttributes: string = sourceAttributes.trim();
			const quotedAttributes: ?Array<[string, string]> = BBCodeTokenizer.parseQuotedAttributes(trimmedAttributes);
			if (quotedAttributes !== null)
			{
				result.attributes = quotedAttributes;

				return result;
			}

			return trimmedAttributes
				.split(' ')
				.filter(Boolean)
				.reduce((acc: typeof result, item: string) => {
					acc.attributes.push(BBCodeTokenizer.parseAttribute(item));

					return acc;
				}, result);
		}

		return result;
	}

	static parseAttribute(item: string): [string, string]
	{
		const separatorIndex: number = item.indexOf('=');
		const key: string = separatorIndex === -1 ? item : item.slice(0, separatorIndex);
		const value: string = separatorIndex === -1 ? '' : item.slice(separatorIndex + 1);

		return [
			BBCodeTokenizer.toLowerCase(key),
			BBCodeTokenizer.trimQuotes(value),
		];
	}

	/**
	 * Reads the attributes separated by spaces, where a value in quotes, as in alt="a b", runs to the paired quote
	 * and may hold spaces. A value with a quote that is not closed is read up to the next space, as before.
	 * Returns null when there is no quoted value, so that the attributes are read the old way.
	 */
	static parseQuotedAttributes(source: string): ?Array<[string, string]>
	{
		if (!source.includes('="') && !source.includes("='"))
		{
			return null;
		}

		const attributes: Array<[string, string]> = [];
		let index = 0;
		while (index < source.length)
		{
			if (source[index] === ' ')
			{
				index++;

				continue;
			}

			const rest: string = source.slice(index);
			const quotedStart: ?Array<string> = rest.match(QUOTED_ATTRIBUTE_START_REGEX);
			if (quotedStart)
			{
				const [start: string, key: string, quote: string] = quotedStart;
				const valueEnd: number = rest.indexOf(quote, start.length);
				if (valueEnd !== -1)
				{
					attributes.push([
						BBCodeTokenizer.toLowerCase(key),
						rest.slice(start.length, valueEnd).replaceAll(QUOTE_ENTITY, '"'),
					]);
					index += valueEnd + 1;

					continue;
				}
			}

			const spaceIndex: number = rest.indexOf(' ');
			const item: string = spaceIndex === -1 ? rest : rest.slice(0, spaceIndex);
			attributes.push(BBCodeTokenizer.parseAttribute(item));
			index += item.length;
		}

		return attributes;
	}
}
