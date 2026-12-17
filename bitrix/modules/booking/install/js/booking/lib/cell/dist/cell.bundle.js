/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
(function (exports) {
	'use strict';

	function generateCellId(resourceId, fromTs, toTs) {
		return `${resourceId}-${fromTs}-${toTs}`;
	}

	exports.generateCellId = generateCellId;

})(this.BX.Booking.Lib = this.BX.Booking.Lib || {});
//# sourceMappingURL=cell.bundle.js.map
