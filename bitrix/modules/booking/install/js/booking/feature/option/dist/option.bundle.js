/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
(function (exports, booking_infrastructure_service_option) {
	'use strict';

	class OptionFeature {
		async set(optionName, value) {
			const [error] = await booking_infrastructure_service_option.optionService.set(optionName, value);
			if (error !== null) {
				throw error;
			}
		}
		async setBool(optionName, value) {
			const [error] = await booking_infrastructure_service_option.optionService.setBool(optionName, value);
			if (error !== null) {
				throw error;
			}
		}
	}
	const optionFeature = new OptionFeature();

	exports.optionFeature = optionFeature;

})(this.BX.Booking.Feature = this.BX.Booking.Feature || {}, BX.Booking.Infrastructure.Service);
//# sourceMappingURL=option.bundle.js.map
