import { Type } from 'main.core';
import { encodeTagValue, isAllowedUrl } from 'ui.bbcode.parser';
import { LinkParser, type LinkToken } from 'ui.link-parser';

import { type Brackets, endsWithMark, escapeDestination, escapeText } from '../../lib/escape/escape';

/**
 * Text escaped for the paste side. `openAddress` is the tail of the text that the paste reads as a bare address
 * running on into whatever follows the text: its first `length` characters are the address itself.
 */
export type OpenAddress = { text: string; length: number };
export type LinkableText = { text: string; openAddress: OpenAddress | null };

// Autolinks of CommonMark; a pipe would split a table cell and an ampersand could start a reference.
const uriAutolink = /^[A-Za-z][\d+.A-Za-z-]{1,31}:[^\s&<>\\|]*$/;
const domainLabel = String.raw`[\dA-Za-z](?:[\dA-Za-z-]{0,61}[\dA-Za-z])?`;
const emailAutolink = new RegExp(`^[\\w!#$'*+./=?^\`{}~-]+@${domainLabel}(?:\\.${domainLabel})*$`);

// A cheap check before tokenizing: an address the paste or the editor would link.
const linkedAddress = /@|www\.|:\/\//i;
const addressStart = /https?:\/\/|www\./gi;

const linkParser = new LinkParser();
// Schemes the converters link since 2026-10-12: a bare address of one of them is linked only to itself.
const selfLinkedScheme = /^(?:ftp|bitrix24|skype|callto|magnet):/i;
// The parser ends an address before a control character, yet the author wrote the character into the address.
// eslint-disable-next-line no-control-regex
const controlCharacter = /^[\u0000-\u0008\u000E-\u001F\u007F-\u009F]/;

function join(parts: Iterable<string>): string
{
	return [...parts].join('');
}

// The parser links a bare address after www. or a scheme, and a mail address anywhere around an `@`.
function linkedByParser(value: string): boolean
{
	return /^(?:https?:\/\/|www\.)/i.test(value) || value.includes('@');
}

function rawEnd(text: string, start: number): number
{
	const end = text.slice(start).search(/[\s<]/u);

	return end === -1 ? text.length : start + end;
}

// Past this many characters of punctuation after it an address is given an explicit end rather than measured.
export const followLimit = 64;

// Where the paste stops reading a bare address at `start`, or null when that is further than followLimit.
function nearEnd(text: string, start: number): number | null
{
	const end = rawEnd(text.slice(start, start + followLimit + 1), 0);

	return end > followLimit ? null : start + end;
}

/**
 * Where ui.markdown.parser ends a bare www. or http(s) address that starts the text: it takes everything up to
 * whitespace or '<' as it stands, escapes included, and gives back trailing punctuation, an unmatched ')'
 * and a trailing entity.
 */
