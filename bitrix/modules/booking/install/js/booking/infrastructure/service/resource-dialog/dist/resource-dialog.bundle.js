/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
this.BX.Booking.Infrastructure = this.BX.Booking.Infrastructure || {};
(function (exports, main_core, booking_lib_apiClient, booking_lib_requestCache, booking_infrastructure_service_booking, booking_infrastructure_service_crmClient, booking_infrastructure_service_resource) {
	'use strict';

	class DateBatches {
		#batches = {};
		pendingIds(dateTs, idsToLoad) {
			const requestedIds = new Set(Object.keys(this.#ofDate(dateTs)).flatMap(key => key.split(',')).map(id => Number(id)));
			return idsToLoad.filter(id => !requestedIds.has(id));
		}
		add(dateTs, ids, request) {
			this.#ofDate(dateTs)[ids.join(',')] = request;
			return request;
		}
		all(dateTs) {
			return Promise.all(Object.values(this.#ofDate(dateTs)));
		}
		#ofDate(dateTs) {
			this.#batches[dateTs] ??= {};
			return this.#batches[dateTs];
		}
	}

	function mapResponseToData(response) {
		return {
			bookings: getBookings(response),
			clients: getClients(response),
			resources: getResources(response)
		};
	}
	function mapMainResourcesToData(resourceDtos) {
		return {
			ids: getMainResourceIds(resourceDtos),
			resources: resourceDtos.map(resourceDto => booking_infrastructure_service_resource.resourceService.fromDto(resourceDto))
		};
	}
	function getBookings(response) {
		return response.bookings.map(booking => {
			return booking_infrastructure_service_booking.bookingService.fromDto(booking);
		});
	}
	function getClients(response) {
		return response.bookings.flatMap(({
			clients
		}) => clients.map(client => {
			return booking_infrastructure_service_crmClient.crmClientService.fromDto(client);
		}));
	}
	function getResources(response) {
		return response.resources.map(resource => {
			return booking_infrastructure_service_resource.resourceService.fromDto(resource);
		});
	}
	function getMainResourceIds(resources) {
		return resources.map(resource => resource.id);
	}

	class ResourceDialogService {
		#byIdsBatches = new DateBatches();
		#bySkuIdsBatches = new DateBatches();
		#mainResourcesRequests = new booking_lib_requestCache.RequestCache();
		async loadByIds(ids, dateTs) {
			try {
				const data = await this.#loadBatch(this.#byIdsBatches, ids, dateTs, batchIds => this.#requestByIds(batchIds, dateTs));
				return [null, data];
			} catch (error) {
				return [error, null];
			}
		}
		async loadBySkuIds(ids, dateTs) {
			try {
				const data = await this.#loadBatch(this.#bySkuIdsBatches, ids, dateTs, batchIds => this.#requestBySkuIds(batchIds, dateTs));
				return [null, data];
			} catch (error) {
				return [error, null];
			}
		}
		async fillDialog(dateTs) {
			try {
				const response = await booking_lib_apiClient.apiClient.post('ResourceDialog.fillDialog', {
					dateTs
				});
				return [null, mapResponseToData(response)];
			} catch (error) {
				return [error, null];
			}
		}
		async doSearch(query, dateTs, typeIds) {
			try {
				const response = await booking_lib_apiClient.apiClient.post('ResourceDialog.doSearch', {
					query,
					dateTs,
					typeIds
				});
				return [null, mapResponseToData(response)];
			} catch (error) {
				return [error, null];
			}
		}
		getMainResources(shortSlotsOnly) {
			return this.#mainResourcesRequests.get(String(shortSlotsOnly), () => this.#requestMainResources(shortSlotsOnly));
		}
		clearMainResourcesCache() {
			this.#mainResourcesRequests.clear();
		}
		async #loadBatch(batches, idsToLoad, dateTs, request) {
			const ids = batches.pendingIds(dateTs, idsToLoad);
			if (!main_core.Type.isArrayFilled(ids)) {
				await batches.all(dateTs);
				return null;
			}
			return batches.add(dateTs, ids, request(ids));
		}
		async #requestByIds(ids, dateTs) {
			const response = await booking_lib_apiClient.apiClient.post('ResourceDialog.loadByIds', {
				ids,
				dateTs
			});
			return mapResponseToData(response);
		}
		async #requestBySkuIds(ids, dateTs) {
			const response = await booking_lib_apiClient.apiClient.post('ResourceDialog.loadBySkuIds', {
				ids,
				dateTs
			});
			return mapResponseToData(response);
		}
		async #requestMainResources(shortSlotsOnly) {
			try {
				const resourceDtos = await booking_lib_apiClient.apiClient.post('ResourceDialog.getMainResources', {
					shortSlotsOnly
				});
				return [null, mapMainResourcesToData(resourceDtos)];
			} catch (error) {
				return [error, null];
			}
		}
	}
	const resourceDialogService = new ResourceDialogService();

	exports.resourceDialogService = resourceDialogService;

})(this.BX.Booking.Infrastructure.Service = this.BX.Booking.Infrastructure.Service || {}, BX, BX.Booking.Lib, BX.Booking.Lib, BX.Booking.Infrastructure.Service, BX.Booking.Infrastructure.Service, BX.Booking.Infrastructure.Service);
//# sourceMappingURL=resource-dialog.bundle.js.map
