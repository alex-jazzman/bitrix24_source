import { type HostFragment } from '../host/host-fragment';
import { HOST_POLICY, HostReader } from '../host/host-reader';
import { linkToken } from '../link-token';
import { CharClass } from '../scanner/char-class';
import { type ScanCursor } from '../scanner/scan-cursor';
import { NONE, type MatchOutcome } from '../types';
import { type SchemeHandler } from './scheme-handler';
import { UrlTailReader } from './url-tail-reader';

const AT_CODE: number = 0x40;
const COLON: number = 0x3A;
const DOT: number = 0x2E;
const OPEN_BRACKET: number = 0x5B;
const CLOSE_BRACKET: number = 0x5D;
const HYPHEN: number = 0x2D;
const COMPRESSION: string = '::';
const IPV6_GROUPS: number = 8;
const IPV6_GROUP_LENGTH: number = 4;
const IPV4_OCTETS: number = 4;
const IPV4_OCTET_MAX: number = 255;
const IPV4_OCTET: RegExp = /^(?:0|[1-9]\d{0,2})$/;
const AUTHORITY_END: Set<number> = new Set([0x2F, 0x3F, 0x23]); // / ? #

/**
 * `scheme://[userinfo@]host[tail]`. The host is not checked against TLDs: IP addresses, including
 * an IPv6 literal in brackets, and internal hosts are allowed after an explicit scheme.
 */
export class HierarchicalHandler implements SchemeHandler
{
	#hostReader: HostReader = new HostReader();
	#tailReader: UrlTailReader = new UrlTailReader();

	read(cursor: ScanCursor, start: number): MatchOutcome
	{
		this.#skipUserInfo(cursor);
		let host: HostFragment | null = null;
		if (cursor.peek() === OPEN_BRACKET)
		{
			if (!readIpv6Literal(cursor))
			{
				return NONE;
			}
		}
		else
		{
			host = this.#hostReader.read(cursor, HOST_POLICY);
			if (host.labelOverflow || !hasLetterOrDigit(host.value))
			{
				return NONE;
			}
		}

		this.#tailReader.readAll(cursor);
		// Hyphens and underscores at the end of the link stay outside it, as after a path; before a port,
		// a path, a query or an anchor they are a part of the host, as in `http://example.com_/path`.
		if (host !== null && cursor.getCurrentPosition() === host.end)
		{
			cursor.restore(host.endBeforeTrailingMarks);
		}

		return { kind: 'link', token: linkToken(cursor, start, 'url') };
	}

	/**
	 * Userinfo ends at the last `@` of the authority, as a browser reads it: `user:p@ss@host/` has the host `host`.
	 * Without a path, a query or an anchor after the authority a delimiter also ends it, so `https://ok.ru;ivan@mail.ru`
	 * stays a link and an email, while `https://user:p@ss@host` has the host `host`.
	 */
	#skipUserInfo(cursor: ScanCursor): void
	{
		const start = cursor.mark();
		let hostStart = start;
		// The authority ends at `/`, `?`, `#` or a bound, so the scan never runs past the next link with a scheme.
		while (isAuthorityChar(cursor.peek()))
		{
			if (cursor.moveNext() === AT_CODE && cursor.getCurrentPosition() > start + 1)
			{
				hostStart = cursor.getCurrentPosition();
			}
		}

		const next = cursor.peek() as number;
		// An IPv6 literal starts right after the last `@`: `ftp://a@b@[::1]/` has the host `[::1]`.
		const hostEnds = AUTHORITY_END.has(next) || (next === OPEN_BRACKET && cursor.getCurrentPosition() === hostStart);
		if (hostStart > start && hostEnds)
		{
			cursor.restore(hostStart);

			return;
		}

		cursor.restore(start);
		let userInfoEnd = start;
		while (
			(cursor.consumeWhile(isUserInfoChar) || userInfoEnd > start)
			&& cursor.consume(AT_CODE)
		)
		{
			// A later `@` with no host after it, as in `https://ivan@corp.ru@`, stays outside the link.
			if (userInfoEnd === start || isHostStart(cursor.peek()))
			{
				userInfoEnd = cursor.getCurrentPosition();
			}
		}

		cursor.restore(userInfoEnd);
	}
}

