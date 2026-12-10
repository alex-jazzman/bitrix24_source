/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_polyfill_intersectionobserver, ui_analytics) {
	'use strict';

	const sources = {
		catalog: ['department', 'new', 'popular', 'search', 'all', 'mine', 'favorite', 'archive'],
		chat: ['recent'],
		folder: ['apps'],
		link: ['direct'],
		unknown: ['unknown']
	};
	const sessionId = createId();
	const viewed = new Set();
	const finished = new WeakSet();
	function createId() {
		return main_core.Text.getRandom(32);
	}
	function catalogSource(selection) {
		return normalizeSource({
			section: 'catalog',
			subSection: selection === 'search_archive' ? 'search' : selection
		});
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
	function normalizeSource(source) {
		return source && sources[source.section]?.includes(source.subSection) ? {
			section: source.section,
			subSection: source.subSection
		} : {
			section: 'unknown',
			subSection: 'unknown'
		};
	}
	function sendCatalogEvent(event, status, source, appId, launchId) {
		const normalized = normalizeSource(source);
		const platform = 'BXDesktopSystem' in window ? 'desktop' : 'web';
		try {
			ui_analytics.sendData({
				tool: 'intranet',
				category: 'vibecode_catalog',
				event,
				status,
				c_section: normalized.section,
				c_sub_section: normalized.subSection,
				p2: `platform_${platform}`,
				p3: `session_${sessionId}`,
				...(appId !== undefined && appId > 0 ? {
					p1: `appId_${appId}`
				} : {}),
				...(launchId ? {
					p4: `launch_${launchId}`
				} : {})
			});
		} catch {
		}
	}
	function startCatalogLaunch(appId, source, event = 'app_open') {
		const launch = {
			appId,
			source: normalizeSource(source),
			id: createId(),
			event
		};
		sendCatalogEvent(event, 'attempt', launch.source, appId, launch.id);
		return launch;
	}
	function finishCatalogLaunch(launch, status) {
		if (!finished.has(launch)) {
			finished.add(launch);
			sendCatalogEvent(launch.event, status, launch.source, launch.appId, launch.id);
		}
	}
	class CatalogCardObserver {
		#observer;
		#cards = new Map();
		constructor() {
			this.#observer = new IntersectionObserver(entries => {
				if (document.visibilityState !== 'visible') {
					return;
				}
				for (const entry of entries) {
					const card = this.#cards.get(entry.target);
					if (!card || !entry.isIntersecting || entry.intersectionRatio < 0.5 || !entry.target.isConnected) {
						continue;
					}
					const key = `${card.appId}:${card.source.section}:${card.source.subSection}`;
					if (!viewed.has(key)) {
						viewed.add(key);
						sendCatalogEvent('card_view', 'success', card.source, card.appId);
					}
				}
			}, {
				threshold: [0.5]
			});
			main_core.Event.bind(document, 'visibilitychange', this.#onVisibilityChange);
		}
		observe(node, appId, source) {
			this.#cards.set(node, {
				appId,
				source: normalizeSource(source)
			});
			this.#observer.observe(node);
		}
		reset() {
			this.#observer.disconnect();
			this.#cards.clear();
		}
		destroy() {
			this.reset();
			main_core.Event.unbind(document, 'visibilitychange', this.#onVisibilityChange);
		}
		#onVisibilityChange = () => {
			if (document.visibilityState === 'visible') {
				for (const node of this.#cards.keys()) {
					this.#observer.unobserve(node);
					this.#observer.observe(node);
				}
			}
		};
	}

	exports.CatalogCardObserver = CatalogCardObserver;
	exports.catalogSource = catalogSource;
	exports.finishCatalogLaunch = finishCatalogLaunch;
	exports.sendCatalogEvent = sendCatalogEvent;
	exports.sourceFromAnchor = sourceFromAnchor;
	exports.startCatalogLaunch = startCatalogLaunch;

})(this.BX.Vibecodeconnector = this.BX.Vibecodeconnector || {}, BX, BX, BX.UI.Analytics);
//# sourceMappingURL=catalog-analytics.bundle.js.map
