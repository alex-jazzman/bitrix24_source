/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
(function (exports, main_core, booking_const, booking_lib_store, booking_infrastructure_service_aiCallBanner, booking_infrastructure_service_mainPage, booking_lib_datePeriod, booking_lib_resourcesDateCache) {
	'use strict';

	const COUNTERS_MIN_INTERVAL = 5000;
	const NEVER_STARTED = Number.NEGATIVE_INFINITY;
	class MainPageFeature {
		#dateCache = new Set();
		#minInterval;
		#inFlight = null;
		#lastStartedAt = NEVER_STARTED;
		#pendingTimer = null;
		#pendingRequested = false;
		constructor(minInterval = COUNTERS_MIN_INTERVAL) {
			this.#minInterval = minInterval;
		}
		clearCache(ids) {
			this.#dateCache = new Set([...this.#dateCache].filter(date => booking_lib_resourcesDateCache.resourcesDateCache.isDateLoaded(date, ids)));
		}
		async fetchData(datePeriod) {
			const periodDates = booking_lib_datePeriod.DatePeriod.getDates(datePeriod);
			const isCachedDates = periodDates.every(dateTs => this.#dateCache.has(dateTs));
			if (isCachedDates) {
				return;
			}
			await this.loadData(datePeriod);
			for (const dateTs of periodDates) {
				this.#dateCache.add(dateTs);
			}
		}
		async loadData(datePeriod) {
			try {
				if (booking_lib_store.bookingStore.get().getters[`${booking_const.Model.Interface}/editingBookingId`] > 0) {
					await this.#requestDataForBooking(datePeriod);
				} else {
					await this.#requestData(datePeriod);
				}
			} catch (error) {
				console.error('BookingMainPageGetRequest: error', error);
			}
		}
		async #requestData(datePeriod) {
			const [error, data] = await booking_infrastructure_service_mainPage.mainPageService.get({
				dateFromTs: datePeriod.fromTs,
				dateToTs: datePeriod.toTs
			});
			if (error !== null) {
				throw error;
			}
			const favoriteIds = data.favoriteIds;
			const $store = booking_lib_store.bookingStore.get();
			for (const dateTs of booking_lib_datePeriod.DatePeriod.getDates(datePeriod)) {
				booking_lib_resourcesDateCache.resourcesDateCache.upsertIds(dateTs, favoriteIds);
			}
			await Promise.all([$store.dispatch(`${booking_const.Model.Favorites}/set`, favoriteIds), $store.dispatch(`${booking_const.Model.Interface}/setResourcesIds`, favoriteIds), $store.dispatch(`${booking_const.Model.Interface}/setIntersectionMode`, data.isIntersectionForAll), $store.dispatch(`${booking_const.Model.Resources}/upsertMany`, data.resources), $store.dispatch(`${booking_const.Model.ResourceTypes}/upsertMany`, data.resourceTypes), $store.dispatch(`${booking_const.Model.Counters}/set`, data.counters), $store.dispatch(`${booking_const.Model.Bookings}/upsertMany`, data.bookings), $store.dispatch(`${booking_const.Model.WaitList}/upsertMany`, data.waitListItems), $store.dispatch(`${booking_const.Model.Clients}/upsertMany`, data.clients), $store.dispatch(`${booking_const.Model.Clients}/setProviderModuleId`, data.clientsProviderModuleId), $store.dispatch(`${booking_const.Model.Interface}/setShouldShowWhatsAppEmergency`, data.shouldShowWhatsAppEmergency), $store.dispatch(`${booking_const.Model.Interface}/setAiCallBannerMode`, data.aiCallBannerMode), $store.dispatch(`${booking_const.Model.Sku}/setCatalogSkuEntityOptions`, data.catalogSkuEntityOptions), $store.dispatch(`${booking_const.Model.Notifications}/upsertManySenders`, data.senders)]);
		}
		async #requestDataForBooking(datePeriod) {
			const $store = booking_lib_store.bookingStore.get();
			const bookingId = $store.getters[`${booking_const.Model.Interface}/editingBookingId`];
			const resourcesIds = $store.getters[`${booking_const.Model.Favorites}/get`];
			const [error, data] = await booking_infrastructure_service_mainPage.mainPageService.getForBooking({
				dateFromTs: datePeriod.fromTs,
				dateToTs: datePeriod.toTs,
				bookingId,
				resourcesIds
			});
			if (error !== null) {
				throw error;
			}
			const promises = [$store.dispatch(`${booking_const.Model.Interface}/setIntersectionMode`, data.isIntersectionForAll), $store.dispatch(`${booking_const.Model.Resources}/upsertMany`, data.resources), $store.dispatch(`${booking_const.Model.ResourceTypes}/upsertMany`, data.resourceTypes), $store.dispatch(`${booking_const.Model.Counters}/set`, data.counters), $store.dispatch(`${booking_const.Model.Bookings}/upsertMany`, data.bookings), $store.dispatch(`${booking_const.Model.Clients}/upsertMany`, data.clients), $store.dispatch(`${booking_const.Model.Clients}/setProviderModuleId`, data.clientsProviderModuleId), $store.dispatch(`${booking_const.Model.Interface}/setShouldShowWhatsAppEmergency`, data.shouldShowWhatsAppEmergency), $store.dispatch(`${booking_const.Model.Notifications}/upsertManySenders`, data.senders)];
			const editingBooking = data.bookings.find(booking => booking.id === bookingId);
			if (!editingBooking) {
				promises.push($store.dispatch(`${booking_const.Model.Interface}/setEditingBookingId`, 0));
			}
			let selectedResourcesIds = resourcesIds;
			if (editingBooking && resourcesIds.length === 0) {
				selectedResourcesIds = [editingBooking.resourcesIds[0]];
				promises.push($store.dispatch(`${booking_const.Model.Favorites}/set`, [editingBooking.resourcesIds[0]]), $store.dispatch(`${booking_const.Model.Interface}/setResourcesIds`, [editingBooking.resourcesIds[0]]));
			}
			const catalogSkuEntityOptions = $store.state[booking_const.Model.Sku].catalogSkuEntityOptions;
			if (main_core.Type.isNull(catalogSkuEntityOptions) || Object.keys(catalogSkuEntityOptions).length === 0) {
				promises.push($store.dispatch(`${booking_const.Model.Sku}/setCatalogSkuEntityOptions`, data.catalogSkuEntityOptions));
			}
			for (const dateTs of booking_lib_datePeriod.DatePeriod.getDates(datePeriod)) {
				booking_lib_resourcesDateCache.resourcesDateCache.upsertIds(dateTs, selectedResourcesIds);
			}
			await Promise.all(promises);
		}
		fetchCounters() {
			if (this.#inFlight !== null) {
				this.#pendingRequested = true;
				return this.#inFlight;
			}
			const now = performance.now();
			const sinceLast = now - this.#lastStartedAt;
			if (sinceLast < this.#minInterval) {
				this.#schedulePending(this.#minInterval - sinceLast);
				return Promise.resolve();
			}
			this.#lastStartedAt = now;
			this.#inFlight = this.#loadCounters().finally(() => {
				this.#inFlight = null;
				if (this.#pendingRequested) {
					this.#pendingRequested = false;
					this.#schedulePending(this.#minInterval);
				}
			});
			return this.#inFlight;
		}
		#schedulePending(delay) {
			if (this.#pendingTimer !== null) {
				return;
			}
			this.#pendingTimer = setTimeout(() => {
				this.#pendingTimer = null;
				void this.fetchCounters();
			}, delay);
		}
		async #loadCounters() {
			try {
				const [error, data] = await booking_infrastructure_service_mainPage.mainPageService.getCounters();
				if (error !== null) {
					throw error;
				}
				const $store = booking_lib_store.bookingStore.get();
				const totalClients = data.clientStatistics.total;
				const totalClientsWrites = main_core.Type.isNumber(totalClients) ? [$store.dispatch(`${booking_const.Model.Interface}/setTotalClients`, totalClients)] : [];
				await Promise.all([...totalClientsWrites, $store.dispatch(`${booking_const.Model.Interface}/setTotalNewClientsToday`, data.clientStatistics.totalToday), $store.dispatch(`${booking_const.Model.Interface}/setMoneyStatistics`, data.moneyStatistics), $store.dispatch(`${booking_const.Model.Counters}/set`, data.counters)]);
			} catch (error) {
				console.error('BookingMainPageGetCountersRequest: error', error);
			}
		}
		async activateDemo() {
			const [error, response] = await booking_infrastructure_service_mainPage.mainPageService.activateDemo();
			if (error !== null) {
				console.error('BookingMainPageActivateDemoRequest: error', error);
				return false;
			}
			return response;
		}
		async switchAllToAiCall() {
			try {
				const [error] = await booking_infrastructure_service_aiCallBanner.aiCallBannerService.switchAllToAiCall();
				if (error !== null) {
					throw error;
				}
				const $store = booking_lib_store.bookingStore.get();
				void $store.dispatch(`${booking_const.Model.Resources}/setSenderCodeForAll`, booking_const.Communication.AiCall);
				void $store.dispatch(`${booking_const.Model.ResourceTypes}/setSenderCodeForAll`, booking_const.Communication.AiCall);
				return true;
			} catch (error) {
				console.error('BookingAiCallBannerSwitchAllToAiCallRequest: error', error);
			}
			return false;
		}
		async registerAiCallBannerShown() {
			const [error] = await booking_infrastructure_service_aiCallBanner.aiCallBannerService.registerShown();
			if (error !== null) {
				console.error('BookingAiCallBannerRegisterShownRequest: error', error);
				return false;
			}
			return true;
		}
		async getTimezones() {
			const [error, timezones] = await booking_infrastructure_service_mainPage.mainPageService.getTimezones();
			if (error !== null) {
				console.error('BookingMainPage.GetTimezonesRequest: error', error);
				return undefined;
			}
			return timezones;
		}
	}
	const mainPageFeature = new MainPageFeature();

	exports.mainPageFeature = mainPageFeature;

})(this.BX.Booking.Feature = this.BX.Booking.Feature || {}, BX, BX.Booking.Const, BX.Booking.Lib, BX.Booking.Infrastructure.Service, BX.Booking.Infrastructure.Service, BX.Booking.Lib, BX.Booking.Lib);
//# sourceMappingURL=main-page.bundle.js.map
