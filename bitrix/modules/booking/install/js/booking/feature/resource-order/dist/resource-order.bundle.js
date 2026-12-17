/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
(function (exports, booking_const, booking_lib_store, booking_infrastructure_service_resourceOrder) {
	'use strict';

	const resolveMove = (resourceId, favoritesIds) => {
		const position = favoritesIds.indexOf(resourceId);
		if (position === -1) {
			return null;
		}
		return {
			resourceId,
			afterResourceId: position === 0 ? null : favoritesIds[position - 1]
		};
	};
	const reorderFavoritesIds = (favoritesIds, resourcesIds) => {
		const favorites = new Set(favoritesIds);
		const ranked = new Set(resourcesIds.filter(id => favorites.has(id)));
		return [...ranked, ...favoritesIds.filter(id => !ranked.has(id))];
	};
	const restoreOrder = (ids, order) => {
		const current = new Set(ids);
		const ranked = order.filter(id => current.has(id));
		const known = new Set(ranked);
		const restored = [...ids];
		let next = 0;
		ids.forEach((id, index) => {
			if (known.has(id)) {
				restored[index] = ranked[next];
				next += 1;
			}
		});
		return restored;
	};
	class ResourceOrderFeature {
		#saveChain = Promise.resolve();
		#pendingSaves = 0;
		#rollbackSnapshot = null;
		getSnapshot() {
			const store = booking_lib_store.bookingStore.get();
			return {
				favoritesIds: store.getters[`${booking_const.Model.Favorites}/get`],
				resourcesIds: store.state[booking_const.Model.Interface].resourcesIds
			};
		}
		moveResource(payload) {
			const store = booking_lib_store.bookingStore.get();
			const previousResourcesIds = store.state[booking_const.Model.Interface].resourcesIds;
			void store.dispatch(`${booking_const.Model.Interface}/moveResourceId`, payload);
			const resourcesIds = store.state[booking_const.Model.Interface].resourcesIds;
			if (resourcesIds === previousResourcesIds) {
				return;
			}
			void store.dispatch(`${booking_const.Model.Favorites}/set`, reorderFavoritesIds(store.getters[`${booking_const.Model.Favorites}/get`], resourcesIds));
		}
		save(snapshot, resourceId) {
			const order = this.getSnapshot();
			const move = resolveMove(resourceId, order.favoritesIds);
			if (move === null) {
				return Promise.resolve(false);
			}
			if (this.#pendingSaves === 0) {
				this.#rollbackSnapshot = snapshot;
			}
			this.#pendingSaves += 1;
			const saved = this.#saveChain.then(() => this.#send(move, order));
			this.#saveChain = saved.catch(() => {});
			return saved;
		}
		async #send(move, order) {
			try {
				if (this.#rollbackSnapshot === null) {
					return false;
				}
				const [error] = await booking_infrastructure_service_resourceOrder.resourceOrderService.moveResource(move.resourceId, move.afterResourceId);
				if (error !== null) {
					this.restore(this.#rollbackSnapshot);
					this.#rollbackSnapshot = null;
					throw error;
				}
				this.#rollbackSnapshot = order;
				return true;
			} finally {
				this.#pendingSaves -= 1;
			}
		}
		restore(snapshot) {
			const store = booking_lib_store.bookingStore.get();
			const current = this.getSnapshot();
			const resourcesIds = restoreOrder(current.resourcesIds, snapshot.resourcesIds);
			const favoritesIds = restoreOrder(current.favoritesIds, snapshot.favoritesIds);
			void store.dispatch(`${booking_const.Model.Interface}/setResourcesIds`, resourcesIds);
			void store.dispatch(`${booking_const.Model.Favorites}/set`, favoritesIds);
		}
	}
	const resourceOrderFeature = new ResourceOrderFeature();

	exports.resourceOrderFeature = resourceOrderFeature;

})(this.BX.Booking.Feature = this.BX.Booking.Feature || {}, BX.Booking.Const, BX.Booking.Lib, BX.Booking.Infrastructure.Service);
//# sourceMappingURL=resource-order.bundle.js.map
