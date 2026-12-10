import { Type } from 'main.core';

const whitespace = /[\t\n\r ]/;
const nameStart = /[:A-Z_a-z]/;
const nameCharacter = /[\w.:-]/;
const terminators: readonly [string, string][] = [['<!--', '-->'], ['<?', '?>'], ['<![CDATA[', ']]>']];
// sticky: lastIndex is assigned right before every use, so no state leaks
const declarationStart = /<![A-Z]+[\t\n\r ]/y;

export function scanHtml(text: string, start: number, failed: Set<string>): number | null
{
	if (text.startsWith('<!-->', start))
	{
		return start + 5;
	}

	if (text.startsWith('<!--->', start))
	{
		return start + 6;
	}

	for (const [opening, closing] of terminators)
	{
		if (text.startsWith(opening, start))
		{
			return scanTerminator(text, start + opening.length, closing, failed);
		}
	}

	declarationStart.lastIndex = start;
	if (declarationStart.test(text))
	{
		const end = failed.has('declaration') ? -1 : text.indexOf('>', declarationStart.lastIndex);
		if (end === -1)
		{
			failed.add('declaration');

			return null;
		}

		return end + 1;
	}

	return scanTag(text, start);
}

function scanTerminator(text: string, start: number, closing: string, failed: Set<string>): number | null
{
	if (failed.has(closing))
	{
		return null;
	}
	const end = text.indexOf(closing, start);
	if (end === -1)
	{
		failed.add(closing);

		return null;
	}

	return end + closing.length;
}

function scanTag(text: string, start: number): number | null
{
	let cursor = start + 1;
	const closing = text[cursor] === '/';
	cursor += closing ? 1 : 0;
	if (!/[A-Za-z]/.test(text[cursor] ?? ''))
	{
		return null;
	}

	while (/[\dA-Za-z-]/.test(text[cursor] ?? ''))
	{
		cursor++;
	}

	while (cursor < text.length)
	{
		const beforeWhitespace = cursor;
		cursor = skipWhitespace(text, cursor);

		const end = scanTagEnd(text, cursor, closing);
		if (!Type.isNull(end))
		{
			return end;
		}

		if (closing || cursor === beforeWhitespace || !nameStart.test(text[cursor] ?? ''))
		{
			return null;
		}
		const attributeEnd = scanAttribute(text, cursor);
		if (Type.isNull(attributeEnd))
		{
			return null;
		}
		cursor = attributeEnd;
	}

	return null;
}

function scanTagEnd(text: string, cursor: number, closing: boolean): number | null
{
	if (text[cursor] === '>')
	{
		return cursor + 1;
	}

	return !closing && text[cursor] === '/' && text[cursor + 1] === '>' ? cursor + 2 : null;
}

function skipWhitespace(text: string, start: number): number
{
	let cursor = start;
	while (whitespace.test(text[cursor] ?? ''))
	{
		cursor++;
	}

	return cursor;
}

function scanAttribute(text: string, start: number): number | null
{
	let cursor = start + 1;
	while (nameCharacter.test(text[cursor] ?? ''))
	{
		cursor++;
	}
	const nameEnd = cursor;
	cursor = skipWhitespace(text, cursor);
	if (text[cursor] !== '=')
	{
		return nameEnd;
	}
	cursor = skipWhitespace(text, cursor + 1);
	if (text[cursor] === '"' || text[cursor] === "'")
	{
		const end = text.indexOf(text[cursor], cursor + 1);

		return end === -1 ? null : end + 1;
	}
	const valueStart = cursor;
	while (cursor < text.length && !/[\t\n\r "'<=>`]/.test(text[cursor]))
	{
		cursor++;
	}

	return cursor === valueStart ? null : cursor;
}
