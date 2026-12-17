/**
 * @module in-app-url/routes/vibecode
 */
jn.define('in-app-url/routes/vibecode', (require, exports, module) => {
	const { Loc } = require('loc');
	const { requireLazy } = require('require-lazy');
	const { openPortalPage } = require('in-app-url/portal-page');
	const { Url } = require('in-app-url/url');
	const { RunActionExecutor } = require('rest/run-action-executor');
	const { VibeCodeAppSource } = require('vibecode/app-opener/source');

	// The legacy web link of a VibeCode application (vibecodeconnector.Catalog.openAppPage): the keyboard
	// button of the application chat and the chat entity link carry it. The keyboard keeps the link
	// HTML-escaped, hence the optional `amp;`. Capturing groups on purpose: the route engine rewrites `:name`
	// tokens, and `(?:` followed by a letter is one of them.
	const LEGACY_APP_PAGE_PATTERN = '/bitrix/services/main/ajax\\.php\\?([^#]*&(amp;)?)?'
		+ 'action=vibecodeconnector\\.Catalog\\.openAppPage(&|#|$)';
	// The canonical page of the application (vibecodeconnector routes: /vibecode/app/{id}/).
	const APP_PAGE_PATTERN = '/vibecode/app/:catalogItemId(/|\\?|#|$)';
	const CATALOG_ITEM_ID_PATTERN = /[&?](amp;)?catalogItemId=(\d+)(?=[#&]|$)/;
	const APP_LINK_PATTERN = '^https?://app-[^./?#]+\\.[^/?#]+/?([?#]|$)';
	const RESOLVE_APP_LINK_ACTION = 'vibecodeconnector.Catalog.resolveAppLink';

	const toCatalogItemId = (value) => {
		const catalogItemId = Number(value);

		return Number.isInteger(catalogItemId) && catalogItemId > 0 ? catalogItemId : null;
	};

	const getCatalogItemId = (params, url) => (
		toCatalogItemId(params.catalogItemId)
		?? toCatalogItemId(CATALOG_ITEM_ID_PATTERN.exec(String(url ?? ''))?.[2])
	);

	// the keyboard hands the link over still HTML-escaped: the portal must not receive `amp;` query keys
	const unescapeUrl = (url) => String(url ?? '').replaceAll('&amp;', '&');

	const openCatalogApp = (catalogItemId, context, fallback) => {
		if (catalogItemId === null)
		{
			return fallback();
		}

		// no loader: the real requireLazy turns a cancelled or failed load into `undefined`, and a tap on the
		// loader would end on the raw portal page the user has just cancelled
		return requireLazy('vibecode/app-opener', false)
			.then((appOpener) => {
				if (typeof appOpener?.VibeCodeAppOpener?.open !== 'function')
				{
					return fallback();
				}

				return appOpener.VibeCodeAppOpener.open({
					catalogItemId,
					title: context?.title || Loc.getMessage('M_IN_APP_URL_VIBECODE_APP_TITLE'),
					source: VibeCodeAppSource.LINK_DIRECT,
				});
			})
			.catch((error) => {
				console.error('in-app-url/routes/vibecode: unable to open the application page', error);

				return fallback();
			});
	};

	const openAppPage = (params, { context, url }) => openCatalogApp(
		getCatalogItemId(params, url),
		context,
		() => openPortalPage(unescapeUrl(url), context),
	);

	const openAppLink = (params, { context, url }) => {
		if (new Url(url).isLocal)
		{
			return openPortalPage(url, context);
		}

		return (new RunActionExecutor(RESOLVE_APP_LINK_ACTION, { url }))
			.call(false)
			.then((response) => toCatalogItemId(response?.data?.catalogItemId), () => null)
			.then((catalogItemId) => openCatalogApp(catalogItemId, context, () => Application.openUrl(url)));
	};

	/**
	 * @param {InAppUrl} inAppUrl
	 */
	module.exports = (inAppUrl) => {
		inAppUrl
			.addRoute(LEGACY_APP_PAGE_PATTERN)
			.addRoute(APP_PAGE_PATTERN)
			.handler(openAppPage)
			.name('vibecode:openAppPage')
		;

		inAppUrl
			.addRoute(APP_LINK_PATTERN)
			.handler(openAppLink)
			.allowExternalUrl()
			.name('vibecode:openAppLink')
		;
	};
});
