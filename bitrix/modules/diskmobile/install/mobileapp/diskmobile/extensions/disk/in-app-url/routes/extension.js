/**
 * @module disk/in-app-url/routes
 */
jn.define('disk/in-app-url/routes', (require, exports, module) => {
	const {
		fetchTargetFolder,
		fetchTargetFile,
		openFileById,
		openFilePreview,
		getDecodedEntityPath,
		openObject,
	} = require('disk/in-app-url/routes/src/utils');
	const { boardOpener } = require('disk/opener/board');
	const { FileType } = require('disk/enum');
	const { unifiedOpener, unifiedFolderOpener } = require('disk/opener/unified-link/opener');
	const { openPortalPage } = require('in-app-url/portal-page');
	const { escapeRegExp } = require('utils/string');
	const { URL, withCurrentDomain } = require('utils/url');

	const EntityType = {
		COMMON: 'common',
		USER: 'user',
		GROUP: 'group',
	};

	const BOARD_ID_PATTERN = /^\d+$/;
	const COMMON_STORAGE_ID = 'shared_files_s1';

	// the code format of the web route (intranet/install/routes/intranet.php); a hash may follow the code
	const UNIQUE_CODE_PATTERN = /^[\dA-Za-z]{20}(?:#|$)/;

	// the only code format the server resolves a short link by (ShortLinkOpening::CODE_PATTERN)
	const SHORT_LINK_CODE_PATTERN = /^[\da-f]{32}$/;

	const SHORT_LINK_PATH = '/docs/pub/s/';

	// a box portal may live in a directory of its site, and its short links are issued under that directory
	const SITE_DIR_PATTERN = /^(?:\/[\w-]+)*$/;

	// unified links of a portal are handed out wrapped into this public host
	const PUBLIC_LINK_URL_PREFIX = 'https://bitrix24public.com/';

	const UNIFIED_FILE_PATHS = [
		'/disk/file/',
		'/board/',
		'/sheet/',
		'/pres/',
		'/doc/',
		'/picture/',
		'/media/',
		'/file/',
		'/audio/',
		'/html/',
	];

	const UNIFIED_FOLDER_PATHS = ['/folder/'];

	// a unified link of an editable file carries this suffix of its own (UrlGenerator::EDIT_SUFFIX)
	const EDIT_SUFFIX_PATTERN = '(?:/edit)?';

	const UNIFIED_FILE_PATTERNS = UNIFIED_FILE_PATHS.map((path) => `${path}:uniqueCode(?=\\?|$|/)`);

	const UNIFIED_FOLDER_PATTERNS = UNIFIED_FOLDER_PATHS.map((path) => `${path}:uniqueCode(?=\\?|$|/$)`);

	/**
	 * @param {InAppUrl} inAppUrl
	 * @param {string[]} patterns
	 * @return {Route}
	 */
	const addRoutes = (inAppUrl, [firstPattern, ...restPatterns]) => restPatterns.reduce(
		(route, pattern) => route.addRoute(pattern),
		inAppUrl.addRoute(firstPattern),
	);

	/**
	 * Public wrapper of the current portal only: a wrapper of any other portal stays an external link.
	 * @return {string} empty when the portal host is unknown
	 */
	const getPublicLinkPrefix = () => {
		const currentPortalHost = URL(currentDomain)?.hostname;

		return currentPortalHost ? `${PUBLIC_LINK_URL_PREFIX}${currentPortalHost}` : '';
	};

	// the opener resolves once it has reported a refusal itself, so what it rejects with
	// is left to the router to report
	const openUnifiedFile = ({ uniqueCode }, { context = {}, url, queryParams }) => unifiedOpener({
		uniqueCode,
		url,
		queryParams,
		...context,
	});

	// the route pattern takes any path segment, so a path of a storage without a route of its own
	// would send its folder name to the server as a code: such a link of the portal is a portal page.
	// A wrapped link lives on a foreign host and never falls back to the webview.
	const openPortalUnifiedFile = (params, options) => {
		if (!UNIQUE_CODE_PATTERN.test(params.uniqueCode))
		{
			return openPortalPage(options.url, options.context);
		}

		return openUnifiedFile(params, options);
	};

	/**
	 * The opener of a short link gets its code and an address built from checked parts alone: an address
	 * carrying anything more, a query included, is not a short link the app opens by itself.
	 * @param {function(string): ?string} getSiteDir the site directory of an address without its fragment
	 * @param {function(string, Object): *} openOtherAddress
	 * @return {function(Object, Object): *}
	 */
	const createShortLinkHandler = (getSiteDir, openOtherAddress) => ({ code }, { context = {}, url }) => {
		// the path variable is captured with the marker the app appends to a tapped href,
		// and nothing of a fragment belongs to the address
		const shortLinkCode = code.replace(/#.*$/, '');
		const [address] = url.split('#');
		const siteDir = getSiteDir(address);
		if (!SHORT_LINK_CODE_PATTERN.test(shortLinkCode) || address.includes('?') || siteDir === null)
		{
			return openOtherAddress(url, context);
		}

		return unifiedOpener({
			...context,
			shortLinkCode,
			url: `${currentDomain}${siteDir}${SHORT_LINK_PATH}${shortLinkCode}/`,
		});
	};

	// the directory is taken from the link and checked once more apart from the route pattern
	const getPortalSiteDir = (address) => {
		const path = address.startsWith(currentDomain) ? address.slice(currentDomain.length) : address;
		const siteDir = path.slice(0, path.lastIndexOf(SHORT_LINK_PATH));

		return SITE_DIR_PATTERN.test(siteDir) ? siteDir : null;
	};

	const openPortalShortLink = createShortLinkHandler(
		getPortalSiteDir,
		(url, context) => openPortalPage(withCurrentDomain(url), context),
	);

	// the cloud serves a portal from the root of its site. A portal address is never assembled from a raw
	// segment or query of the public host, so such a wrapper goes to the browser as an uncaught external link
	const openPublicShortLink = createShortLinkHandler(() => '', (url) => Application.openUrl(url));

	const openFolderByPath = async (url, entityType, entityId) => {
		// fetchTargetFolder reports its own failure and resolves with null
		const targetFolder = await fetchTargetFolder(getDecodedEntityPath(url), entityType, entityId);

		return targetFolder ? openObject(targetFolder.id) : null;
	};

	const openUnifiedFolder = async ({ uniqueCode, url, queryParams, context }) => {
		return unifiedFolderOpener({ uniqueCode, url, queryParams, ...context });
	};

	const handleUnifiedFolder = ({ uniqueCode }, { context = {}, url, queryParams }) => {
		void openUnifiedFolder({ uniqueCode, url, queryParams, context }).catch(console.error);
	};

	/**
	 * @param {InAppUrl} inAppUrl
	 */
	module.exports = (inAppUrl) => {
		inAppUrl
			.addRoute('/bitrix/tools/disk/focus.php')
			.handler((params, { queryParams }) => {
				const id = queryParams?.objectId || queryParams?.folderId;
				if (!id)
				{
					// the router turns the rejection into a user-facing failure
					throw new Error('disk/in-app-url: focus.php link carries no object id');
				}

				return openObject(id);
			})
			.name('disk:entity');

		// one handler for every storage: the storage a path belongs to is declared by its route
		inAppUrl
			.addRoute(`/company/personal/user/${env.userId}/disk/path/`, {
				entityType: EntityType.USER,
				entityId: String(env.userId),
			})
			.addRoute('/workgroups/group/:groupId/disk/path/', { entityType: EntityType.GROUP })
			.addRoute('/docs/path/', { entityType: EntityType.COMMON, entityId: COMMON_STORAGE_ID })
			.addRoute('/docs/shared/path/', { entityType: EntityType.COMMON, entityId: COMMON_STORAGE_ID })
			.handler(
				({ entityType, entityId, groupId }, { url }) => openFolderByPath(url, entityType, entityId ?? groupId),
			)
			.name('disk:path');

		inAppUrl
			.addRoute('/disk/boards/:boardId/open')
			.handler(({ boardId }, { context = {}, url }) => {
				// the web route accepts a file id only, and a board opened by anything else shows an empty page
				if (!BOARD_ID_PATTERN.test(boardId))
				{
					throw new Error(`disk/in-app-url: board id ${boardId} is not a file id`);
				}

				return boardOpener({
					id: boardId,
					isAttached: url.includes('openAttached'),
					...context,
				});
			})
			.name('disk:boardOpen');

		// a classic file detail path holds "/file/" and "/disk/file/" as well, so it is declared before
		// the unified links: otherwise its folder name is sent to the server as the code of a unified link
		inAppUrl
			.addRoute('/docs/file/', { entityType: EntityType.COMMON })
			// an on-premise portal keeps the common storage under a path of its own: /docs/shared/file/
			.addRoute('/docs/:storagePath/file/', { entityType: EntityType.COMMON })
			.addRoute('/company/personal/user/:userId/disk/file/', { entityType: EntityType.USER })
			.addRoute('/workgroups/group/:groupId/disk/file/', { entityType: EntityType.GROUP })
			.handler(async ({ entityType, userId, groupId, storagePath }, { url, context = {} }) => {
				const file = await fetchTargetFile(url, { entityType, entityId: userId ?? groupId, storagePath });
				if (!file)
				{
					return null;
				}

				if (file.typeFile === FileType.FLIPCHART)
				{
					return boardOpener({ ...context, id: file.id, title: file.name });
				}

				return file.canDownload
					? openFileById(file.id, context.parentWidget)
					: openFilePreview(file, context)
				;
			})
			.name('disk:fileDetail');

		// the folders of a classic file detail path may spell a short address, so it is declared after them.
		// Only directories of a site may precede the short path; the empty alternative leads, or the router
		// would read ":https" of the portal origin as a path variable
		inAppUrl
			.addRoute(`^(?:|${escapeRegExp(currentDomain)})(?:/[\\w-]+)*${SHORT_LINK_PATH}:code(?=/?(?:[?#]|$))`)
			.handler(openPortalShortLink)
			.name('disk:shortLinkOpen');

		addRoutes(inAppUrl, UNIFIED_FILE_PATTERNS)
			.handler(openPortalUnifiedFile)
			.name('disk:universalFileOpen');

		addRoutes(inAppUrl, UNIFIED_FOLDER_PATTERNS)
			.handler(handleUnifiedFolder)
			.name('disk:universalFolderOpen');

		const publicLinkPrefix = getPublicLinkPrefix();
		if (publicLinkPrefix)
		{
			// a wrapped link is a unified link and nothing more. The handler receives the address as
			// it arrived and an unresolved link falls back to the portal page, so a tail allowed
			// after the code would put an arbitrary path of the public host into the app webview.
			const escapedPrefix = escapeRegExp(publicLinkPrefix);
			const asPublicLink = (paths, tail = '') => paths.map(
				(path) => `^${escapedPrefix}${path}:uniqueCode${tail}/?(?=[?#]|$)`,
			);

			inAppUrl
				.addRoute(`^${escapedPrefix}${SHORT_LINK_PATH}:code/?(?=[?#]|$)`)
				.handler(openPublicShortLink)
				.allowExternalUrl()
				.name('disk:shortLinkOpen');

			// wrapped patterns live on routes of their own: a route also holding a relative pattern
			// would match any portal's wrapper by that pattern alone
			addRoutes(inAppUrl, asPublicLink(UNIFIED_FILE_PATHS, EDIT_SUFFIX_PATTERN))
				.handler(openUnifiedFile)
				.allowExternalUrl()
				.name('disk:universalFileOpen');

			addRoutes(inAppUrl, asPublicLink(UNIFIED_FOLDER_PATHS))
				.handler(handleUnifiedFolder)
				.allowExternalUrl()
				.name('disk:universalFolderOpen');
		}
	};
});
