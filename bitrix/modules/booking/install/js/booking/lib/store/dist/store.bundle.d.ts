/* eslint-disable */
type BookingVuexStore = BX.Vue3.Vuex.Store<Record<string, any>>;

declare namespace BX.Booking.Lib {
	const bookingStore: BookingStore;

	class BookingStore {
		set(store: BookingVuexStore): void;
		get(): BookingVuexStore;
	}
}
