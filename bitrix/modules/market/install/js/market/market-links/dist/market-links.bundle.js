/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core) {
	'use strict';

	const MAIN_DIR = '/market/';
	const LEGACY_MAIN_DIR = '/marketplace/';
	const CATALOG_DIRS = ['booklet/', 'collection/', 'category/', 'favorites/', 'reviews/'];
	class MarketLinks {
		static siteTemplateUri = '';
		static siteCurrentType = null;
		static mainLink() {
			return MAIN_DIR;
		}
		static needsReloadAfterInstall(url) {
			if (!url) {
				return true;
			}
			let path = null;
			try {
				path = new URL(url, window.location.href).pathname;
			} catch {
				return true;
			}
			if (path.startsWith(LEGACY_MAIN_DIR)) {
				path = MAIN_DIR + path.slice(LEGACY_MAIN_DIR.length);
			}
			if (path === MAIN_DIR) {
				return false;
			}
			return !CATALOG_DIRS.some(dir => path.startsWith(MAIN_DIR + dir));
		}
		static favoritesLink() {
			return MAIN_DIR + 'favorites/';
		}
		static installedLink() {
			return MAIN_DIR + 'installed/';
		}
		static installedVibePlusLimitLink() {
			return MAIN_DIR + 'installed/?vibe_plus_limit=Y';
		}
		static categoryLink(categoryCode) {
			return MAIN_DIR + 'category/' + categoryCode + '/';
		}
		static collectionLink(collectionId, showOnPage) {
			if (showOnPage === 'Y') {
				return MarketLinks.collectionPageLink(collectionId);
			}
			return MAIN_DIR + 'collection/' + collectionId + '/';
		}
		static collectionPageLink(collectionId) {
			return MAIN_DIR + 'collection/page/' + collectionId + '/';
		}
		static appDetail(appItem, queryParams = {}) {
			const appCode = appItem.CODE ?? appItem.APP_CODE;
			if (appItem.IS_SITE_TEMPLATE === 'Y') {
				const landingType = main_core.Type.isString(appItem.LANDING_TYPE) ? appItem.LANDING_TYPE : 'LANDING';
				return MarketLinks.getSiteDetailLink(appCode, landingType, queryParams);
			}
			const params = new URLSearchParams(queryParams).toString();
			const query = params.length ? '?' + params : '';
			return MAIN_DIR + 'detail/' + appCode + '/' + query;
		}
		static getSiteDetailLink(appCode, landingType, queryParams) {
			const from = queryParams.from ?? '';
			const baseUri = MarketLinks.getSiteTemplateUri(landingType);
			const uri = new URL(baseUri, window.location.href);
			uri.searchParams.set('IS_FRAME', 'Y');
			uri.searchParams.set('tpl', 'market/' + appCode);
			if (from.length > 0) {
				uri.searchParams.set('from', from);
			}
			return uri.pathname + uri.search;
		}
		static getSiteTemplateUri(landingType) {
			if (MarketLinks.siteCurrentType === null) {
				MarketLinks.siteCurrentType = landingType;
				const uri = new URLSearchParams(document.location.search).get('create_uri');
				MarketLinks.siteTemplateUri = main_core.Type.isString(uri) && uri.startsWith('/') ? uri : '';
			}
			if (landingType !== MarketLinks.siteCurrentType || MarketLinks.siteTemplateUri.length <= 0) {
				return MarketLinks.getSiteTemplateDefaultUri(landingType);
			}
			return MarketLinks.siteTemplateUri;
		}
		static getSiteTemplateDefaultUri(landingType) {
			if (landingType === 'VIBE') {
				return '/welcome/new/';
			}
			return '/sites/site/edit/0/';
		}
		static openSiteTemplate(event, isSiteTemplate) {
			if (isSiteTemplate) {
				event.preventDefault();
				BX.SidePanel.Instance.open(event.currentTarget.href, {
					customLeftBoundary: 60
				});
			}
		}
	}

	exports.MarketLinks = MarketLinks;

})(this.BX.Market = this.BX.Market || {}, BX);
