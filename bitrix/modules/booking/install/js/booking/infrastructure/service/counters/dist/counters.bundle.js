/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
this.BX.Booking.Infrastructure = this.BX.Booking.Infrastructure || {};
(function (exports, booking_lib_apiClient) {
	'use strict';

	function mapDtoToModel(dto) {
		return {
			total: dto.total,
			unConfirmed: dto.unConfirmed,
			delayed: dto.delayed,
			newYandexMaps: dto.newYandexMaps
		};
	}

	class CountersService {
		async get() {
			try {
				const dto = await booking_lib_apiClient.apiClient.get('Counters.get');
				return [null, mapDtoToModel(dto)];
			} catch (error) {
				return [error, null];
			}
		}
	}
	const countersService = new CountersService();

	exports.countersService = countersService;

})(this.BX.Booking.Infrastructure.Service = this.BX.Booking.Infrastructure.Service || {}, BX.Booking.Lib);
//# sourceMappingURL=counters.bundle.js.map
