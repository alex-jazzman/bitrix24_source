/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
(function (exports, booking_lib_store, booking_const, booking_feature_mainPage, booking_feature_favorites) {
	'use strict';

	/**
	 * Composition and order are independent: whoever changes the set of visible resources says
	 * nothing about their order, so a resource that already has a place keeps it and a resource
	 * without one goes to the tail.
	 *
	 * The callers hand over lists in an order of their own - the resource selector, for one,
	 * reports the dialog's selection, which is sorted by identifier.
	 */
	const keepPersonalOrder = (ids, order) => {
		const visible = new Set(ids);
		const placed = order.filter(id => visible.has(id));
		const placedIds = new Set(placed);
		return [...placed, ...ids.filter(id => !placedIds.has(id))];
	};

	/**
	 * The grid takes the new composition at once, laid out by the order it already shows. Only the
	 * server knows where a resource that comes back belongs - it hands out weights to visible resources
	 * alone - so whenever the composition grew, its answer replaces that first guess.
	 */
	async function hideResources(ids) {
		const store = booking_lib_store.bookingStore.get();
		const orderedIds = keepPersonalOrder(ids, store.getters[`${booking_const.Model.Favorites}/get`]);
		await store.dispatch(`${booking_const.Model.Interface}/setResourcesIds`, orderedIds);
		booking_feature_mainPage.mainPageFeature.clearCache(orderedIds);
		if (store.getters[`${booking_const.Model.Interface}/isEditingBookingMode`]) {
			await store.dispatch(`${booking_const.Model.Favorites}/set`, orderedIds);
			return;
		}
		const confirmedIds = await booking_feature_favorites.favoritesFeature.set(orderedIds);
		if (confirmedIds !== null) {
			await store.dispatch(`${booking_const.Model.Interface}/setResourcesIds`, confirmedIds);
		}
	}

	/**
	 * The filter narrows the grid down to the resources of the bookings it left, and it finds them in
	 * the order of those bookings. Only the composition is temporary: the slice is laid out by the
	 * personal order, and a resource that order does not know goes to the tail.
	 */
	async function showFilteredResources(ids) {
		const store = booking_lib_store.bookingStore.get();
		const orderedIds = keepPersonalOrder(ids, store.getters[`${booking_const.Model.Favorites}/get`]);
		await store.dispatch(`${booking_const.Model.Interface}/setResourcesIds`, orderedIds);
	}

	exports.hideResources = hideResources;
	exports.showFilteredResources = showFilteredResources;

})(this.BX.Booking.Lib = this.BX.Booking.Lib || {}, BX.Booking.Lib, BX.Booking.Const, BX.Booking.Feature, BX.Booking.Feature);
//# sourceMappingURL=resources.bundle.js.map
