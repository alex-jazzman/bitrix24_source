/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
this.BX.Booking.Infrastructure = this.BX.Booking.Infrastructure || {};
(function (exports, main_core, main_core_cache, booking_lib_apiClient, booking_const, booking_infrastructure_service_booking, booking_infrastructure_service_crmClient, booking_infrastructure_service_resource, booking_infrastructure_service_resourceType, booking_infrastructure_service_waitListItem) {
	'use strict';

	function mapResponseToData(response) {
		return {
			favoriteIds: extractFavoriteIds(response),
			bookings: extractBookings(response),
			resources: extractResources(response),
			resourceTypes: extractResourceTypes(response),
			waitListItems: extractWaitListItems(response),
			clients: extractClients(response),
			clientsProviderModuleId: response.clients.providerModuleId,
			counters: response.counters,
			isIntersectionForAll: response.isIntersectionForAll,
			shouldShowWhatsAppEmergency: response.shouldShowWhatsAppEmergency,
			aiCallBannerMode: response.aiCallBannerMode ?? null,
			catalogSkuEntityOptions: response.catalogSkuEntityOptions,
			senders: response.senders ?? []
		};
	}
	function mapCountersResponseToData(response) {
		return {
			clientStatistics: mapClientStatistics(response.clientStatistics),
			moneyStatistics: mapMoneyStatistics(response.moneyStatistics),
			counters: response.counters
		};
	}
	function mapTimezones(dtos) {
		return dtos.map(dto => ({
			timezoneId: dto.timezoneId,
			title: dto.title
		}));
	}
	function readStoredTimezones(storageValue) {
		if (main_core.Type.isStringFilled(storageValue)) {
			const timezones = JSON.parse(storageValue) || [];
			return main_core.Type.isArrayFilled(timezones) ? timezones : null;
		}
		return null;
	}
	function mapSaleChannels(dto) {
		return {
			formsMenu: dto.formsMenu,
			integrations: dto.integrations
		};
	}
	function mapClientStatistics(dto) {
		if (main_core.Type.isNumber(dto.total)) {
			return {
				total: dto.total,
				totalToday: dto.totalToday
			};
		}
		return {
			totalToday: dto.totalToday
		};
	}
	function mapMoneyStatistics(dto) {
		return {
			today: dto.today,
			month: dto.month
		};
	}
	function extractFavoriteIds(response) {
		return response.favorites.resources.map(resource => resource.id);
	}
	function extractBookings(response) {
		return response.bookings.map(booking => {
			return booking_infrastructure_service_booking.bookingService.fromDto(booking);
		});
	}
	function extractClients(response) {
		return [...extractRecentClients(response, booking_const.CrmEntity.Contact), ...extractRecentClients(response, booking_const.CrmEntity.Company), ...extractClientsFromItems(response.waitListItems), ...extractClientsFromItems(response.bookings)];
	}
	function extractRecentClients(response, code) {
		const module = response.clients.providerModuleId;
		if (!module) {
			return [];
		}
		const recent = response.clients.recent[code];
		return Object.values(recent).map(client => ({
			...client,
			type: {
				module,
				code
			}
		}));
	}
	function extractClientsFromItems(items) {
		return items.flatMap(({
			clients
		}) => clients.map(client => {
			return booking_infrastructure_service_crmClient.crmClientService.fromDto(client);
		}));
	}
	function extractResources(response) {
		const favoriteResources = response.favorites?.resources ?? [];
		const bookingResources = response.bookings.flatMap(({
			resources
		}) => resources);
		const result = {};
		[...favoriteResources, ...bookingResources].forEach(resourceDto => {
			result[String(resourceDto.id)] ??= booking_infrastructure_service_resource.resourceService.fromDto(resourceDto);
		});
		return Object.values(result);
	}
	function extractResourceTypes(response) {
		return response.resourceTypes.map(resourceTypeDto => {
			return booking_infrastructure_service_resourceType.resourceTypeService.fromDto(resourceTypeDto);
		});
	}
	function extractWaitListItems(response) {
		return response.waitListItems.map(waitListItemDto => {
			return booking_infrastructure_service_waitListItem.waitListItemService.fromDto(waitListItemDto);
		});
	}

	const TIMEZONES_STORAGE_KEY = 'bookingTimezones';
	class MainPageService {
		async get(request) {
			try {
				const response = await booking_lib_apiClient.apiClient.get('MainPage.get', request);
				return [null, mapResponseToData(response)];
			} catch (error) {
				return [error, null];
			}
		}
		async getForBooking(request) {
			try {
				const response = await booking_lib_apiClient.apiClient.get('MainPage.getForBooking', request);
				return [null, mapResponseToData(response)];
			} catch (error) {
				return [error, null];
			}
		}
		async getCounters() {
			try {
				const response = await booking_lib_apiClient.apiClient.get('MainPage.getCounters');
				return [null, mapCountersResponseToData(response)];
			} catch (error) {
				return [error, null];
			}
		}
		async getTimezones() {
			try {
				const cache = new main_core_cache.LocalStorageCache();
				const stored = readStoredTimezones(cache.get(TIMEZONES_STORAGE_KEY, null));
				if (main_core.Type.isArrayFilled(stored)) {
					return [null, stored];
				}
				const dtos = await booking_lib_apiClient.apiClient.get('MainPage.getTimezones');
				const timezones = mapTimezones(dtos);
				cache.set(TIMEZONES_STORAGE_KEY, timezones);
				return [null, timezones];
			} catch (error) {
				return [error, null];
			}
		}
		async activateDemo() {
			try {
				return [null, Boolean(await booking_lib_apiClient.apiClient.get('MainPage.activateDemo'))];
			} catch (error) {
				return [error, null];
			}
		}
		async getSaleChannels() {
			try {
				const dto = await booking_lib_apiClient.apiClient.post('MainPage.getSaleChannels', {});
				return [null, mapSaleChannels(dto)];
			} catch (error) {
				return [error, null];
			}
		}
	}
	const mainPageService = new MainPageService();

	exports.mainPageService = mainPageService;

})(this.BX.Booking.Infrastructure.Service = this.BX.Booking.Infrastructure.Service || {}, BX, BX.Cache, BX.Booking.Lib, BX.Booking.Const, BX.Booking.Infrastructure.Service, BX.Booking.Infrastructure.Service, BX.Booking.Infrastructure.Service, BX.Booking.Infrastructure.Service, BX.Booking.Infrastructure.Service);
//# sourceMappingURL=main-page.bundle.js.map