export function bareAddressEnd(text: string): number
{
	let cursor = rawEnd(text, 0);
	let balance = 0;
	for (const character of text.slice(0, cursor))
	{
		balance += character === '(' ? 1 : (character === ')' ? -1 : 0);
	}

	while (cursor > 0)
	{
		const last = text[cursor - 1];
		if (/[!"'*,.:?_~]/.test(last))
		{
			cursor--;
		}
		else if (last === ')' && balance < 0)
		{
			cursor--;
			balance++;
		}
		else if (last === ';')
		{
			const entity = /&[\dA-Za-z]+;$/.exec(text.slice(0, cursor))?.[0].length ?? 1;
			cursor -= entity;
		}
		else
		{
			break;
		}
	}

	return cursor;
}

// Whether ui.markdown.parser starts a bare address at `start`, `before` being the character in front of it.
function startsBareAddress(text: string, start: number, before: string): boolean
{
	const prefix = /^(?:https?:\/\/|www\.)/i.exec(text.slice(start, start + 8))?.[0] ?? '';
	const bare = prefix.toLowerCase() === 'www.';
	if (before !== '' && (bare ? !/[\s(*_~]/u.test(before) : /[A-Za-z]/.test(before)))
	{
		return false;
	}
	const domainStart = bare ? start : start + prefix.length;
	if (!/[\dA-Za-z]/.test(text[domainStart] ?? ''))
	{
		return false;
	}
	let domainEnd = domainStart;
	while (domainEnd < text.length && /[\w.\\-]/.test(text[domainEnd]))
	{
		domainEnd++;
	}
	const host = text.slice(domainStart, domainEnd).replace(/\.+$/, '');
	const labels = host.split('.');

	return (!bare || labels.length > 1) && labels.every((label) => /^[\w\\-]+$/.test(label))
		&& !labels.slice(-2).some((label) => label.includes('_'))
	;
}

// The paste counts an autolink as Markdown only when the address holds a character the text would escape.
const escapedInAutolink = /["'*[\\\]_`{|}~]/;

function linkMarkup(label: string, href: string): string
{
	const autolink = (href === label && uriAutolink.test(label))
		|| (href === `mailto:${label}` && emailAutolink.test(label))
	;
	if (autolink && escapedInAutolink.test(label))
	{
		return `<${label}>`;
	}

	return `[${join(escapeText(label, ' '))}](${join(escapeDestination(href))})`;
}

class LinkableWriter
{
	#value: string;
	#escapePunctuation: boolean;
	#brackets: Brackets;
	#closed: boolean;
	#before: string;
	#result = '';
	#openAddress: OpenAddress | null = null;

	constructor(value: string, previousText: string, escapePunctuation: boolean, brackets: Brackets, closed: boolean)
	{
		this.#value = value;
		this.#before = previousText;
		this.#escapePunctuation = escapePunctuation;
		this.#brackets = brackets;
		this.#closed = closed;
	}

	toResult(): LinkableText
	{
		return { text: this.#result, openAddress: this.#openAddress };
	}

	#escape(text: string, before = this.#before): string
	{
		return join(escapeText(text, before, this.#escapePunctuation, this.#brackets));
	}

	#append(source: string, output: string): void
	{
		this.#result += output;
		const open = this.#openAddress;
		this.#openAddress = Type.isNull(open) || /[\s<]/u.test(source)
			? null : { text: open.text + output, length: open.length }
		;
		this.#before = (this.#before + source).slice(-3);
	}

	// A bare address written as it stands, the paste keeping its first `length` characters as the address.
	#appendBare(source: string, length: number, end: number): void
	{
		this.#append(source, source);
		this.#openAddress = nearEnd(this.#value, end) === this.#value.length ? { text: source, length } : null;
	}

	// Whether the paste ends the bare address written as `output` right after it, given the rest of the text.
	#endsBare(output: string, end: number): boolean
	{
		const stop = nearEnd(this.#value, end);
		if (Type.isNull(stop) || (this.#closed && stop === this.#value.length))
		{
			return false;
		}
		const rest = this.#escape(this.#value.slice(end, stop), (this.#before + output).slice(-3));

		return bareAddressEnd(output + rest) === output.length;
	}

	link(token: LinkToken, start: number): boolean
	{
		const text = token.value;
		const href = token.href;
		const end = start + text.length;
		if (
			(selfLinkedScheme.test(href) && href !== text)
			|| controlCharacter.test(this.#value.slice(end, end + 1))
			|| !linkedByParser(text)
		)
		{
			return false;
		}
		const destination = encodeTagValue(href);
		const escaped = this.#escape(text);
		if (!isAllowedUrl(destination))
		{
			this.#append(text, escaped);

			return true;
		}

		if (token.type === 'email' && !escaped.includes('\\') && destination === href)
		{
			// The paste finds the end of a mail address by itself.
			this.#append(text, text);

			return true;
		}

		if (token.type !== 'email' && escaped === text && destination === href && this.#endsBare(text, end))
		{
			this.#appendBare(text, text.length, end);

			return true;
		}
		const markup = linkMarkup(text, destination);
		// A mark right before the label would turn the link into an image.
		if (markup.startsWith('[') && endsWithMark(this.#result))
		{
			this.#result = `${this.#result.slice(0, -1)}\\!`;
		}
		this.#append(text, markup);

		return true;
	}

	// The paste reads a bare address the editor does not link as it stands, escapes included, up to whitespace.
	text(text: string, start: number): void
	{
		let from = 0;
		for (const match of text.matchAll(addressStart))
		{
			const index = match.index;
			const before = index > 0 ? text[index - 1] : this.#before.slice(-1);
			const stop = rawEnd(text, index);
			// An address running on into the next token, or past the end of the text when that must be closed.
			const runsOn = stop === text.length && (start + stop === this.#value.length
				? this.#closed : !/[\s<]/u.test(this.#value[start + stop]));
			if (index < from || !startsBareAddress(text, index, before))
			{
				continue;
			}

			if (runsOn)
			{
				this.#append(text.slice(from, index), this.#escape(text.slice(from, index)));
				const address = text.slice(index, stop);
				const first = address[0];
				const rest = this.#escape(address.slice(1), (this.#before + first).slice(-3));
				this.#append(address, `&#${first.codePointAt(0)};${rest}`);
				from = stop;
				continue;
			}

			const address = text.slice(index, stop);
			const length = bareAddressEnd(address);
			const tail = address.slice(length);
			if (/[&|]/.test(address) || this.#escape(tail, ' ') !== tail)
			{
				continue;
			}
			this.#append(text.slice(from, index), this.#escape(text.slice(from, index)));
			this.#appendBare(address, length, start + stop);
			from = stop;
		}

		if (from < text.length)
		{
			this.#append(text.slice(from), this.#escape(text.slice(from)));
		}
	}
}

/**
 * Escapes text outside links. An address the parser would link is written as the link the editor makes of it,
 * or left bare when the paste reads it back whole; with `closed` no bare address runs on past the text.
 */
export function escapeLinkableText(
	value: string,
	previousText: string,
	escapePunctuation: boolean,
	brackets: Brackets,
	closed = false,
): LinkableText
{
	if (!linkedAddress.test(value))
	{
		return { text: join(escapeText(value, previousText, escapePunctuation, brackets)), openAddress: null };
	}

	const writer = new LinkableWriter(value, previousText, escapePunctuation, brackets, closed);
	for (const token of linkParser.parse(value))
	{
		if (token.type === 'text' || !writer.link(token, token.start))
		{
			writer.text(token.value, token.start);
		}
	}

	return writer.toResult();
}
