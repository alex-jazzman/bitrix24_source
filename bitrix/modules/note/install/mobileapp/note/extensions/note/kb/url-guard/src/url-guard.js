/**
 * @module note/kb/url-guard/src/url-guard
 */
jn.define('note/kb/url-guard/src/url-guard', (require, exports, module) => {
	const { Type } = require('type');

	const SCHEME_SEPARATOR = '://';
	const ALLOWED_SCHEMES = Object.freeze(['http', 'https']);
	const DEFAULT_PORTS = Object.freeze({ http: '80', https: '443' });
	const AUTHORITY_END = Object.freeze(['/', '?', '#']);

	function hasControlCharacter(value)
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

	function hasNonAsciiCharacter(value)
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

	function readAuthority(probe, schemeSeparatorAt)
	{
		const rest = probe.slice(schemeSeparatorAt + SCHEME_SEPARATOR.length);
		const ends = AUTHORITY_END
			.map((character) => rest.indexOf(character))
			.filter((position) => position >= 0)
		;

		return ends.length > 0 ? rest.slice(0, Math.min(...ends)) : rest;
	}

	/**
	 * @param {string} authority
	 * @return {{ host: string, port: string }}
	 */
	function splitAuthority(authority)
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

	function readPortalAuthority()
	{
		const domain = Type.isStringFilled(currentDomain) ? currentDomain : '';
		const schemeSeparatorAt = domain.indexOf(SCHEME_SEPARATOR);

		return {
			scheme: schemeSeparatorAt >= 0 ? domain.slice(0, schemeSeparatorAt).toLowerCase() : '',
			...splitAuthority(
				schemeSeparatorAt >= 0 ? readAuthority(domain, schemeSeparatorAt) : domain,
			),
		};
	}

	/**
	 * An address without a port stands on the default port of its own scheme, so `http://portal/` and
	 * an `https` portal are two different places. A portal address written without a scheme says
	 * nothing about ports, and there the comparison stays as loose as it was.
	 */
	function samePlace(scheme, port, portal)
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
	 * @param {string} raw
	 * @param {{ allowAbsoluteExternal?: boolean }} [options] only link opening leaves the portal
	 * @return {boolean}
	 */
	function isPortalUrl(raw, { allowAbsoluteExternal = false } = {})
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

	/**
	 * Whether the string is an entry path of the base rather than an address of its own.
	 *
	 * The opener hands over what stands after `/note` — a path, a query, a hash, or nothing at all.
	 * `isPortalUrl` answers about addresses, and a bare `?from=chat` is not one: it would be read as a
	 * relative address and turned down, and the opening it belongs to is dropped without a word.
	 *
	 * @param {string} raw
	 * @return {boolean}
	 */
	function isEntryPath(raw)
	{
		if (!Type.isString(raw) || hasControlCharacter(raw))
		{
			return false;
		}

		if (raw === '')
		{
			return true;
		}

		const probe = raw.replaceAll('\\', '/');

		return !probe.startsWith('//')
			&& (probe.startsWith('/') || probe.startsWith('?') || probe.startsWith('#'));
	}

	/**
	 * @param {string} name as the page sent it
	 * @return {string} name without path separators: the viewer is given a name, never a place
	 */
	function toViewerFileName(name)
	{
		if (!Type.isStringFilled(name))
		{
			return '';
		}

		return name.replaceAll('\\', '/').split('/').pop().trim();
	}

	module.exports = { isEntryPath, isPortalUrl, toViewerFileName };
});
