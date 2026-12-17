/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
this.BX.Booking.Infrastructure = this.BX.Booking.Infrastructure || {};
(function (exports, booking_lib_apiClient) {
	'use strict';

	class OptionService {
		async set(optionName, value) {
			try {
				const request = {
					optionName,
					value
				};
				await booking_lib_apiClient.apiClient.post('Option.set', request);
				return [null, undefined];
			} catch (error) {
				return [error, null];
			}
		}
		async setBool(optionName, value) {
			try {
				const request = {
					optionName,
					value
				};
				await booking_lib_apiClient.apiClient.post('Option.setBool', request);
				return [null, undefined];
			} catch (error) {
				return [error, null];
			}
		}
	}
	const optionService = new OptionService();

	exports.optionService = optionService;

})(this.BX.Booking.Infrastructure.Service = this.BX.Booking.Infrastructure.Service || {}, BX.Booking.Lib);
//# sourceMappingURL=option.bundle.js.map
