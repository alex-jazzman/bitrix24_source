/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
(function (exports, booking_const, booking_lib_store, booking_infrastructure_service_waitListItem, booking_feature_mainPage) {
	'use strict';

	class WaitListFeature {
		async getById(id) {
			try {
				const [error, waitListItem] = await booking_infrastructure_service_waitListItem.waitListItemService.get(id);
				if (error !== null) {
					throw error;
				}
				await booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.WaitList}/upsert`, waitListItem);
			} catch (error) {
				console.error('WaitListFeature. getById error', error);
			}
		}
		async add(waitListItem) {
			const id = waitListItem.id;
			const $store = booking_lib_store.bookingStore.get();
			try {
				await $store.dispatch(`${booking_const.Model.WaitList}/add`, waitListItem);
				const [error, createdWaitListItem] = await booking_infrastructure_service_waitListItem.waitListItemService.add(waitListItem);
				if (error !== null) {
					throw error;
				}
				await $store.dispatch(`${booking_const.Model.Interface}/setAnimationPause`, true);
				await $store.dispatch(`${booking_const.Model.WaitList}/update`, {
					id,
					waitListItem: createdWaitListItem
				});
				void booking_feature_mainPage.mainPageFeature.fetchCounters();
				return {
					success: true,
					waitListItem: createdWaitListItem
				};
			} catch (error) {
				void $store.dispatch(`${booking_const.Model.WaitList}/delete`, id);
				console.error('WaitListFeature: add error', error);
				return {
					success: false
				};
			} finally {
				await $store.dispatch(`${booking_const.Model.Interface}/setAnimationPause`, false);
			}
		}
		async createFromBooking(bookingId, waitListItem) {
			const id = waitListItem.id;
			const $store = booking_lib_store.bookingStore.get();
			try {
				if ($store.getters[`${booking_const.Model.Interface}/isBookingCreatedFromEmbed`](bookingId)) {
					await $store.dispatch(`${booking_const.Model.Interface}/addCreatedFromEmbedWaitListItem`, bookingId);
				}
				await $store.dispatch(`${booking_const.Model.WaitList}/add`, waitListItem);
				const [error, createdWaitListItem] = await booking_infrastructure_service_waitListItem.waitListItemService.createFromBooking(bookingId);
				if (error !== null) {
					throw error;
				}
				await $store.dispatch(`${booking_const.Model.Interface}/setAnimationPause`, true);
				await Promise.all([$store.dispatch(`${booking_const.Model.WaitList}/update`, {
					id,
					waitListItem: createdWaitListItem
				}), $store.dispatch(`${booking_const.Model.Interface}/addCreatedFromEmbedWaitListItem`, createdWaitListItem.id)]);
				void booking_feature_mainPage.mainPageFeature.fetchCounters();
				return {
					success: true,
					waitListItem: createdWaitListItem
				};
			} catch (error) {
				void $store.dispatch(`${booking_const.Model.WaitList}/delete`, id);
				console.error('WaitListFeature: createFromBooking error', error);
				return {
					success: false
				};
			} finally {
				await $store.dispatch(`${booking_const.Model.Interface}/setAnimationPause`, false);
			}
		}
		async update(waitListItem) {
			const id = waitListItem.id;
			const $store = booking_lib_store.bookingStore.get();
			const waitListItemBeforeUpdate = {
				...$store.getters[`${booking_const.Model.WaitList}/getById`](id)
			};
			try {
				await $store.dispatch(`${booking_const.Model.WaitList}/update`, {
					id,
					waitListItem
				});
				const [error, updated] = await booking_infrastructure_service_waitListItem.waitListItemService.update(waitListItem);
				if (error !== null) {
					throw error;
				}
				const {
					waitListItem: updatedWaitListItem,
					clients
				} = updated;
				await $store.dispatch(`${booking_const.Model.WaitList}/update`, {
					id,
					waitListItem: updatedWaitListItem
				});
				await $store.dispatch(`${booking_const.Model.Clients}/upsertMany`, clients);
				void booking_feature_mainPage.mainPageFeature.fetchCounters();
			} catch (error) {
				void $store.dispatch(`${booking_const.Model.WaitList}/update`, {
					id,
					waitListItem: waitListItemBeforeUpdate
				});
				console.error('WaitListFeature: update error', error);
			}
		}
		async delete(id) {
			const $store = booking_lib_store.bookingStore.get();
			const waitListItem = {
				...$store.getters[`${booking_const.Model.WaitList}/getById`](id)
			};
			try {
				await $store.dispatch(`${booking_const.Model.WaitList}/delete`, id);
				const [error] = await booking_infrastructure_service_waitListItem.waitListItemService.delete(id);
				if (error !== null) {
					throw error;
				}
				await this.#onAfterDelete(id);
			} catch (error) {
				await $store.dispatch(`${booking_const.Model.WaitList}/upsert`, waitListItem);
				console.error('WaitListItemService. delete error', error);
			}
		}
		async deleteList(ids) {
			const $store = booking_lib_store.bookingStore.get();
			const collection = $store.state[booking_const.Model.WaitList].collection;
			const waitListItems = ids.map(id => id in collection ? {
				...collection[id]
			} : null).filter(waitListItem => waitListItem !== null);
			try {
				await $store.dispatch(`${booking_const.Model.WaitList}/deleteMany`, ids);
				const [error] = await booking_infrastructure_service_waitListItem.waitListItemService.deleteList(ids);
				if (error !== null) {
					throw error;
				}
				await Promise.all(ids.map(id => this.#onAfterDelete(id)));
			} catch (error) {
				await $store.dispatch(`${booking_const.Model.WaitList}/upsertMany`, waitListItems);
				console.error('WaitListFeature. Delete list error', error);
			}
		}
		applyPulledWaitListItem(waitListItemDto) {
			const {
				waitListItem,
				clients
			} = booking_infrastructure_service_waitListItem.waitListItemService.fromPullPayload(waitListItemDto);
			const $store = booking_lib_store.bookingStore.get();
			void Promise.all([$store.dispatch(`${booking_const.Model.WaitList}/upsert`, waitListItem), $store.dispatch(`${booking_const.Model.Clients}/upsertMany`, clients)]);
		}
		applyPulledWaitListItemDeletion(id) {
			const $store = booking_lib_store.bookingStore.get();
			void $store.dispatch(`${booking_const.Model.WaitList}/delete`, id);
			$store.commit(`${booking_const.Model.Interface}/addDeletingWaitListItemId`, id);
		}
		async #onAfterDelete(id) {
			const $store = booking_lib_store.bookingStore.get();
			const editingWaitListItemId = $store.getters[`${booking_const.Model.Interface}/editingWaitListItemId`];
			if (id === editingWaitListItemId) {
				await $store.dispatch(`${booking_const.Model.Interface}/setEditingWaitListItemId`, 0);
			}
			await $store.dispatch(`${booking_const.Model.Interface}/addDeletingWaitListItemId`, id);
		}
	}
	const waitListFeature = new WaitListFeature();

	exports.waitListFeature = waitListFeature;

})(this.BX.Booking.Feature = this.BX.Booking.Feature || {}, BX.Booking.Const, BX.Booking.Lib, BX.Booking.Infrastructure.Service, BX.Booking.Feature);
//# sourceMappingURL=wait-list.bundle.js.map
