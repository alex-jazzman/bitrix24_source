import { Type } from 'main.core';

import { Communication, Model } from 'booking.const';
import { bookingStore } from 'booking.lib.store';
import { aiCallBannerService } from 'booking.infrastructure.service.ai-call-banner';
import { mainPageService, type Timezone } from 'booking.infrastructure.service.main-page';
import { DatePeriod, type DatePeriodTs } from 'booking.lib.date-period';
import { resourcesDateCache } from 'booking.lib.resources-date-cache';
import { type BookingModel } from 'booking.model.bookings';

const COUNTERS_MIN_INTERVAL = 5000;
const NEVER_STARTED = Number.NEGATIVE_INFINITY;

export class MainPageFeature
{
	#dateCache: Set<number> = new Set();

	#minInterval: number;
	#inFlight: Promise<void> | null = null;
	#lastStartedAt: number = NEVER_STARTED;
	#pendingTimer: number | null = null;
	#pendingRequested: boolean = false;

	constructor(minInterval: number = COUNTERS_MIN_INTERVAL)
	{
		this.#minInterval = minInterval;
	}

	clearCache(ids: number[]): void
	{
		this.#dateCache = new Set(
			[...this.#dateCache].filter((date: number) => resourcesDateCache.isDateLoaded(date, ids)),
		);
	}

