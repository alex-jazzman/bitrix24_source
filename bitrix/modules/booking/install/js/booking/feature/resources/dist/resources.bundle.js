/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
(function (exports, booking_const, booking_lib_deepToRaw, booking_lib_store, booking_infrastructure_service_resource, booking_infrastructure_service_resourceSkuRelations) {
	'use strict';

	exports.SetUnavailabilityOutcome = void 0;
	(function (SetUnavailabilityOutcome) {
		SetUnavailabilityOutcome["Done"] = "done";
		SetUnavailabilityOutcome["PeriodNotEmpty"] = "period-not-empty";
		SetUnavailabilityOutcome["Failed"] = "failed";
	})(exports.SetUnavailabilityOutcome || (exports.SetUnavailabilityOutcome = {}));

	const TRIAL_POPUP_DELAY = 2000;
	const PeriodNotEmptyCode = 'BOOKING_RESOURCE_PERIOD_NOT_EMPTY';
	function isPeriodNotEmptyRefusal(error) {
		const errors = error?.errors;
		return Array.isArray(errors) && errors.some(item => item?.code === PeriodNotEmptyCode);
	}
	function replaceResourceId(resourcesIds, resourceId, targetResourceId) {
		const holdsTarget = resourcesIds.includes(targetResourceId);
		return resourcesIds.flatMap(id => {
			if (id !== resourceId) {
				return [id];
			}
			return holdsTarget ? [] : [targetResourceId];
		});
	}
	class ResourceFeature {
		async add(resource, sourceResourceId = null) {
			try {
				const [error, createdResource] = await booking_infrastructure_service_resource.resourceService.add(resource, sourceResourceId);
				if (error !== null) {
					throw error;
				}
				const store = booking_lib_store.bookingStore.get();
				store.commit(`${booking_const.Model.Resources}/upsert`, createdResource);
				if (createdResource.isMain) {
					await store.dispatch(`${booking_const.Model.Favorites}/add`, createdResource.id);
				}
				if (store.getters[`${booking_const.Model.Interface}/canTurnOnTrial`]) {
					void this.#turnOnTrial();
				}
				this.#updateResourcesFromFavorites();
				return createdResource;
			} catch (error) {
				console.error('ResourceFeature: add error', error);
				return error;
			}
		}
		async update(resource) {
			const id = resource.id;
			const resourceBeforeUpdate = {
				...booking_lib_store.bookingStore.get().getters[`${booking_const.Model.Resources}/getById`](id)
			};
			try {
				const [error, updatedResource] = await booking_infrastructure_service_resource.resourceService.update(resource);
				if (error !== null) {
					throw error;
				}
				const store = booking_lib_store.bookingStore.get();
				store.commit(`${booking_const.Model.Resources}/upsert`, updatedResource);
				if (resourceBeforeUpdate.isMain && !updatedResource.isMain) {
					await store.dispatch(`${booking_const.Model.Favorites}/delete`, id);
				}
				this.#updateResourcesFromFavorites();
				return updatedResource;
			} catch (error) {
				console.error('ResourceFeature: update error', error);
				return error;
			}
		}
		async delete(resourceId, withFutureBookings = false) {
			try {
				const [error, deleteResult] = withFutureBookings ? await booking_infrastructure_service_resource.resourceService.forceDelete(resourceId) : await booking_infrastructure_service_resource.resourceService.delete(resourceId);
				if (error !== null) {
					throw error;
				}
				const {
					removedBookingIds
				} = deleteResult;
				const store = booking_lib_store.bookingStore.get();
				const updateStoreActions = [store.dispatch(`${booking_const.Model.Resources}/delete`, resourceId), store.dispatch(`${booking_const.Model.Favorites}/delete`, resourceId), store.dispatch(`${booking_const.Model.Interface}/deleteResourceId`, resourceId), store.dispatch(`${booking_const.Model.Interface}/removeDeletingResource`, resourceId)];
				if (removedBookingIds) {
					updateStoreActions.push(store.dispatch(`${booking_const.Model.Bookings}/deleteMany`, removedBookingIds));
				}
				await Promise.all(updateStoreActions);
			} catch (error) {
				console.error('ResourceFeature: delete error', error);
			}
		}
		async hasFutureBookings(resourceId) {
			const [error, hasBookings] = await booking_infrastructure_service_resource.resourceService.hasFutureBookings(resourceId);
			if (error !== null) {
				throw error;
			}
			return hasBookings;
		}
		async hasBookingsInPeriod(resourceId, fromTs, untilTs) {
			const [error, hasBookings] = await booking_infrastructure_service_resource.resourceService.hasBookingsInPeriod({
				resourceId,
				fromTs,
				untilTs
			});
			if (error !== null) {
				throw error;
			}
			return hasBookings;
		}
		async countBookingsInPeriod(resourceId, fromTs, untilTs) {
			const [error, result] = await booking_infrastructure_service_resource.resourceService.countBookingsInPeriod({
				resourceId,
				fromTs,
				untilTs
			});
			if (error !== null) {
				throw error;
			}
			return result;
		}
		async setUnavailability(resourceId, fromTs, untilTs) {
			const [error] = await booking_infrastructure_service_resource.resourceService.setUnavailability({
				resourceId,
				fromTs,
				untilTs
			});
			if (error !== null) {
				if (isPeriodNotEmptyRefusal(error)) {
					return exports.SetUnavailabilityOutcome.PeriodNotEmpty;
				}
				console.error('ResourceFeature: setUnavailability error', error);
				return exports.SetUnavailabilityOutcome.Failed;
			}
			this.applyUnavailability(resourceId, fromTs, untilTs);
			return exports.SetUnavailabilityOutcome.Done;
		}
		async transferBookingsChunk(request) {
			const [error, chunk] = await booking_infrastructure_service_resource.resourceService.transferBookingsChunk(request);
			if (error !== null) {
				console.error('ResourceFeature: transferBookingsChunk error', error);
				return null;
			}
			await this.#applyTransferredBookings(chunk.transferredBookingIds, request);
			return {
				processed: chunk.transferredBookingIds.length + chunk.conflictedBookingIds.length,
				applied: chunk.transferredBookingIds.length,
				cursor: chunk.afterBookingId,
				fromTs: chunk.fromTs,
				isDone: chunk.isDone
			};
		}
		async removeBookingsChunk(request) {
			const [error, chunk] = await booking_infrastructure_service_resource.resourceService.forceSetUnavailabilityChunk(request);
			if (chunk !== null) {
				await this.#applyRemovedBookings(chunk.removedBookingIds);
			}
			if (error !== null) {
				console.error('ResourceFeature: removeBookingsChunk error', error);
				return null;
			}
			return {
				processed: chunk.removedBookingIds.length,
				applied: chunk.removedBookingIds.length,
				cursor: chunk.afterBookingId,
				fromTs: chunk.fromTs,
				isDone: chunk.isDone
			};
		}
		async clearUnavailability(resourceId) {
			const [error] = await booking_infrastructure_service_resource.resourceService.clearUnavailability(resourceId);
			if (error !== null) {
				console.error('ResourceFeature: clearUnavailability error', error);
				return false;
			}
			this.applyUnavailability(resourceId, null, null);
			return true;
		}
		applyUnavailability(resourceId, unavailableFrom, unavailableUntil) {
			const store = booking_lib_store.bookingStore.get();
			const resource = store.getters[`${booking_const.Model.Resources}/getById`](resourceId);
			if (!resource) {
				return;
			}
			void store.dispatch(`${booking_const.Model.Resources}/upsert`, booking_lib_deepToRaw.deepToRaw({
				...resource,
				unavailableFrom,
				unavailableUntil
			}));
		}
		async loadResourceSkuRelations() {
			try {
				const [error, resourcesSkuRelationsModel] = await booking_infrastructure_service_resourceSkuRelations.resourceSkuRelationsService.get();
				if (error !== null) {
					throw error;
				}
				await booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.Resources}/setResourcesSkuRelations`, resourcesSkuRelationsModel);
			} catch (error) {
				console.error('BookingLoadResourceSkuRelations: error', error);
			}
		}
		async updateResourceSkuRelations(resources) {
			try {
				const [error] = await booking_infrastructure_service_resourceSkuRelations.resourceSkuRelationsService.save(resources);
				if (error !== null) {
					throw error;
				}
				await booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.Sku}/setReloadRelations`, true);
			} catch (error) {
				console.error('ResourceFeature updateResourceSkuRelations API error:', error);
			}
		}
		async applyPulledNewResource(resourceDto) {
			const resource = booking_infrastructure_service_resource.resourceService.fromDto(resourceDto);
			await booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.Resources}/upsert`, resource);
			if (resource.isMain) {
				await booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.Favorites}/addMany`, [resource.id]);
			}
			this.#updateResourcesFromFavorites();
		}
		applyPulledResource(resourceDto) {
			void booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.Resources}/upsert`, booking_infrastructure_service_resource.resourceService.fromDto(resourceDto));
		}
		applyPulledResourceDeletion(id) {
			const store = booking_lib_store.bookingStore.get();
			void Promise.all([store.dispatch(`${booking_const.Model.Resources}/delete`, id), store.dispatch(`${booking_const.Model.Favorites}/delete`, id), store.dispatch(`${booking_const.Model.Interface}/deleteResourceId`, id)]);
		}
		async #applyRemovedBookings(bookingIds) {
			if (bookingIds.length === 0) {
				return;
			}
			const store = booking_lib_store.bookingStore.get();
			await Promise.all([store.dispatch(`${booking_const.Model.Bookings}/deleteMany`, bookingIds), store.dispatch(`${booking_const.Model.Interface}/removeDeletingBooking`, bookingIds)]);
		}
		async #applyTransferredBookings(bookingIds, {
			resourceId,
			targetResourceId
		}) {
			const store = booking_lib_store.bookingStore.get();
			const getById = store.getters[`${booking_const.Model.Bookings}/getById`];
			const transferred = bookingIds.map(bookingId => getById(bookingId)).filter(booking => Boolean(booking)).map(booking => ({
				id: booking.id,
				resourcesIds: replaceResourceId(booking.resourcesIds, resourceId, targetResourceId)
			}));
			if (transferred.length > 0) {
				await store.dispatch(`${booking_const.Model.Bookings}/upsertMany`, transferred);
			}
		}
		#updateResourcesFromFavorites() {
			const store = booking_lib_store.bookingStore.get();
			if (store.getters[`${booking_const.Model.Filter}/isFilterMode`]) {
				return;
			}
			void store.dispatch(`${booking_const.Model.Interface}/setResourcesIds`, store.getters[`${booking_const.Model.Favorites}/get`]);
		}
		async #turnOnTrial() {
			const store = booking_lib_store.bookingStore.get();
			await Promise.all([store.dispatch(`${booking_const.Model.Interface}/setCanTurnOnTrial`, false), store.dispatch(`${booking_const.Model.Interface}/setIsFeatureEnabled`, true)]);
			await new Promise(resolve => {
				setTimeout(resolve, TRIAL_POPUP_DELAY);
			});
			await store.dispatch(`${booking_const.Model.Interface}/setIsShownTrialPopup`, true);
		}
	}
	const resourceFeature = new ResourceFeature();

	exports.resourceFeature = resourceFeature;

})(this.BX.Booking.Feature = this.BX.Booking.Feature || {}, BX.Booking.Const, BX.Booking.Lib, BX.Booking.Lib, BX.Booking.Infrastructure.Service, BX.Booking.Infrastructure.Service);
//# sourceMappingURL=resources.bundle.js.map
