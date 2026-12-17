/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
this.BX.Booking.Infrastructure = this.BX.Booking.Infrastructure || {};
(function (exports, booking_lib_apiClient) {
	'use strict';

	function mapDtoToModel(dto) {
		return {
			id: dto.id,
			resources: dto.resources || [],
			services: dto.services || [],
			client: dto.client,
			note: dto.note ?? ''
		};
	}

	class CalendarDataService {
		async bookingInfo(bookingId) {
			try {
				const request = {
					bookingId
				};
				const dto = await booking_lib_apiClient.apiClient.post('CalendarData.bookingInfo', request);
				return [null, mapDtoToModel(dto)];
			} catch (error) {
				return [error, null];
			}
		}
	}
	const calendarDataService = new CalendarDataService();

	exports.calendarDataService = calendarDataService;

})(this.BX.Booking.Infrastructure.Service = this.BX.Booking.Infrastructure.Service || {}, BX.Booking.Lib);
//# sourceMappingURL=calendar-data.bundle.js.map
