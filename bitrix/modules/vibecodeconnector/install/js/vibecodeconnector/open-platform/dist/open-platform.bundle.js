/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core) {
	'use strict';

	function getPlatformUrl() {
		return main_core.Extension.getSettings('vibecodeconnector.open-platform').get('platformUrl', '');
	}
	function openPlatform(event) {
		return openPlatformUrl(getPlatformUrl(), event);
	}
	function openPlatformUrl(url, event) {
		if (!url) {
			event?.preventDefault();
			return false;
		}
		const rootWindow = main_core.Page.getRootWindow();
		const target = new URL(url, rootWindow.location.origin);
		if (!['https:', 'http:'].includes(target.protocol)) {
			event?.preventDefault();
			return false;
		}
		const desktop = rootWindow.BXDesktopSystem ?? window.BXDesktopSystem;
		if (desktop) {
			event?.preventDefault();
			desktop.OpenInBrowser(target.href);
			return true;
		}
		if (event) {
			return true;
		}
		const browserWindow = rootWindow.open('about:blank', '_blank');
		if (!browserWindow) {
			return false;
		}
		browserWindow.opener = null;
		browserWindow.location.replace(target.href);
		return true;
	}

	exports.getPlatformUrl = getPlatformUrl;
	exports.openPlatform = openPlatform;
	exports.openPlatformUrl = openPlatformUrl;

})(this.BX.Vibecodeconnector = this.BX.Vibecodeconnector || {}, BX);
//# sourceMappingURL=open-platform.bundle.js.map
