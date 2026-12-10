import { Type } from 'main.core';
import { indentation } from './line';

export type ListMarker = {
	ordered: boolean,
	start: number | null,
	marker: string,
	indent: number,
	contentOffset: number,
	padding: number,
};

export function listMarker(text: string, base: number = 0): ListMarker | null
{
	if (!startsBlock(text, '*+-0123456789'))
	{
		return null;
	}
	const match = /^( {0,3})([*+-]|\d{1,9}[).])(?=[\t ]|$)/.exec(text);
	if (!match)
	{
		return null;
	}
	const marker = match[2];
	const ordered = marker.length > 1;
	let end = match[0].length;
	let column = base + end;
	while (text[end] === ' ' || text[end] === '\t')
	{
		column += text[end] === '\t' ? 4 - (column % 4) : 1;
		end++;
	}
	const spaces = column - base - match[0].length;
	const padding = spaces > 0 && spaces <= 4 && end < text.length ? spaces : 1;

	return {
		ordered,
		start: ordered ? Number.parseInt(marker, 10) : null,
		marker: ordered ? marker[marker.length - 1] : marker,
		indent: match[1].length,
		contentOffset: match[0].length,
		padding,
	};
}

export function thematicBreak(text: string): boolean
{
	if (!startsBlock(text, '*-_'))
	{
		return false;
	}

	return /^ {0,3}(?:\*[\t ]*){3,}$/.test(text)
		|| /^ {0,3}(?:-[\t ]*){3,}$/.test(text)
		|| /^ {0,3}(?:_[\t ]*){3,}$/.test(text);
}

export function fence(text: string): RegExpExecArray | null
{
	if (!startsBlock(text, '`~'))
	{
		return null;
	}
	// a dot skips U+2028 and U+2029; the text is a single line, so any character but a newline is the info string
	const match = /^ {0,3}(`{3,}|~{3,})([^\n\r]*)$/.exec(text);

	return match && !(match[1][0] === '`' && match[2].includes('`')) ? match : null;
}

const BLOCK_TAGS = new Set(('address article aside base basefont blockquote body caption center col colgroup dd '
	+ 'details dialog dir div dl dt fieldset figcaption figure footer form frame frameset h1 h2 h3 h4 h5 h6 '
	+ 'head header hr html iframe legend li link main menu menuitem nav noframes ol optgroup option p param '
	+ 'search section summary table tbody td tfoot th thead title tr track ul').split(' '));

export function htmlBlockType(text: string): number
{
	if (!startsBlock(text, '<'))
	{
		return 0;
	}
	const value = text.replace(/^ {0,3}/, '');
	if (/^<(script|pre|style|textarea)(?=[\s>]|$)/i.test(value))
	{
		return 1;
	}

	if (value.startsWith('<!--'))
	{
		return 2;
	}

	if (value.startsWith('<?'))
	{
		return 3;
	}

	if (/^<![A-Z]/.test(value))
	{
		return 4;
	}

	if (value.startsWith('<![CDATA['))
	{
		return 5;
	}
	const tag = /^<\/?([A-Za-z][\dA-Za-z-]*)(?=[\s/>]|$)/.exec(value);
	if (tag && BLOCK_TAGS.has(tag[1].toLowerCase()))
	{
		return 6;
	}

	if (/^<\/[A-Za-z][\dA-Za-z-]*[\t ]*>[\t ]*$/.test(value))
	{
		return 7;
	}

	if (completeOpenTag(value))
	{
		return 7;
	}

	return 0;
}

// sticky patterns of an open tag: lastIndex is assigned right before every use, so no state leaks
const whitespacePattern = /[\t ]+/y;
const closingPattern = /\/?>[\t ]*$/y;
const attributePattern = /[:A-Z_a-z][\w.:-]*/y;
const assignmentPattern = /[\t ]*=[\t ]*/y;
const unquotedValuePattern = /[^\s"'<=>`]+/y;

function completeOpenTag(value: string): boolean
{
	const name = /^<[A-Za-z][\dA-Za-z-]*/.exec(value);
	if (!name)
	{
		return false;
	}
	let position = name[0].length;
	while (position < value.length)
	{
		whitespacePattern.lastIndex = position;
		const whitespace = whitespacePattern.exec(value);
		if (whitespace)
		{
			position += whitespace[0].length;
		}

		closingPattern.lastIndex = position;
		if (closingPattern.test(value))
		{
			return true;
		}

		if (!whitespace)
		{
			return false;
		}
		attributePattern.lastIndex = position;
		const attribute = attributePattern.exec(value);
		if (!attribute)
		{
			return false;
		}
		position += attribute[0].length;
		assignmentPattern.lastIndex = position;
		const assignment = assignmentPattern.exec(value);
		if (assignment)
		{
			position += assignment[0].length;
			const end = attributeValueEnd(value, position);
			if (Type.isNull(end))
			{
				return false;
			}
			position = end;
		}
	}

	return false;
}

// a lazy continuation line is measured against a container, where nothing shields a block start
export function opensBlock(text: string): boolean
{
	if (!startsBlock(text, '>#*+-_`~<0123456789') || indentation(text) >= 4)
	{
		return false;
	}

	if (/^ {0,3}>/.test(text)
		|| /^ {0,3}#{1,6}(?:[\t ]|$)/.test(text)
		|| thematicBreak(text)
		|| !Type.isNull(fence(text)))
	{
		return true;
	}

	return htmlBlockType(text) > 0 || !Type.isNull(listMarker(text));
}

export function interruptsParagraph(text: string): boolean
{
	if (!opensBlock(text))
	{
		return false;
	}
	const htmlType = htmlBlockType(text);
	if (htmlType > 0)
	{
		return htmlType < 7;
	}
	const marker = listMarker(text);

	return Type.isNull(marker) || ((!marker.ordered || marker.start === 1)
		&& text.slice(marker.contentOffset).trim().length > 0);
}

function startsBlock(text: string, markers: string): boolean
{
	let offset = 0;
	while (offset < 3 && text[offset] === ' ')
	{
		offset++;
	}

	return offset < text.length && markers.includes(text[offset]);
}

function attributeValueEnd(value: string, position: number): number | null
{
	const quote = value[position];
	if (quote === '"' || quote === "'")
	{
		const end = value.indexOf(quote, position + 1);

		return end < 0 ? null : end + 1;
	}
	unquotedValuePattern.lastIndex = position;
	const unquoted = unquotedValuePattern.exec(value);

	return unquoted ? position + unquoted[0].length : null;
}
