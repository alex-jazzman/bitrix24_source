/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
(function (exports, booking_const, booking_lib_store, booking_infrastructure_service_counters, booking_feature_booking, booking_feature_calendar) {
	'use strict';

	class CountersFeature {
		async fetchData() {
			try {
				const [error, counters] = await booking_infrastructure_service_counters.countersService.get();
				if (error !== null) {
					throw error;
				}
				await booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.Counters}/set`, counters);
			} catch (error) {
				console.error('BookingCountersGetRequest: error', error);
			}
		}
		async applyPulledCountersUpdate(entityId) {
			await this.fetchData();
			await booking_feature_booking.bookingFeature.getById(entityId);
			if (this.#isFilterMode()) {
				return;
			}
			const forcePull = true;
			await booking_feature_calendar.calendarFeature.loadCounterMarks(this.#getViewDateTs(), forcePull);
		}
		#isFilterMode() {
			return booking_lib_store.bookingStore.get().getters[`${booking_const.Model.Filter}/isFilterMode`];
		}
		#getViewDateTs() {
			return booking_lib_store.bookingStore.get().getters[`${booking_const.Model.Interface}/viewDateTs`];
		}
	}
	const countersFeature = new CountersFeature();

	exports.countersFeature = countersFeature;

})(this.BX.Booking.Feature = this.BX.Booking.Feature || {}, BX.Booking.Const, BX.Booking.Lib, BX.Booking.Infrastructure.Service, BX.Booking.Feature, BX.Booking.Feature);
//# sourceMappingURL=counters.bundle.js.map
