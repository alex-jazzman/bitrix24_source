type InternalNoteLink =
	| { type: 'document', id: number, hash?: string }
	| { type: 'collection', id: number, hash?: string }
	| { type: 'anchor', hash: string };

// `/note` prefix is optional: the SPA is mounted on base `/note/`, so `/document/{id}/` and
// `/note/document/{id}/` denote the same internal document link (user-typed short form must not reload).
// The `/mobile` prefix is optional for the same reason and one more: the app intercepts such an address
// with a web view of its own before any route is matched, so a link saved in that shape would open
// outside the shell. It is brought back to the plain shape here, while the link is being parsed —
// documents already saved that way are healed only by that.
const DOCUMENT_PATH_PATTERN = /^(?:\/mobile)?(?:\/note)?\/document\/(\d+)\/?$/;
// Real collection route is `/workspace/{id}/` (app/src/router/routes.js); `/collection/{id}/` is a
// dead route that never existed but is already saved in some documents, so it's kept as a legacy alias.
const COLLECTION_PATH_PATTERN = /^(?:\/mobile)?(?:\/note)?\/(?:workspace|collection)\/(\d+)\/?$/;

const DEFAULT_DOCUMENT_BASE = '/note/';

function resolveCurrentOrigin(): string | null
{
	if (typeof window === 'undefined' || !window.location)
	{
		return null;
	}

	const origin = window.location.origin;

	return typeof origin === 'string' && origin !== '' ? origin : null;
}

function normalizeBase(base: mixed): string
{
	const prefix = typeof base === 'string' ? base.trim() : '';
	if (prefix === '')
	{
		return DEFAULT_DOCUMENT_BASE;
	}

	return prefix.endsWith('/') ? prefix : `${prefix}/`;
}

function buildInternalUrl(
	segment: string,
	entityId: mixed,
	{ absolute = false, origin, base = DEFAULT_DOCUMENT_BASE }: {
		absolute?: boolean,
		origin?: string | null,
		base?: string,
	},
): string
{
	const id = Number(entityId);
	if (!Number.isInteger(id) || id <= 0)
	{
		return '';
	}

	const path = `${normalizeBase(base)}${segment}/${id}/`;
	if (!absolute)
	{
		return path;
	}

	const currentOrigin = origin === undefined ? resolveCurrentOrigin() : origin;

	return currentOrigin ? `${currentOrigin}${path}` : '';
}

// `base` is the router base of the circuit the address is built for: `/note/` for the combat one and
// `/pub/note/{token}/` for the public one. Defaults to the combat base, so every existing caller
// keeps the address it has always built.
export function buildInternalDocumentUrl(
	documentId: mixed,
	options: { absolute?: boolean, origin?: string | null, base?: string } = {},
): string
{
	return buildInternalUrl('document', documentId, options);
}

// The collection route of the SPA is `/workspace/{id}/` - see app/src/router/routes.js.
export function buildInternalCollectionUrl(
	collectionId: mixed,
	options: { absolute?: boolean, origin?: string | null, base?: string } = {},
): string
{
	return buildInternalUrl('workspace', collectionId, options);
}

function extractPathname(href: string, currentOrigin: string | null): string | null
{
	if (href.startsWith('//'))
	{
		return null;
	}

	if (href.startsWith('/'))
	{
		return href.split(/[?#]/)[0];
	}

	if (!/^https?:\/\//i.test(href))
	{
		return null;
	}

	if (!currentOrigin)
	{
		return null;
	}

	try
	{
		const parsed = new URL(href);
		if (parsed.origin !== currentOrigin)
		{
			return null;
		}

		return parsed.pathname;
	}
	catch
	{
		return null;
	}
}

function extractHash(href: string): string
{
	const index = href.indexOf('#');
	if (index === -1)
	{
		return '';
	}

	return href.slice(index + 1).trim();
}

// The base of the public circuit (`/pub/note/{token}/`) is not part of the route the patterns above
// describe: it is the mount point of the same SPA. Cutting it off lets one set of patterns serve both
// circuits and makes the rewrite of an address idempotent - a link already carrying the base parses
// back into the same document.
function stripRouterBase(pathname: string, base: mixed): string
{
	const prefix = normalizeBase(base).replace(/\/$/, '');
	if (prefix === '' || prefix === '/note')
	{
		return pathname;
	}

	if (pathname === prefix)
	{
		return '/';
	}

	return pathname.startsWith(`${prefix}/`) ? pathname.slice(prefix.length) : pathname;
}

export function parseInternalNoteLink(
	href: mixed,
	origin?: string | null,
	base?: string,
): InternalNoteLink | null
{
	if (typeof href !== 'string' || href === '')
	{
		return null;
	}

	// Pure in-document anchor: "#slug".
	if (href.startsWith('#'))
	{
		const hash = href.slice(1).trim();

		return hash === '' ? null : { type: 'anchor', hash };
	}

	const currentOrigin = origin === undefined ? resolveCurrentOrigin() : origin;
	const rawPathname = extractPathname(href, currentOrigin);
	if (rawPathname === null)
	{
		return null;
	}

	const pathname = stripRouterBase(rawPathname, base);

	const documentMatch = DOCUMENT_PATH_PATTERN.exec(pathname);
	if (documentMatch)
	{
		const id = Number(documentMatch[1]);
		if (!Number.isInteger(id) || id <= 0)
		{
			return null;
		}

		const hash = extractHash(href);

		return hash === '' ? { type: 'document', id } : { type: 'document', id, hash };
	}

	const collectionMatch = COLLECTION_PATH_PATTERN.exec(pathname);
	if (collectionMatch)
	{
		const id = Number(collectionMatch[1]);
		if (!Number.isInteger(id) || id <= 0)
		{
			return null;
		}

		const hash = extractHash(href);

		return hash === '' ? { type: 'collection', id } : { type: 'collection', id, hash };
	}

	return null;
}

// The address of an internal link as the circuit of the reader needs it. Returns null when there is
// nothing to rewrite: an external address, an in-document anchor, or the combat base, where the
// address saved in the document is already the right one.
export function rebaseInternalNoteLink(href: mixed, base: mixed): string | null
{
	const prefix = normalizeBase(base);
	if (prefix === DEFAULT_DOCUMENT_BASE)
	{
		return null;
	}

	const parsed = parseInternalNoteLink(href, undefined, prefix);
	if (!parsed || parsed.type === 'anchor')
	{
		return null;
	}

	const path = parsed.type === 'document'
		? buildInternalDocumentUrl(parsed.id, { base: prefix })
		: buildInternalCollectionUrl(parsed.id, { base: prefix })
	;

	if (path === '')
	{
		return null;
	}

	return parsed.hash ? `${path}#${parsed.hash}` : path;
}
