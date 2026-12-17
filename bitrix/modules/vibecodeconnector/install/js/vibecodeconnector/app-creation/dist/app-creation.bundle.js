/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, ui_analytics, ui_notification, vibecodeconnector_openPlatform) {
	'use strict';

	const CREATE_HUB_VIEW = 'create';
	const EMBED_CREATE_EXTENSION = 'vibecodeconnector.embed-create';
	const ANALYTICS_EVENT = {
		create: 'click_create',
		fallback: 'click_vibecode'
	};
	const boundNodes = new WeakMap();
	function getSettings() {
		const settings = main_core.Extension.getSettings('vibecodeconnector.app-creation');
		return {
			available: settings.get('available', false) === true,
			createInIframe: settings.get('createInIframe', false) === true,
			vibecodeUrl: settings.get('vibecodeUrl', ''),
			cabinetUrl: settings.get('cabinetUrl', '')
		};
	}
	function sendAnalytics(mode, options) {
		const analytics = options.analytics;
		if (!main_core.Type.isPlainObject(analytics)) {
			return;
		}
		ui_analytics.sendData({
			...analytics,
			event: analytics.event ?? ANALYTICS_EVENT[mode]
		});
	}
	function isAppCreationAvailable() {
		return getSettings().available;
	}
	function openAppCreation(options = {}) {
		return openAppCreationInternal(options, () => true);
	}
	async function openAppCreationInternal(options, isCurrent) {
		const settings = getSettings();
		if (!settings.available) {
			return;
		}
		if (!settings.createInIframe) {
			sendAnalytics('fallback', options);
			options.onOpen?.('fallback');
			vibecodeconnector_openPlatform.openPlatform();
			return;
		}
		sendAnalytics('create', options);
		options.onOpen?.('create');
		try {
			const extension = await main_core.Runtime.loadExtension(EMBED_CREATE_EXTENSION);
			if (!isCurrent()) {
				return;
			}
			const opened = extension.openVibecodeCreate?.(CREATE_HUB_VIEW, {
				vibecodeUrl: settings.vibecodeUrl,
				initialPrompt: options.getInitialPrompt?.(),
				onClose: () => options.onClose?.()
			});
			if (!opened) {
				fallBack();
			}
		} catch {
			if (isCurrent()) {
				fallBack();
			}
		}
	}
	function openVibecodeCabinet() {
		const cabinetUrl = getSettings().cabinetUrl;
		if (!main_core.Type.isStringFilled(cabinetUrl)) {
			return false;
		}
		return vibecodeconnector_openPlatform.openPlatform();
	}
	function fallBack() {
		ui_notification.Center.notify({
			content: main_core.Loc.getMessage('VIBECODECONNECTOR_APP_CREATION_UNAVAILABLE') ?? ''
		});
		vibecodeconnector_openPlatform.openPlatform();
	}
	function bindAppCreation(node, options = {}) {
		if (!main_core.Type.isElementNode(node) || !isAppCreationAvailable()) {
			return null;
		}
		const bound = boundNodes.get(node);
		if (bound) {
			return bound;
		}
		let pending = false;
		let active = true;
		const handler = event => {
			event.preventDefault();
			if (pending) {
				return;
			}
			pending = true;
			void openAppCreationInternal(options, () => active && node.isConnected).finally(() => {
				pending = false;
			});
		};
		main_core.Event.bind(node, 'click', handler);
		const unbind = () => {
			active = false;
			main_core.Event.unbind(node, 'click', handler);
			boundNodes.delete(node);
		};
		boundNodes.set(node, unbind);
		return unbind;
	}

	exports.bindAppCreation = bindAppCreation;
	exports.isAppCreationAvailable = isAppCreationAvailable;
	exports.openAppCreation = openAppCreation;
	exports.openVibecodeCabinet = openVibecodeCabinet;

})(this.BX.Vibecodeconnector = this.BX.Vibecodeconnector || {}, BX, BX.UI.Analytics, BX.UI.Notification, BX.Vibecodeconnector);
//# sourceMappingURL=app-creation.bundle.js.map