	async fetchData(datePeriod: DatePeriodTs): Promise<void>
	{
		const periodDates = DatePeriod.getDates(datePeriod);

		const isCachedDates = periodDates.every((dateTs: number): boolean => this.#dateCache.has(dateTs));
		if (isCachedDates)
		{
			return;
		}

		await this.loadData(datePeriod);

		for (const dateTs of periodDates)
		{
			this.#dateCache.add(dateTs);
		}
	}

	// Every method that writes to the store keeps its try/catch: the catch is also the failure
	// path of that write, so a failed request is routed into it.
	async loadData(datePeriod: DatePeriodTs): Promise<void>
	{
		try
		{
			if (bookingStore.get().getters[`${Model.Interface}/editingBookingId`] > 0)
			{
				await this.#requestDataForBooking(datePeriod);
			}
			else
			{
				await this.#requestData(datePeriod);
			}
		}
		catch (error)
		{
			console.error('BookingMainPageGetRequest: error', error);
		}
	}

	async #requestData(datePeriod: DatePeriodTs): Promise<void>
	{
		const [error, data] = await mainPageService.get({
			dateFromTs: datePeriod.fromTs,
			dateToTs: datePeriod.toTs,
		});

		if (error !== null)
		{
			throw error;
		}

		const favoriteIds = data.favoriteIds as number[];
		const $store = bookingStore.get();

		for (const dateTs of DatePeriod.getDates(datePeriod))
		{
			resourcesDateCache.upsertIds(dateTs, favoriteIds);
		}

		await Promise.all([
			$store.dispatch(`${Model.Favorites}/set`, favoriteIds),
			$store.dispatch(`${Model.Interface}/setResourcesIds`, favoriteIds),
			$store.dispatch(`${Model.Interface}/setIntersectionMode`, data.isIntersectionForAll),
			$store.dispatch(`${Model.Resources}/upsertMany`, data.resources),
			$store.dispatch(`${Model.ResourceTypes}/upsertMany`, data.resourceTypes),
			$store.dispatch(`${Model.Counters}/set`, data.counters),
			$store.dispatch(`${Model.Bookings}/upsertMany`, data.bookings),
			$store.dispatch(`${Model.WaitList}/upsertMany`, data.waitListItems),
			$store.dispatch(`${Model.Clients}/upsertMany`, data.clients),
			$store.dispatch(`${Model.Clients}/setProviderModuleId`, data.clientsProviderModuleId),
			$store.dispatch(
				`${Model.Interface}/setShouldShowWhatsAppEmergency`,
				data.shouldShowWhatsAppEmergency,
			),
			$store.dispatch(`${Model.Interface}/setAiCallBannerMode`, data.aiCallBannerMode),
			$store.dispatch(`${Model.Sku}/setCatalogSkuEntityOptions`, data.catalogSkuEntityOptions),
			$store.dispatch(`${Model.Notifications}/upsertManySenders`, data.senders),
		]);
	}

	async #requestDataForBooking(datePeriod: DatePeriodTs): Promise<void>
	{
		const $store = bookingStore.get();
		const bookingId = $store.getters[`${Model.Interface}/editingBookingId`];
		const resourcesIds = $store.getters[`${Model.Favorites}/get`];

		const [error, data] = await mainPageService.getForBooking({
			dateFromTs: datePeriod.fromTs,
			dateToTs: datePeriod.toTs,
			bookingId,
			resourcesIds,
		});

		if (error !== null)
		{
			throw error;
		}

		const promises = [
			$store.dispatch(`${Model.Interface}/setIntersectionMode`, data.isIntersectionForAll),
			$store.dispatch(`${Model.Resources}/upsertMany`, data.resources),
			$store.dispatch(`${Model.ResourceTypes}/upsertMany`, data.resourceTypes),
			$store.dispatch(`${Model.Counters}/set`, data.counters),
			$store.dispatch(`${Model.Bookings}/upsertMany`, data.bookings),
			$store.dispatch(`${Model.Clients}/upsertMany`, data.clients),
			$store.dispatch(`${Model.Clients}/setProviderModuleId`, data.clientsProviderModuleId),
			$store.dispatch(
				`${Model.Interface}/setShouldShowWhatsAppEmergency`,
				data.shouldShowWhatsAppEmergency,
			),
			$store.dispatch(`${Model.Notifications}/upsertManySenders`, data.senders),
		];

		const editingBooking = data.bookings
			.find((booking: BookingModel) => booking.id === bookingId)
		;

		if (!editingBooking)
		{
			promises.push(
				$store.dispatch(`${Model.Interface}/setEditingBookingId`, 0),
			);
		}

		let selectedResourcesIds = resourcesIds;
		if (editingBooking && resourcesIds.length === 0)
		{
			selectedResourcesIds = [editingBooking.resourcesIds[0]];

			promises.push(
				$store.dispatch(`${Model.Favorites}/set`, [editingBooking.resourcesIds[0]]),
				$store.dispatch(`${Model.Interface}/setResourcesIds`, [editingBooking.resourcesIds[0]]),
			);
		}

		const catalogSkuEntityOptions = $store.state[Model.Sku].catalogSkuEntityOptions;
		if (Type.isNull(catalogSkuEntityOptions) || Object.keys(catalogSkuEntityOptions).length === 0)
		{
			promises.push(
				$store.dispatch(`${Model.Sku}/setCatalogSkuEntityOptions`, data.catalogSkuEntityOptions),
			);
		}

		for (const dateTs of DatePeriod.getDates(datePeriod))
		{
			resourcesDateCache.upsertIds(dateTs, selectedResourcesIds);
		}

		await Promise.all(promises);
	}

	fetchCounters(): Promise<void>
	{
		if (this.#inFlight !== null)
		{
			// The answer in flight was assembled before this call, so joining it would lose the change:
			// remember the call and recount once the request is over.
			this.#pendingRequested = true;

			return this.#inFlight;
		}

		// A monotonic clock: a system clock moved backwards must not stretch the wait for the recount.
		const now = performance.now();
		const sinceLast = now - this.#lastStartedAt;

		if (sinceLast < this.#minInterval)
		{
			this.#schedulePending(this.#minInterval - sinceLast);

			return Promise.resolve();
		}

		this.#lastStartedAt = now;
		this.#inFlight = this.#loadCounters().finally(() => {
			this.#inFlight = null;

			if (this.#pendingRequested)
			{
				this.#pendingRequested = false;
				this.#schedulePending(this.#minInterval);
			}
		});

		return this.#inFlight;
	}

	#schedulePending(delay: number): void
	{
		if (this.#pendingTimer !== null)
		{
			return;
		}

		this.#pendingTimer = setTimeout(() => {
			this.#pendingTimer = null;

			void this.fetchCounters();
		}, delay);
	}

	async #loadCounters(): Promise<void>
	{
		try
		{
			const [error, data] = await mainPageService.getCounters();

			if (error !== null)
			{
				throw error;
			}

			const $store = bookingStore.get();

			// The total number of clients is optional in the answer. Only a number is written, the
			// same sign the mapper uses: while the total does not come, the value the board component
			// put into the store at page load has to stay.
			const totalClients = data.clientStatistics.total;
			const totalClientsWrites = Type.isNumber(totalClients)
				? [$store.dispatch(`${Model.Interface}/setTotalClients`, totalClients)]
				: []
			;

			await Promise.all([
				...totalClientsWrites,
				$store.dispatch(
					`${Model.Interface}/setTotalNewClientsToday`,
					data.clientStatistics.totalToday,
				),
				$store.dispatch(`${Model.Interface}/setMoneyStatistics`, data.moneyStatistics),
				$store.dispatch(`${Model.Counters}/set`, data.counters),
			]);
		}
		catch (error)
		{
			console.error('BookingMainPageGetCountersRequest: error', error);
		}
	}

	async activateDemo(): Promise<boolean>
	{
		const [error, response] = await mainPageService.activateDemo();

		if (error !== null)
		{
			console.error('BookingMainPageActivateDemoRequest: error', error);

			return false;
		}

		return response;
	}

	async switchAllToAiCall(): Promise<boolean>
	{
		try
		{
			const [error] = await aiCallBannerService.switchAllToAiCall();

			if (error !== null)
			{
				throw error;
			}

			const $store = bookingStore.get();

			void $store.dispatch(`${Model.Resources}/setSenderCodeForAll`, Communication.AiCall);
			void $store.dispatch(`${Model.ResourceTypes}/setSenderCodeForAll`, Communication.AiCall);

			return true;
		}
		catch (error)
		{
			console.error('BookingAiCallBannerSwitchAllToAiCallRequest: error', error);
		}

		return false;
	}

	async registerAiCallBannerShown(): Promise<boolean>
	{
		const [error] = await aiCallBannerService.registerShown();

		if (error !== null)
		{
			console.error('BookingAiCallBannerRegisterShownRequest: error', error);

			return false;
		}

		return true;
	}

	async getTimezones(): Promise<Timezone[] | undefined>
	{
		const [error, timezones] = await mainPageService.getTimezones();

		if (error !== null)
		{
			console.error('BookingMainPage.GetTimezonesRequest: error', error);

			return undefined;
		}

		return timezones;
	}
}

export const mainPageFeature: MainPageFeature = new MainPageFeature();
