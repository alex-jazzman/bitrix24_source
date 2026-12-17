/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_sidepanel) {
	'use strict';

	const LOADING_CLASS = 'vibecodeconnector-app-link-loading';
	const STATUS_CLASS = 'vibecodeconnector-app-link-status';
	const LOADING_PHRASE_CODE = 'VIBECODECONNECTOR_SIDEPANEL_BINDER_APP_LINK_LOADING';
	function setLoadingState(anchor, loading) {
		if (anchor === null) {
			return;
		}
		if (loading) {
			main_core.Dom.addClass(anchor, LOADING_CLASS);
			main_core.Dom.attr(anchor, 'aria-busy', 'true');
		} else {
			main_core.Dom.removeClass(anchor, LOADING_CLASS);
			main_core.Dom.attr(anchor, 'aria-busy', null);
		}
		announceLoadingState(anchor.ownerDocument, loading);
	}
	function announceLoadingState(ownerDocument, loading) {
		const phrase = main_core.Loc.getMessage(LOADING_PHRASE_CODE) ?? '';
		if (loading && !main_core.Type.isStringFilled(phrase)) {
			return;
		}
		const statusNode = loading ? getStatusNode(ownerDocument) : findStatusNode(ownerDocument);
		if (statusNode === null) {
			return;
		}
		const message = loading ? phrase : '';
		setTimeout(() => {
			statusNode.textContent = message;
		}, 0);
	}
	function findStatusNode(ownerDocument) {
		return ownerDocument.body.querySelector(`.${STATUS_CLASS}`);
	}
	function getStatusNode(ownerDocument) {
		const existingNode = findStatusNode(ownerDocument);
		if (existingNode !== null) {
			return existingNode;
		}
		const statusNode = main_core.Tag.render`
		<div class="${STATUS_CLASS}" role="status" aria-live="polite"></div>
	`;
		main_core.Dom.append(statusNode, ownerDocument.body);
		return statusNode;
	}

	const OPEN_APP_EXTENSION = 'vibecodeconnector.open-app';
	function openAppSlider(catalogItemId, anchor = null) {
		return openWith(openApp => openApp.openAppSlider?.(catalogItemId, {}, sourceFromAnchor(anchor)));
	}
	function openAppSliderByUrl(url) {
		return openWith(openApp => openApp.openAppSliderByUrl?.(url));
	}
	async function openWith(open) {
		try {
			return open(await main_core.Runtime.loadExtension(OPEN_APP_EXTENSION)) === true;
		} catch {
			return false;
		}
	}
	function sourceFromAnchor(anchor) {
		if (anchor?.closest('[data-testid="im-list-vibecode-app"]')) {
			return {
				section: 'folder',
				subSection: 'apps'
			};
		}
		if (anchor?.closest('.bx-im-list-recent-item__container, .bx-im-list-container-vibe-code-catalog-button__container')) {
			return {
				section: 'chat',
				subSection: 'recent'
			};
		}
		return {
			section: 'link',
			subSection: 'direct'
		};
	}

	const SELF_EXTENSION = 'vibecodeconnector.sidepanel-binder';
	const APP_PAGE_CONDITION = '^(?:https?:)?(?://[^/]+)?/vibecode/app/(\\d+)/?(?:[?#]|$)';
	const LEGACY_APP_PAGE_CONDITION = '^(?:https?:)?(?://[^/]+)?/bitrix/services/main/ajax\\.php' + '\\?(?=(?:[^#]*&)?action=vibecodeconnector\\.Catalog\\.openAppPage(?:[&#]|$))' + '(?:[^#]*&)?catalogItemId=(\\d+)(?:[&#]|$)';
	const pendingItemIds = new Set();
	function createAppPageRule() {
		return {
			condition: [APP_PAGE_CONDITION, LEGACY_APP_PAGE_CONDITION],
			handler: (event, link) => {
				if (!isOpenAppInIframeEnabled()) {
					return false;
				}
				const catalogItemId = main_core.Text.toInteger(link?.matches?.[1]);
				if (catalogItemId <= 0) {
					return false;
				}
				event.preventDefault();
				if (!pendingItemIds.has(catalogItemId)) {
					openCatalogApp(catalogItemId, link.url, link?.anchor ?? null);
				}
				return true;
			}
		};
	}
	function isOpenAppInIframeEnabled() {
		return main_core.Extension.getSettings(SELF_EXTENSION).get('openAppInIframe', false) === true;
	}
	async function openCatalogApp(catalogItemId, url, anchor) {
		pendingItemIds.add(catalogItemId);
		setLoadingState(anchor, true);
		try {
			if (!(await openAppSlider(catalogItemId, anchor))) {
				main_core.Page.redirect(url);
			}
		} finally {
			pendingItemIds.delete(catalogItemId);
			setLoadingState(anchor, false);
		}
	}

	function createBlackholeLinkRules() {
		const domains = main_core.Extension.getSettings(SELF_EXTENSION).get('blackholeDomains', []);
		if (domains.length === 0) {
			return [];
		}
		const hosts = domains.map(domain => domain.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
		return [{
			condition: [new RegExp(`^https?://app-[^./?#]+\\.(?:[\\w-]+\\.)*(?:${hosts})/?(?:[?#]|$)`, 'i')],
			allowCrossDomain: true,
			handler: (event, link) => {
				if (!isOpenAppInIframeEnabled() || new URL(link.url).host === window.location.host) {
					return false;
				}
				event.preventDefault();
				void openAppSliderByUrl(link.url).then(opened => opened || main_core.Page.redirect(link.url));
				return true;
			}
		}];
	}

	let aiLimits;
	function openAiLimits(event, link, scope) {
		if (event.defaultPrevented || event.shiftKey || event.altKey || link.anchor?.closest('[data-slider-ignore-autobinding]')) {
			return false;
		}
		event.preventDefault();
		void main_core.Runtime.loadExtension('vibecodeconnector.ai-limits').then(extension => {
			const api = extension;
			aiLimits ??= new api.AiLimits({
				personalUrl: '/?AI_LIMITS_POPUP=Y',
				companyUrl: '/ai-limits/company/',
				source: 'link'
			});
			if (scope === 'personal') {
				aiLimits.openPersonalPopup();
			} else {
				aiLimits.openCompany();
			}
		});
		return true;
	}
	function isLocalNavigation(link) {
		return !link.anchor?.hasAttribute('download') && new URL(link.url, link.anchor?.ownerDocument.baseURI ?? window.location.href).origin === window.location.origin;
	}
	function createAiLimitsRules() {
		const settings = main_core.Extension.getSettings(SELF_EXTENSION);
		const rules = [];
		if (settings.get('personalAiLimitsEnabled', false) === true) {
			rules.push({
				condition: [/^[^#]*[?&]AI_LIMITS_POPUP=Y(?:[&#]|$)/],
				validate: link => isLocalNavigation(link) && new URL(link.url, window.location.href).searchParams.get('AI_LIMITS_POPUP') === 'Y',
				handler: (event, link) => openAiLimits(event, link, 'personal')
			});
		}
		if (settings.get('companyAiLimitsEnabled', false) === true) {
			rules.push({
				condition: [/^(?:https?:\/\/[^/]+)?\/ai-limits\/company\/(?:[?#]|$)/],
				validate: link => {
					const target = link.target ?? link.anchor?.ownerDocument.querySelector('base[target]')?.getAttribute('target');
					return (!target || target.toLowerCase() === '_self') && isLocalNavigation(link);
				},
				handler: (event, link) => openAiLimits(event, link, 'company')
			});
		}
		return rules;
	}

	function openCoworkAdmin(event, link) {
		if (event.defaultPrevented || event.shiftKey || event.altKey || link.anchor?.closest('[data-slider-ignore-autobinding]')) {
			return false;
		}
		event.preventDefault();
		main_core.Runtime.loadExtension('vibecodeconnector.cowork-admin').then(extension => {
			extension.openCoworkAdmin();
		});
		return true;
	}
	function createCoworkAdminRules() {
		const settings = main_core.Extension.getSettings(SELF_EXTENSION);
		if (settings.get('coworkAdminLinkEnabled', false) !== true) {
			return [];
		}
		return [{
			condition: [/^[^#]*[?&]COWORK_ADMIN=Y(?:[&#]|$)/],
			validate: link => isLocalNavigation(link) && new URL(link.url, window.location.href).searchParams.get('COWORK_ADMIN') === 'Y',
			handler: openCoworkAdmin
		}];
	}

	const ANCHORS_BOUND_FLAG = 'vibecodeconnectorAppPageAnchorsBound';
	function bindAppPageAnchors() {
		if (main_core.Page.getRootWindow() !== window) {
			return false;
		}
		return bindAppPageAnchorsTo(window, main_sidepanel.SidePanel.Instance);
	}
	function bindAppPageAnchorsTo(rootWindow, sliderManager) {
		if (!rootWindow || !sliderManager) {
			return false;
		}
		if (rootWindow[ANCHORS_BOUND_FLAG] === true) {
			return false;
		}
		const bindingWindow = rootWindow;
		bindingWindow[ANCHORS_BOUND_FLAG] = true;
		sliderManager.bindAnchors({
			rules: [...createAiLimitsRules(), ...createCoworkAdminRules(), createAppPageRule(), ...createBlackholeLinkRules()]
		});
		return true;
	}
	bindAppPageAnchors();

	exports.bindAppPageAnchors = bindAppPageAnchors;
	exports.bindAppPageAnchorsTo = bindAppPageAnchorsTo;

})(this.BX.Vibecodeconnector = this.BX.Vibecodeconnector || {}, BX, BX.SidePanel);
//# sourceMappingURL=sidepanel-binder.bundle.js.map
