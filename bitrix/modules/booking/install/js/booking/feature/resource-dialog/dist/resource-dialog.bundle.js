/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
(function (exports, main_core, booking_const, booking_lib_store, booking_infrastructure_service_resourceDialog, booking_lib_resourcesDateCache) {
	'use strict';

	class ResourceDialogFeature {
		#queryCache = [];
		async loadByIds(idsToLoad, dateTs) {
			try {
				const [error, data] = await booking_infrastructure_service_resourceDialog.resourceDialogService.loadByIds(idsToLoad, dateTs);
				if (error !== null) {
					throw error;
				}
				await this.#upsertLoadedData(data, dateTs);
			} catch (error) {
				console.error('ResourceDialogLoadByIdsRequest: error', error);
			}
		}
		async loadBySkuIds(idsToLoad, dateTs) {
			try {
				const [error, data] = await booking_infrastructure_service_resourceDialog.resourceDialogService.loadBySkuIds(idsToLoad, dateTs);
				if (error !== null) {
					throw error;
				}
				await this.#upsertLoadedData(data, dateTs);
			} catch (error) {
				console.error('ResourceDialogLoadBySkuIdsRequest: error', error);
			}
		}
		async fillDialog(dateTs) {
			try {
				const [error, data] = await booking_infrastructure_service_resourceDialog.resourceDialogService.fillDialog(dateTs);
				if (error !== null) {
					throw error;
				}
				await this.#upsertResponseData(data, dateTs);
			} catch (error) {
				console.error('ResourceDialogFillDialogRequest: error', error);
			}
		}
		async doSearch(query, dateTs, typeIds) {
			if (!main_core.Type.isStringFilled(query) && typeIds.length === 0) {
				return;
			}
			const fullQuery = `${query}-${typeIds.join('-')}`;
			if (this.#isQueryLoaded(fullQuery)) {
				return;
			}
			this.#queryCache.push(fullQuery);
			try {
				const [error, data] = await booking_infrastructure_service_resourceDialog.resourceDialogService.doSearch(query, dateTs, typeIds);
				if (error !== null) {
					throw error;
				}
				await this.#upsertResponseData(data, dateTs);
			} catch (error) {
				console.error('ResourceDialogDoSearchRequest: error', error);
			}
		}
		async getMainResources(options = {}) {
			try {
				const shortSlotsOnly = options.shortSlotsOnly === true;
				const [error, mainResources] = await booking_infrastructure_service_resourceDialog.resourceDialogService.getMainResources(shortSlotsOnly);
				if (error !== null) {
					throw error;
				}
				const {
					ids,
					resources
				} = mainResources;
				if (!shortSlotsOnly) {
					await booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.MainResources}/setMainResources`, ids);
				}
				await booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.Resources}/upsertMany`, resources);
				return resources;
			} catch (error) {
				console.error('ResourceDialogGetMainResources: error', error);
				return [];
			}
		}
		clearMainResourcesCache() {
			booking_infrastructure_service_resourceDialog.resourceDialogService.clearMainResourcesCache();
		}
		async #upsertLoadedData(data, dateTs) {
			if (data === null) {
				return;
			}
			await this.#upsertResponseData(data, dateTs);
		}
		async #upsertResponseData(data, dateTs) {
			const resources = data.resources;
			const resourceIds = resources.map(it => it.id);
			booking_lib_resourcesDateCache.resourcesDateCache.upsertIds(dateTs, resourceIds);
			await Promise.all([booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.Bookings}/upsertMany`, data.bookings), booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.Clients}/upsertMany`, data.clients), booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.Resources}/upsertMany`, resources)]);
		}
		#isQueryLoaded(query) {
			return this.#queryCache.some(it => query.startsWith(it));
		}
	}
	const resourceDialogFeature = new ResourceDialogFeature();

	exports.resourceDialogFeature = resourceDialogFeature;

})(this.BX.Booking.Feature = this.BX.Booking.Feature || {}, BX, BX.Booking.Const, BX.Booking.Lib, BX.Booking.Infrastructure.Service, BX.Booking.Lib);
//# sourceMappingURL=resource-dialog.bundle.js.map