function isUserInfoChar(ch?: number): boolean
{
	return CharClass.isUserInfo(ch) && !CharClass.isLinkDelimiter(ch);
}

function isHostStart(ch?: number): boolean
{
	return CharClass.isAsciiAlphaNumeric(ch) || CharClass.isUnicodeLetter(ch) || ch === OPEN_BRACKET;
}

function isAuthorityChar(ch?: number): boolean
{
	return CharClass.isUserInfo(ch) || ch === AT_CODE || CharClass.isUnicodeLetter(ch);
}

/**
 * An IPv6 literal in brackets, as `[::1]` or `[::ffff:192.0.2.1]`. A letter, a digit or `-` glued after
 * the closing bracket, as in `[::1]x`, makes it not a host; `_` and other markup stay outside the link.
 */
function readIpv6Literal(cursor: ScanCursor): boolean
{
	cursor.moveNext();
	const contentStart = cursor.getCurrentPosition();
	while (isIpv6Char(cursor.peek()))
	{
		cursor.moveNext();
	}

	if (!isIpv6Address(cursor.slice(contentStart)) || !cursor.consume(CLOSE_BRACKET))
	{
		return false;
	}

	const ch = cursor.peek();

	return !CharClass.isAsciiAlphaNumeric(ch) && ch !== HYPHEN && !CharClass.isUnicodeLetter(ch);
}

/**
 * IPv6address of RFC 3986: groups of 1 to 4 hex digits, eight in all, or fewer with one `::` in place
 * of at least one group. A dotted IPv4 address may take the place of the last two groups. Zone ids are not read.
 */
function isIpv6Address(address: string): boolean
{
	const gap = address.indexOf(COMPRESSION);
	if (gap === -1)
	{
		return countGroups(address, true) === IPV6_GROUPS;
	}

	// The search from the next character also finds `:::`.
	if (address.includes(COMPRESSION, gap + 1))
	{
		return false;
	}

	const head = countGroups(address.slice(0, gap), false);
	const tail = countGroups(address.slice(gap + COMPRESSION.length), true);

	return head >= 0 && tail >= 0 && head + tail < IPV6_GROUPS;
}

/**
 * Counts colon-separated groups of a literal of hex digits, colons and dots; an IPv4 tail counts as two groups.
 * Returns -1 for an empty or a long group.
 */
function countGroups(part: string, ipv4Tail: boolean): number
{
	if (part === '')
	{
		return 0;
	}

	const groups = part.split(':');
	const last = groups.length - 1;
	const hasIpv4 = ipv4Tail && isIpv4Address(groups[last]);
	const hexGroups = hasIpv4 ? groups.slice(0, last) : groups;
	const valid = hexGroups.every((group) => {
		return group.length > 0 && group.length <= IPV6_GROUP_LENGTH && !group.includes('.');
	});

	return valid ? groups.length + (hasIpv4 ? 1 : 0) : -1;
}

/**
 * Four decimal octets from 0 to 255 without leading zeros, as `192.0.2.1`.
 */
function isIpv4Address(address: string): boolean
{
	const octets = address.split('.');

	return octets.length === IPV4_OCTETS && octets.every((octet) => {
		return IPV4_OCTET.test(octet) && Number(octet) <= IPV4_OCTET_MAX;
	});
}

function isIpv6Char(ch?: number): boolean
{
	return ch === COLON || ch === DOT || isHexDigit(ch);
}

function isHexDigit(ch?: number): boolean
{
	return CharClass.isDigit(ch) || (ch !== undefined && ((ch >= 0x41 && ch <= 0x46) || (ch >= 0x61 && ch <= 0x66)));
}

/**
 * A host of hyphens and underscores alone, as in `http://-`, is not a host.
 */
function hasLetterOrDigit(host: string): boolean
{
	for (let i = 0; i < host.length; i++)
	{
		const ch = host.codePointAt(i);
		if (CharClass.isAsciiAlphaNumeric(ch) || CharClass.isUnicodeLetter(ch))
		{
			return true;
		}
	}

	return false;
}
