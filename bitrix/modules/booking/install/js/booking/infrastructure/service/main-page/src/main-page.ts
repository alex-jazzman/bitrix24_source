import { Type } from 'main.core';
import { LocalStorageCache } from 'main.core.cache';

import { type ServiceResult } from 'booking.const';
import { apiClient } from 'booking.lib.api-client';

import {
	mapCountersResponseToData,
	mapResponseToData,
	mapSaleChannels,
	mapTimezones,
	readStoredTimezones,
} from './mappers';
import {
	type MainPageCountersData,
	type MainPageData,
	type MainPageGetCountersResponse,
	type MainPageGetForBookingRequest,
	type MainPageGetRequest,
	type MainPageGetResponse,
	type SaleChannelsData,
	type SaleChannelsDto,
	type Timezone,
	type TimezoneDto,
} from './types';

const TIMEZONES_STORAGE_KEY = 'bookingTimezones';

export class MainPageService
{
	async get(request: MainPageGetRequest): Promise<ServiceResult<MainPageData>>
	{
		try
		{
			const response: MainPageGetResponse = await apiClient.get('MainPage.get', request);

			return [null, mapResponseToData(response)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async getForBooking(request: MainPageGetForBookingRequest): Promise<ServiceResult<MainPageData>>
	{
		try
		{
			const response: MainPageGetResponse = await apiClient.get('MainPage.getForBooking', request);

			return [null, mapResponseToData(response)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async getCounters(): Promise<ServiceResult<MainPageCountersData>>
	{
		try
		{
			const response: MainPageGetCountersResponse = await apiClient.get('MainPage.getCounters');

			return [null, mapCountersResponseToData(response)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	/**
	 * The list of timezones never changes for a portal, so the answer of the server
	 * outlives the page it was asked from. The cache is built per call on purpose:
	 * its storage remembers the whole stack of localStorage after the first read.
	 */
	async getTimezones(): Promise<ServiceResult<Timezone[]>>
	{
		try
		{
			const cache = new LocalStorageCache();
			const stored = readStoredTimezones(cache.get(TIMEZONES_STORAGE_KEY, null));
			if (Type.isArrayFilled(stored))
			{
				return [null, stored as Timezone[]];
			}

			const dtos: TimezoneDto[] = await apiClient.get('MainPage.getTimezones');
			const timezones = mapTimezones(dtos);

			cache.set(TIMEZONES_STORAGE_KEY, timezones);

			return [null, timezones];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async activateDemo(): Promise<ServiceResult<boolean>>
	{
		try
		{
			return [null, Boolean(await apiClient.get('MainPage.activateDemo'))];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async getSaleChannels(): Promise<ServiceResult<SaleChannelsData>>
	{
		try
		{
			const dto: SaleChannelsDto = await apiClient.post('MainPage.getSaleChannels', {});

			return [null, mapSaleChannels(dto)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}
}

export const mainPageService: MainPageService = new MainPageService();
