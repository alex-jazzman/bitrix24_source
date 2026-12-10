/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports) {
	'use strict';

	const LOAD_TIMEOUT_MS = 30000;
	function withLoadTimeout(load) {
		let timer = null;
		const expiry = new Promise((resolve, reject) => {
			timer = setTimeout(() => reject(new Error('DockedUploader: the extension did not arrive in time')), LOAD_TIMEOUT_MS);
		});
		return Promise.race([load, expiry]).finally(() => {
			if (timer !== null) {
				clearTimeout(timer);
			}
		});
	}

	exports.withLoadTimeout = withLoadTimeout;

})(this.BX.Disk.DockedUploaderInternal.Lib = this.BX.Disk.DockedUploaderInternal.Lib || {});
//# sourceMappingURL=load-timeout.bundle.js.map
