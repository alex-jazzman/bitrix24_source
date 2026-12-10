import { namedEntities } from '../../const/entities';
import { unicodeCaseFolding } from '../../const/case-folding';

export const asciiPunctuation = /^[!"#$%&'()*+,./:;<=>?@[\\\]^_`{|}~-]$/;

export function decodeEntity(value: string): string
{
	if (value[1] !== '#')
	{
		const name = value.slice(1, -1);

		return Object.hasOwn(namedEntities, name) ? namedEntities[name] : value;
	}

	const hexadecimal = value[2]?.toLowerCase() === 'x';
	const number = Number.parseInt(value.slice(hexadecimal ? 3 : 2, -1), hexadecimal ? 16 : 10);

	return number === 0 || number > 0x10FFFF || (number >= 0xD800 && number <= 0xDFFF)
		? '\uFFFD'
		: String.fromCodePoint(number);
}

const backslashEscape = /\\[!"#$%&'()*+,./:;<=>?@[\\\]^_`{|}~-]/;
const characterEntity = /&(?:#[Xx][\dA-Fa-f]{1,6}|#\d{1,7}|[A-Za-z][\dA-Za-z]{1,31});/;
const escapeOrEntity = new RegExp(`${backslashEscape.source}|${characterEntity.source}`, 'g');
const everyEntity = new RegExp(characterEntity.source, 'g');

export function decodeString(value: string): string
{
	return value.replaceAll(escapeOrEntity, (match) => {
		return match[0] === '\\' ? match.slice(1) : decodeEntity(match);
	});
}

// an autolink resolves entities but leaves a backslash as an ordinary character of the address
export function decodeEntities(value: string): string
{
	return value.replaceAll(everyEntity, (match) => decodeEntity(match));
}

// the specification counts a link label in characters, and a surrogate pair is one of them
export function exceedsLabelLength(label: string): boolean
{
	return label.length > 999 && [...label].length > 999;
}

export function normalizeReference(label: string): string
{
	return Array.from(label.replaceAll(/[\p{Zs}\t\n\r\f]+/gu, ' ').replaceAll(/^ | $/g, ''), (character) => {
		return unicodeCaseFolding[character.codePointAt(0) ?? 0] ?? character.toLowerCase();
	}).join('');
}

export type ScannedString = { value: string; end: number };

// a destination is scanned once per closing bracket, so its own nesting is bounded the way the reference does it
const maxDestinationNesting = 32;

function isEscapedPunctuation(text: string, cursor: number): boolean
{
	return text[cursor] === '\\' && asciiPunctuation.test(text[cursor + 1] ?? '');
}

function isDestinationBoundary(character: string, nesting: number): boolean
{
	const code = character.codePointAt(0) ?? 0;

	return code <= 32 || code === 127 || (character === ')' && nesting === 0);
}

export function scanDestination(text: string, start: number): ScannedString | null
{
	if (text[start] === '<')
	{
		return scanAngleDestination(text, start);
	}

	let cursor = start;
	let nesting = 0;
	while (cursor < text.length)
	{
		const character = text[cursor];
		if (isEscapedPunctuation(text, cursor))
		{
			cursor += 2;
			continue;
		}

		if (isDestinationBoundary(character, nesting))
		{
			break;
		}

		if (character === '(')
		{
			nesting++;
			if (nesting > maxDestinationNesting)
			{
				return null;
			}
		}

		if (character === ')')
		{
			nesting--;
		}
		cursor++;
	}

	return nesting === 0 && cursor > start
		? { value: decodeString(text.slice(start, cursor)), end: cursor }
		: null;
}

function scanAngleDestination(text: string, start: number): ScannedString | null
{
	let cursor = start + 1;
	while (cursor < text.length)
	{
		if (text[cursor] === '>')
		{
			return { value: decodeString(text.slice(start + 1, cursor)), end: cursor + 1 };
		}

		if (text[cursor] === '<' || text[cursor] === '\n')
		{
			return null;
		}
		cursor += text[cursor] === '\\' && asciiPunctuation.test(text[cursor + 1] ?? '') ? 2 : 1;
	}

	return null;
}

export function scanTitle(text: string, start: number): ScannedString | null
{
	const opening = text[start];
	if (opening !== '"' && opening !== "'" && opening !== '(')
	{
		return null;
	}
	const closing = opening === '(' ? ')' : opening;
	const blankLine = /[\t ]*\n/y;
	let cursor = start + 1;
	while (cursor < text.length)
	{
		if (text[cursor] === closing)
		{
			return { value: decodeString(text.slice(start + 1, cursor)), end: cursor + 1 };
		}

		if (opening === '(' && text[cursor] === '(')
		{
			return null;
		}

		blankLine.lastIndex = cursor + 1;
		if (text[cursor] === '\n' && blankLine.test(text))
		{
			return null;
		}
		cursor += isEscapedPunctuation(text, cursor) ? 2 : 1;
	}

	return null;
}
