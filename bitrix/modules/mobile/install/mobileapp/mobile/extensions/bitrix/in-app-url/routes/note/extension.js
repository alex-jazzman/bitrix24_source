/**
 * @module in-app-url/routes/note
 */
jn.define('in-app-url/routes/note', (require, exports, module) => {
	const { URL } = require('utils/url');
	const { openPortalPage } = require('in-app-url/portal-page');

	// Addressed post to the persistent background component: a broadcast sent from a web view never
	// reaches it. The name is spelled the same in the listener (note/kb/background) and in the
	// resolver of mobile_tools.
	const OPEN_EVENT = 'note:kb:open';
	const BACKGROUND_COMPONENT = 'background';

	/**
	 * A relative link has no host of its own and belongs to the portal by definition; an absolute one
	 * must name the portal itself.
	 *
	 * @param {?object} parsed
	 * @return {boolean}
	 */
	function isPortalHost(parsed)
	{
		const host = (parsed?.hostname || '').toLowerCase();

		return host === '' || host === (URL(currentDomain)?.hostname || '').toLowerCase();
	}

	/**
	 * Extracts the knowledge base sub-path (relative to /note) from an arbitrary link.
	 *
	 * Accepts both relative (/note/...) and same-portal absolute (https://host/note/...) links.
	 * The /note segment is matched only against the parsed pathname, so foreign links that contain
	 * /note/ inside their query string are not treated as KB links. Query and hash are preserved.
	 *
	 * The host is checked too: a /note path written on a foreign host is not a link of this base, and
	 * taken for one it would open the document of that number here — the address of the link says one
	 * place and the app goes to another.
	 *
	 * @param {string} rawUrl
	 * @return {string|null} sub-path after /note (path + query + hash), '' for the KB home,
	 * or null for a non-KB link
	 */
	function extractNoteEntryPath(rawUrl)
	{
		if (typeof rawUrl !== 'string' || rawUrl === '')
		{
			return null;
		}

		const parsed = URL(rawUrl);
		if (!isPortalHost(parsed))
		{
			return null;
		}

		const pathname = parsed?.pathname || '';
		if (pathname !== '/note' && !pathname.startsWith('/note/'))
		{
			return null;
		}

		const remainder = pathname.slice('/note'.length);
		const normalizedPath = (remainder === '' || remainder === '/') ? '' : remainder;

		return `${normalizedPath}${parsed?.search || ''}${parsed?.hash || ''}`;
	}

	/**
	 * Knowledge base (note module) routes for in-app-url.
	 *
	 * A single prefix route intercepts any KB link (articles, workspaces, archive, recycle bin,
	 * search, shared and future service sections) and hands the sub-path to the background component,
	 * which opens the native shell of the knowledge base. The route knows nothing of the shell: the
	 * version of its component is held in one place only, and that place is the background extension
	 * of the note module. On a portal without the note module nobody listens and the link opens
	 * nothing.
	 *
	 * Route matching is an unanchored substring test, so the pattern also fires on links that merely
	 * contain /note somewhere (e.g. inside a query string). A route cannot decline a dispatch, so for
	 * such links the handler re-checks the parsed pathname and replicates the default webview fallback
	 * of InAppUrl.open instead of opening the KB.
	 *
	 * @param {InAppUrl} inAppUrl
	 */
	function registerRoutes(inAppUrl)
	{
		inAppUrl.register('/note(?:[/?#]|$)', (params, { url }) => {
			const entryPath = extractNoteEntryPath(url);
			if (entryPath === null)
			{
				openPortalPage(url);

				return;
			}

			BX.postComponentEvent(OPEN_EVENT, [{ entryPath }], BACKGROUND_COMPONENT);
		}).name('note:open');
	}

	module.exports = registerRoutes;
	// Exposed for unit tests (tests/in-app-url/note).
	module.exports.extractNoteEntryPath = extractNoteEntryPath;
});
