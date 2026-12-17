/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
(function (exports, main_core, booking_const, booking_lib_store, booking_infrastructure_service_favorites) {
	'use strict';

	const holdsSameResources = (left, right) => {
		return left.length === right.length && left.every(id => right.includes(id));
	};
	class FavoritesFeature {
		async set(favoritesIds) {
			const store = booking_lib_store.bookingStore.get();
			const currentIds = store.getters[`${booking_const.Model.Favorites}/get`];
			const favoritesAdded = favoritesIds.filter(it => !currentIds.includes(it));
			const favoritesDeleted = currentIds.filter(it => !favoritesIds.includes(it));
			void store.dispatch(`${booking_const.Model.Favorites}/set`, favoritesIds);
			let confirmedIds = null;
			if (main_core.Type.isArrayFilled(favoritesAdded)) {
				confirmedIds = await this.add(favoritesAdded);
			}
			if (main_core.Type.isArrayFilled(favoritesDeleted)) {
				await this.delete(favoritesDeleted);
			}
			if (confirmedIds === null) {
				return null;
			}
			if (!holdsSameResources(store.getters[`${booking_const.Model.Favorites}/get`], favoritesIds)) {
				return null;
			}
			const order = confirmedIds.filter(id => favoritesIds.includes(id));
			await store.dispatch(`${booking_const.Model.Favorites}/set`, order);
			return order;
		}
		async add(favoritesIds) {
			if (!main_core.Type.isArrayFilled(favoritesIds)) {
				return null;
			}
			const [error, confirmedIds] = await booking_infrastructure_service_favorites.favoritesService.add(favoritesIds);
			if (error !== null) {
				console.error('FavoritesFeature: add error', error);
				return null;
			}
			return confirmedIds;
		}
		async delete(favoritesIds) {
			if (!main_core.Type.isArrayFilled(favoritesIds)) {
				return;
			}
			const [error] = await booking_infrastructure_service_favorites.favoritesService.delete(favoritesIds);
			if (error !== null) {
				console.error('FavoritesFeature: delete error', error);
			}
		}
	}
	const favoritesFeature = new FavoritesFeature();

	exports.favoritesFeature = favoritesFeature;

})(this.BX.Booking.Feature = this.BX.Booking.Feature || {}, BX, BX.Booking.Const, BX.Booking.Lib, BX.Booking.Infrastructure.Service);
//# sourceMappingURL=favorites.bundle.js.map
