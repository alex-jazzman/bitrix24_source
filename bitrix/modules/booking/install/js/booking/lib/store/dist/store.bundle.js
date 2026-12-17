/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
(function (exports) {
	'use strict';

	class BookingStore {
		#store;
		set(store) {
			this.#store = store;
		}
		get() {
			return this.#store;
		}
	}
	const bookingStore = new BookingStore();

	exports.bookingStore = bookingStore;

})(this.BX.Booking.Lib = this.BX.Booking.Lib || {});
//# sourceMappingURL=store.bundle.js.map
