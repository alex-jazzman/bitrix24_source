/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
(function (exports, booking_const, booking_lib_store, booking_infrastructure_service_calendarData) {
	'use strict';

	class CalendarDataFeature {
		async loadBookingInfo(bookingId) {
			try {
				const [error, bookingInfo] = await booking_infrastructure_service_calendarData.calendarDataService.bookingInfo(bookingId);
				if (error !== null) {
					throw error;
				}
				await booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.BookingInfo}/setBookingInfo`, bookingInfo);
			} catch (error) {
				console.error('CalendarDataFeature. Load booking info error', error);
			}
		}
	}
	const calendarDataFeature = new CalendarDataFeature();

	exports.CalendarDataFeature = CalendarDataFeature;
	exports.calendarDataFeature = calendarDataFeature;

})(this.BX.Booking.Feature = this.BX.Booking.Feature || {}, BX.Booking.Const, BX.Booking.Lib, BX.Booking.Infrastructure.Service);
//# sourceMappingURL=calendar-data.bundle.js.map
