/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
(function (exports, main_core, booking_const, booking_lib_store) {
	'use strict';

	const SETTINGS_EXTENSION = 'booking.feature.dictionary';
	class DictionaryFeature {
		async fetchData() {
			try {
				const settings = main_core.Extension.getSettings(SETTINGS_EXTENSION);
				const store = booking_lib_store.bookingStore.get();
				await Promise.all([store.dispatch(`${booking_const.Model.Dictionary}/setCounters`, settings.counters), store.dispatch(`${booking_const.Model.Dictionary}/setNotifications`, settings.notifications), store.dispatch(`${booking_const.Model.Dictionary}/setNotificationTemplates`, settings.notificationTemplateTypes), store.dispatch(`${booking_const.Model.Dictionary}/setPushCommands`, settings.pushCommands), store.dispatch(`${booking_const.Model.Dictionary}/setBookings`, settings.bookings)]);
			} catch (error) {
				console.error('BookingDictionaryGetRequest: error', error);
			}
		}
	}
	const dictionaryFeature = new DictionaryFeature();

	exports.dictionaryFeature = dictionaryFeature;

})(this.BX.Booking.Feature = this.BX.Booking.Feature || {}, BX, BX.Booking.Const, BX.Booking.Lib);
//# sourceMappingURL=dictionary.bundle.js.map
