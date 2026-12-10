import { Text, Type } from 'main.core';

// Attachment node attributes are part of the collaboratively edited document, so any editor
// can author them. The `ui` viewer evaluates some of its `data-*` inputs (`data-actions` goes
// through eval, `data-viewer-type-class` through BX.getClass), hence an allow list instead of
// a deny list: only keys the backend is the sole source of truth for reach the DOM.
const ALLOWED_KEYS = ['viewerType', 'viewerResized'];

function isPrimitive(value: mixed): boolean
{
	return Type.isString(value) || Type.isNumber(value) || Type.isBoolean(value);
}

export function buildViewerDataAttrs(source: mixed): Object
{
	const result = {};
	if (!Type.isPlainObject(source))
	{
		return result;
	}

	Object.entries(source).forEach(([key, value]) => {
		if (!ALLOWED_KEYS.includes(key) || !isPrimitive(value))
		{
			return;
		}

		result[`data-${Text.toKebabCase(key)}`] = value;
	});

	return result;
}

// Viewer item classes Disk assigns to its files (disk/lib/ui/fileattributes.php): the extension
// that defines each and the url attribute it cannot open the file without. A class outside this map
// would let a value pick an arbitrary global constructor or load an arbitrary extension.
// The board item is left out: it opens through the `open` entry of `data-actions`, which never passes.
const DISK_VIEWER_ITEMS = new Map([
	['BX.Disk.Viewer.DocumentItem', { extension: 'disk.viewer.document-item', requires: null }],
	['BX.Disk.Viewer.OnlyOfficeItem', { extension: 'disk.viewer.onlyoffice-item', requires: null }],
	['BX.Disk.Viewer.UnifiedLinkItem', { extension: 'disk.viewer.unified-link-item', requires: 'unifiedLink' }],
	['BX.Disk.Viewer.MarkdownItem', { extension: 'disk.viewer.markdown-item', requires: 'markdownUrl' }],
	['BX.Disk.Viewer.TiffItem', { extension: 'disk.viewer.tiff-item', requires: 'tiffPreviewUrl' }],
]);

/**
 * The path of a Disk link, to be opened on the origin of the page.
 *
 * Disk builds its absolute links from the server name in the portal settings, not from the address
 * the reader came by, and the two differ on a portal with domain aliases or behind a proxy with
 * another port. The host is therefore not compared but dropped: whatever it was, the result can only
 * lead into the portal the reader is on.
 */
function toCurrentOriginPath(url: mixed): string | null
{
	if (!Type.isStringFilled(url))
	{
		return null;
	}

	let parsed = null;
	try
	{
		parsed = new URL(url.trim(), window.location.origin);
	}
	catch
	{
		return null;
	}

	// A path of two leading slashes would be read back as a protocol-relative url of another host.
	if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || parsed.pathname.startsWith('//'))
	{
		return null;
	}

	return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}

const DISK_ID_KEYS = ['objectId', 'attachedObjectId', 'versionId'];
const DISK_URL_KEYS = ['unifiedLink', 'markdownUrl', 'tiffPreviewUrl'];

/**
 * Viewer attributes of a Disk attachment, which open the file in the item Disk chose for it
 * (Bitrix24.Docs, the unified link page, the markdown view).
 *
 * Wider than {@see buildViewerDataAttrs} and therefore only for the answer of the server, never for
 * node attributes: the caller passes what the resolver stored, and every value is checked against
 * what Disk can produce. `actions` stays out — the viewer evaluates it.
 */
export function buildDiskViewerDataAttrs(source: mixed): Object
{
	const result = buildViewerDataAttrs(source);
	if (!Type.isPlainObject(source))
	{
		return result;
	}

	const urls = {};
	DISK_URL_KEYS.forEach((key) => {
		const url = toCurrentOriginPath(source[key]);
		if (url !== null)
		{
			urls[key] = url;
			result[`data-${Text.toKebabCase(key)}`] = url;
		}
	});

	// An item whose url failed the check is left out whole: the plain viewer type still opens the
	// file, while the item would open nothing.
	const item = Type.isString(source.viewerTypeClass) ? DISK_VIEWER_ITEMS.get(source.viewerTypeClass) : null;
	if (item && source.viewerExtension === item.extension && (item.requires === null || urls[item.requires]))
	{
		result['data-viewer-type-class'] = source.viewerTypeClass;
		result['data-viewer-extension'] = item.extension;
		if (source.viewerSeparateItem !== undefined)
		{
			result['data-viewer-separate-item'] = true;
		}
	}

	DISK_ID_KEYS.forEach((key) => {
		const value = Number(source[key]);
		if (Number.isInteger(value) && value > 0)
		{
			result[`data-${Text.toKebabCase(key)}`] = value;
		}
	});

	if (Type.isString(source.viewerServiceCode) && /^[\w-]+$/.test(source.viewerServiceCode))
	{
		result['data-viewer-service-code'] = source.viewerServiceCode;
	}

	return result;
}

// Attachment urls come from node attributes, so they are author-controlled too. Beyond the
// obvious `javascript:` in href, `data-src` is fetched by the viewer, hence the origin check:
// a foreign host would render its own content inside the portal page.
export function sanitizeAttachmentUrl(url: mixed): string | null
{
	if (!Type.isStringFilled(url))
	{
		return null;
	}

	// Trimmed once and reused: what gets returned must be exactly what was checked,
	// otherwise the string reaching the DOM is not the string that passed the policy.
	const candidate = url.trim();

	let parsed = null;
	try
	{
		parsed = new URL(candidate, window.location.origin);
	}
	catch
	{
		return null;
	}

	// Blob urls are inert outside their own context, and `URL.origin` for them differs
	// between browsers — comparing it would break upload previews for no security gain.
	if (parsed.protocol === 'blob:')
	{
		return candidate;
	}

	if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')
	{
		return null;
	}

	if (parsed.origin !== window.location.origin)
	{
		return null;
	}

	// Not `parsed.toString()`: attachment urls are relative paths and absolutising them
	// is not this fix's business.
	return candidate;
}
