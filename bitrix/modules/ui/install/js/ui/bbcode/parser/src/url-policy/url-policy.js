import { Type } from 'main.core';

// Address policy shared by text format converters: one set of schemes, and two levels of banned characters.

// eslint-disable-next-line no-control-regex
const UNESCAPABLE_ANYWHERE = /[\u0000-\u001F\u007F-\u009F\\]/u;
const UNESCAPABLE_IN_A_TAG_VALUE = /["'<>\s]/u;
// A renderer writes the value into an href as it stands, and a browser decodes the reference there: '/&#47;x' leads
// to another host. A named reference without the semicolon decodes to nothing an address depends on.
const CHARACTER_REFERENCE = /&(?:#|[a-z][\da-z]*;)/i;
// A bracket is allowed as it stands, yet it closes the tag around it and its text entity starts a fragment.
const ESCAPED_IN_A_TAG_VALUE = /["'<>\s[\]]/gu;
const SCHEME = /^([a-z][\d+.a-z-]*):/i;
const MAILTO = /^mailto:([^?]+)(?:\?(\S*))?$/i;
const SINGLE_RECIPIENT = /^[^,@]+@[^,@]+$/;
const RECIPIENT_FIELDS = new Set(['to', 'cc', 'bcc']);
const WEB_AUTHORITY = /^https?:\/\/[^#/?]+/i;
const ROOT_RELATIVE = /^\/(?!\/)/;
// A link of these schemes names a host after '//': without one an application reads the rest its own way.
const HOST_SCHEMES: Set<string> = new Set(['ftp', 'bitrix24']);
// The one list of link schemes: what the converters link, the parser links and the editor imports and shows.
const LINK_SCHEMES: Set<string> = new Set([
	'http', 'https', 'mailto', 'tel', 'sms', ...HOST_SCHEMES, 'skype', 'callto', 'magnet',
]);
const HOST_AFTER_SLASHES = /^\/\/[^#/?]/;

function isWebAddress(value: string): boolean
{
	if (!WEB_AUTHORITY.test(value))
	{
		return false;
	}

	try
	{
		return new URL(value).hostname.length > 0;
	}
	catch
	{
		return false;
	}
}

function decode(value: string): string | null
{
	try
	{
		return decodeURIComponent(value);
	}
	catch
	{
		return null;
	}
}

// The mail client decodes the address and the field names before it reads the recipients out of them.
function isSingleRecipientMail(value: string): boolean
{
	const [, address, query] = MAILTO.exec(value) ?? [];
	if (Type.isUndefined(address) || !SINGLE_RECIPIENT.test(decode(address) ?? ''))
	{
		return false;
	}

	return (query ?? '').split('&').every((field) => {
		const name = decode(field.split('=')[0]);

		return !Type.isNull(name) && !RECIPIENT_FIELDS.has(name.toLowerCase());
	});
}

function hasTail(value: string, scheme: string): boolean
{
	return value.length > scheme.length + 1;
}

/**
 * The scheme of the address, lowercased, when the address starts with one.
 */
export function getScheme(value: string): string | null
{
	return SCHEME.exec(value)?.[1]?.toLowerCase() ?? null;
}

export function isLinkScheme(scheme: string): boolean
{
	return LINK_SCHEMES.has(scheme);
}

/**
 * The address starts with a scheme of a link and has something after it, after '//' when the scheme takes one.
 * A scheme of a host link needs '//' and a host after it.
 */
export function hasLinkScheme(value: string): boolean
{
	const scheme = getScheme(value);
	if (Type.isNull(scheme) || !isLinkScheme(scheme))
	{
		return false;
	}

	const tail = value.slice(scheme.length + 1);
	if (HOST_SCHEMES.has(scheme))
	{
		return HOST_AFTER_SLASHES.test(tail);
	}

	return (tail.startsWith('//') ? tail.slice(2) : tail).length > 0;
}

// Neither the import of the editor nor the html formatter keeps a link to an anchor.
function isAllowedScheme(value: string, image: boolean): boolean
{
	const scheme = getScheme(value);
	if (Type.isNull(scheme))
	{
		return ROOT_RELATIVE.test(value);
	}

	if (scheme === 'http' || scheme === 'https')
	{
		return isWebAddress(value);
	}

	if (image)
	{
		return (scheme === 'ftp' || scheme === 'blob') && hasTail(value, scheme);
	}

	// With several recipients the mail client may write to an address the reader did not see.
	if (scheme === 'mailto')
	{
		return isSingleRecipientMail(value);
	}

	return hasLinkScheme(value);
}

/**
 * The address is allowed as the destination of a format that escapes its own punctuation, a Markdown
 * link among them.
 */
export function isAllowedDestination(value: string, image: boolean = false): boolean
{
	return value.length > 0 && !UNESCAPABLE_ANYWHERE.test(value) && isAllowedScheme(value, image);
}

/**
 * The address is allowed as the value of a tag, where nothing is escaped: a quote, an angle bracket
 * and a space reach whatever builds an href out of the value as they stand.
 */
export function isAllowedUrl(value: string, image: boolean = false): boolean
{
	return !UNESCAPABLE_IN_A_TAG_VALUE.test(value)
		&& !CHARACTER_REFERENCE.test(value)
		&& isAllowedDestination(value, image);
}

/**
 * Percent-escapes what the value of a tag cannot hold, so an address allowed as a destination becomes one allowed
 * as a tag value and a browser still reads it as the same address. A control character stays for the policy to refuse:
 * a browser drops a tab or a line break from an address, and its escape would not.
 */
export function encodeTagValue(value: string): string
{
	return value.replaceAll(
		ESCAPED_IN_A_TAG_VALUE,
		(character) => {
			if (UNESCAPABLE_ANYWHERE.test(character))
			{
				return character;
			}

			return character === "'" ? '%27' : encodeURIComponent(character);
		},
	);
}
