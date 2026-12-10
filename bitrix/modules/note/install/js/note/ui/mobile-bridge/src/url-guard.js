import { Type } from 'main.core';

const SCHEME_SEPARATOR = '://';
const ALLOWED_SCHEMES = Object.freeze(['http', 'https']);
const DEFAULT_PORTS = Object.freeze({ http: '80', https: '443' });
const AUTHORITY_END = Object.freeze(['/', '?', '#']);

function hasControlCharacter(value: string): boolean
{
	for (let index = 0; index < value.length; index++)
	{
		const code = value.codePointAt(index);
		if (code < 0x20 || code === 0x7F)
		{
			return true;
		}
	}

	return false;
}

function hasNonAsciiCharacter(value: string): boolean
{
	for (let index = 0; index < value.length; index++)
	{
		if (value.codePointAt(index) > 0x7F)
		{
			return true;
		}
	}

	return false;
}

function readAuthority(probe: string, schemeSeparatorAt: number): string
{
	const rest = probe.slice(schemeSeparatorAt + SCHEME_SEPARATOR.length);
	const ends = AUTHORITY_END
		.map((character: string) => rest.indexOf(character))
		.filter((position: number) => position >= 0)
	;

	return ends.length > 0 ? rest.slice(0, Math.min(...ends)) : rest;
}

function splitAuthority(authority: string): { host: string, port: string }
{
	// Everything before the last '@' is who is knocking, not where: a host read together with it
	// would let 'https://portal@evil.example/' pass for the portal.
	const hostAndPort = authority.slice(authority.lastIndexOf('@') + 1).toLowerCase();
	// An IPv6 literal carries colons of its own, so a port is only what stands after the brackets.
	const portAt = hostAndPort.lastIndexOf(':');
	const hasPort = portAt > hostAndPort.lastIndexOf(']');
	const port = hasPort ? hostAndPort.slice(portAt + 1) : '';

	return hasPort && /^\d*$/.test(port)
		? { host: hostAndPort.slice(0, portAt), port }
		: { host: hostAndPort, port: '' }
	;
}

function readPortalAuthority(): { host: string, port: string, scheme: string }
{
	const location = globalThis.window?.location ?? null;

	return {
		host: (location?.hostname ?? '').toLowerCase(),
		port: location?.port ?? '',
		scheme: (location?.protocol ?? '').replace(':', '').toLowerCase(),
	};
}

/**
 * An address without a port stands on the default port of its own scheme, so `http://portal/` and an
 * `https` portal are two different places. Where the scheme of the portal is unknown the comparison
 * stays as loose as it was.
 */
function samePlace(scheme: string, port: string, portal: { port: string, scheme: string }): boolean
{
	if (portal.scheme === '')
	{
		return port === '' || port === portal.port;
	}

	const own = port === '' ? (DEFAULT_PORTS[scheme] ?? '') : port;
	const theirs = portal.port === '' ? (DEFAULT_PORTS[portal.scheme] ?? '') : portal.port;

	return own === theirs;
}

/**
 * The rule is built before the address is parsed: a parser is the source of the ways around it.
 *
 * @param raw address as it came from the document or from the shell.
 * @param options.allowAbsoluteExternal true only for link opening — the registry of the app decides
 *        what to do with an outside address, and a link of a document must stay openable.
 */
export function isPortalUrl(raw: string, { allowAbsoluteExternal = false }: {
	allowAbsoluteExternal?: boolean,
} = {}): boolean
{
	if (!Type.isStringFilled(raw) || hasControlCharacter(raw))
	{
		return false;
	}

	const probe = raw.trimStart().replaceAll('\\', '/');

	if (probe.startsWith('//'))
	{
		return false;
	}

	if (probe.startsWith('/'))
	{
		return true;
	}

	const schemeSeparatorAt = probe.indexOf(SCHEME_SEPARATOR);
	if (schemeSeparatorAt < 0)
	{
		return false;
	}

	const scheme = probe.slice(0, schemeSeparatorAt).toLowerCase();
	if (!ALLOWED_SCHEMES.includes(scheme))
	{
		return false;
	}

	const { host, port } = splitAuthority(readAuthority(probe, schemeSeparatorAt));
	if (hasNonAsciiCharacter(host))
	{
		return false;
	}

	const portal = readPortalAuthority();
	if (host === portal.host && samePlace(scheme, port, portal))
	{
		return true;
	}

	return allowAbsoluteExternal;
}
