export type Autolink = { start: number; end: number; destination: string };

const localCharacter = /[\w+.-]/;
const domainCharacter = /[\w.-]/;
// a backslash is an ordinary character of an extended autolink: it neither escapes nor ends the address
const urlCharacter = /[\w.\\-]/;
const escapableCharacter = /[!-/:-@[-`{-~]/;

function isEscape(text: string, index: number): boolean
{
	return text[index] === '\\' && escapableCharacter.test(text[index + 1] ?? '');
}

function urlEnd(text: string, start: number): number
{
	let cursor = start;
	let balance = 0;
	while (cursor < text.length && !/[\s<]/u.test(text[cursor]))
	{
		if (text[cursor] === '(')
		{
			balance++;
		}

		if (text[cursor] === ')')
		{
			balance--;
		}
		cursor++;
	}

	while (cursor > start)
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
		else
		{
			// the reference trims punctuation, a trailing entity and a closing parenthesis in one loop
			const trimmed = trimEntitySuffix(text, start, cursor);
			if (trimmed === cursor)
			{
				break;
			}
			cursor = trimmed;
		}
	}

	return cursor;
}

// a trailing semicolon goes either with the entity it closes or alone
function trimEntitySuffix(text: string, start: number, end: number): number
{
	if (text[end - 1] !== ';')
	{
		return end;
	}
	let entity = end - 1;
	while (entity > start && /[\dA-Za-z]/.test(text[entity - 1]))
	{
		entity--;
	}

	return entity < end - 1 && text[entity - 1] === '&' ? entity - 1 : end - 1;
}

// a www address needs a dotted domain; behind a scheme the reference accepts a short internal host as well
function validDomain(host: string, allowShort: boolean): boolean
{
	const parts = host.split('.');

	return (allowShort || parts.length > 1) && parts.every((part) => /^[\w\\-]+$/.test(part));
}

// the reference splits the read domain as it stands, so the empty labels of a trailing `...` take part in the
// split and push an underscore out of the two last labels -- such an address stays a link
function underscoredHost(host: string): boolean
{
	return host.split('.').slice(-2).some((part) => part.includes('_'));
}

export class FailedDomain
{
	until: number = 0;

	reject(host: string, trimmed: string, start: number, allowShort: boolean): boolean
	{
		const underscored = underscoredHost(host);
		if (!underscored && validDomain(trimmed, allowShort))
		{
			return false;
		}
		const shortHost = !allowShort && trimmed.split('.').length < 2;
		const lastUnderscore = underscored ? host.lastIndexOf('_') + 1 : 0;
		const lastEmpty = host.lastIndexOf('..') + 2;
		this.until = start + (shortHost ? host.length : Math.max(1, lastEmpty, lastUnderscore));

		return true;
	}
}

// the reference reads an address straight from the inline content of the block, and that content comes to it
// with the trailing whitespace already cut off
export function contentEnd(text: string): number
{
	let cursor = text.length;
	while (cursor > 0 && /[\t\n\v\f\r ]/.test(text[cursor - 1]))
	{
		cursor--;
	}

	return cursor;
}

type UrlOpening = { bare: boolean; domainStart: number };

// Where the host of an address starting at `start` begins, or null when nothing may start one there.
function openUrl(text: string, start: number, failed: FailedDomain): UrlOpening | null
{
	const prefix = /^(?:https?:\/\/|www\.)/i.exec(text.slice(start, start + 8));
	if (!prefix)
	{
		return null;
	}
	const bare = prefix[0].toLowerCase() === 'www.';
	// only a www address demands whitespace or punctuation in front; a scheme just may not continue a word
	if (start > 0 && (bare ? !/[\s(*_~]/u.test(text[start - 1]) : /[A-Za-z]/.test(text[start - 1])))
	{
		return null;
	}
	const domainStart = bare ? start : start + prefix[0].length;

	// the reference opens the host with an ordinary host character: punctuation right behind the scheme ends
	// the address before the domain is read at all
	if (domainStart < failed.until || !/[\dA-Za-z]/.test(text[domainStart] ?? ''))
	{
		return null;
	}

	return { bare, domainStart };
}

export function scanUrl(text: string, start: number, content: number, failed: FailedDomain): Autolink | null
{
	const opening = openUrl(text, start, failed);
	if (!opening)
	{
		return null;
	}
	const { bare, domainStart } = opening;
	let domainEnd = domainStart;
	while (domainEnd < text.length && urlCharacter.test(text[domainEnd]))
	{
		domainEnd++;
	}

	// the character left outside the domain the reference classifies is the last one of the whole inline content:
	// there it is read as an ordinary character, and a single trailing underscore leaves the address a link
	const hostEnd = Math.min(domainEnd, content - 1);
	// the shape of the labels is checked without the trailing punctuation of the address itself
	let trimmedEnd = domainEnd === content && text[domainEnd - 1] === '_' ? domainEnd - 1 : domainEnd;
	while (trimmedEnd > domainStart && text[trimmedEnd - 1] === '.')
	{
		trimmedEnd--;
	}

	const host = text.slice(domainStart, hostEnd);
	if (failed.reject(host, text.slice(domainStart, trimmedEnd), domainStart, !bare))
	{
		return null;
	}
	const finish = urlEnd(text, start);
	const value = text.slice(start, finish);

	return { start, end: finish, destination: domainStart === start ? `http://${value}` : value };
}

function validEmailDomain(domain: string): boolean
{
	return domain.includes('.') && /[\dA-Za-z]$/.test(domain)
		&& domain.split('.').every((part) => part.length > 0);
}

function emailDomainEnd(text: string, start: number, end: number): number
{
	let cursor = start;
	while (cursor < end && domainCharacter.test(text[cursor]))
	{
		cursor++;
	}

	while (cursor > start && text[cursor - 1] === '.')
	{
		cursor--;
	}

	return cursor;
}

function scanEmail(text: string, start: number, end: number): { link: Autolink | null; next: number }
{
	const protocol = /^(?:mailto:|xmpp:)/i.exec(text.slice(start, start + 7))?.[0] ?? '';
	const localStart = start + protocol.length;
	let cursor = localStart;
	while (cursor < end && localCharacter.test(text[cursor]))
	{
		cursor++;
	}

	if (cursor === localStart || text[cursor] !== '@')
	{
		return { link: null, next: Math.max(start + 1, cursor) };
	}
	const domainStart = ++cursor;
	cursor = emailDomainEnd(text, domainStart, end);
	if (text[cursor] === '@' || !validEmailDomain(text.slice(domainStart, cursor)))
	{
		// the local part of this attempt can never succeed, but an address may still start past the `@`
		return { link: null, next: domainStart };
	}

	if (protocol.toLowerCase() === 'xmpp:' && text[cursor] === '/')
	{
		cursor++;
		while (cursor < end && /[\d.@A-Za-z]/.test(text[cursor]))
		{
			cursor++;
		}
	}
	const value = text.slice(start, cursor);

	return { link: { start, end: cursor, destination: protocol ? value : `mailto:${value}` }, next: cursor };
}

export function scanEmails(text: string, start: number, end: number): Autolink[]
{
	const links: Autolink[] = [];
	let cursor = start;
	let failedEmailEnd = start;
	while (cursor < end)
	{
		if (isEscape(text, cursor))
		{
			cursor += 2;
			continue;
		}

		if (cursor >= failedEmailEnd && localCharacter.test(text[cursor]))
		{
			const email = scanEmail(text, cursor, end);
			if (email.link)
			{
				links.push(email.link);
				cursor = email.next;
				continue;
			}
			failedEmailEnd = email.next;
		}
		cursor++;
	}

	return links;
}
