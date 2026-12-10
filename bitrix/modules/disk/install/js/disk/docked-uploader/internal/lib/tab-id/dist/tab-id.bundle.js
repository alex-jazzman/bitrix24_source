/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, main_core) {
	'use strict';

	const STORAGE_KEY = 'disk-docked-uploader-tab-id';
	let generatedId = null;
	function readStoredId() {
		try {
			const stored = sessionStorage.getItem(STORAGE_KEY);
			return main_core.Type.isStringFilled(stored) ? stored : null;
		} catch {
			return null;
		}
	}
	function storeId(tabId) {
		try {
			sessionStorage.setItem(STORAGE_KEY, tabId);
		} catch {
		}
	}
	function getTabId() {
		const storedId = readStoredId();
		if (storedId !== null) {
			generatedId = storedId;
			return storedId;
		}
		generatedId ??= `tab-${main_core.Text.getRandom(24)}`;
		storeId(generatedId);
		return generatedId;
	}

	exports.getTabId = getTabId;

})(this.BX.Disk.DockedUploaderInternal.Lib = this.BX.Disk.DockedUploaderInternal.Lib || {}, BX);
//# sourceMappingURL=tab-id.bundle.js.map
