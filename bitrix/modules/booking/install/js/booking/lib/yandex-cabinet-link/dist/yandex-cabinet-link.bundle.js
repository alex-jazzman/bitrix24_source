/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
(function (exports) {
	'use strict';

	const cabinetLinkPattern = /^(https:\/\/)?yandex\.[^/]+\/sprav\/(\d+)\/p\/edit\/.*/;
	function extractCabinetId(cabinetLink) {
		const match = cabinetLink.match(cabinetLinkPattern);
		return match ? match[2] : '';
	}

	exports.cabinetLinkPattern = cabinetLinkPattern;
	exports.extractCabinetId = extractCabinetId;

})(this.BX.Booking.Lib = this.BX.Booking.Lib || {});
//# sourceMappingURL=yandex-cabinet-link.bundle.js.map
