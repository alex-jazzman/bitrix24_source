import { Type } from 'main.core';

import { CrmEntity } from 'booking.const';
import { bookingService, type BookingDto } from 'booking.infrastructure.service.booking';
import { crmClientService, type ClientDto } from 'booking.infrastructure.service.crm-client';
import { resourceService, type ResourceDto } from 'booking.infrastructure.service.resource';
import { resourceTypeService, type ResourceTypeDto } from 'booking.infrastructure.service.resource-type';
import { waitListItemService, type WaitListItemDto } from 'booking.infrastructure.service.wait-list-item';
import { type BookingModel } from 'booking.model.bookings';
import { type ClientModel } from 'booking.model.clients';
import { type MoneyStatistics } from 'booking.model.interface';
import { type ResourceTypeModel } from 'booking.model.resource-types';
import { type ResourceModel } from 'booking.model.resources';
import { type WaitListItemModel } from 'booking.model.wait-list';

import {
	type ClientStatistics,
	type ClientStatisticsDto,
	type MainPageCountersData,
	type MainPageData,
	type MainPageGetCountersResponse,
	type MainPageGetResponse,
	type MoneyStatisticsDto,
	type RecentClientCode,
	type RecentClientDto,
	type SaleChannelsData,
	type SaleChannelsDto,
	type Timezone,
	type TimezoneDto,
} from './types';

export function mapResponseToData(response: MainPageGetResponse): MainPageData
{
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
		senders: response.senders ?? [],
	};
}

export function mapCountersResponseToData(response: MainPageGetCountersResponse): MainPageCountersData
{
	return {
		clientStatistics: mapClientStatistics(response.clientStatistics),
		moneyStatistics: mapMoneyStatistics(response.moneyStatistics),
		counters: response.counters,
	};
}

export function mapTimezones(dtos: TimezoneDto[]): Timezone[]
{
	return dtos.map((dto: TimezoneDto): Timezone => ({
		timezoneId: dto.timezoneId,
		title: dto.title,
	}));
}

export function readStoredTimezones(storageValue: unknown): Timezone[] | null
{
	if (Type.isStringFilled(storageValue))
	{
		const timezones: Timezone[] = JSON.parse(storageValue as string) || [];

		return Type.isArrayFilled(timezones) ? timezones : null;
	}

	return null;
}

export function mapSaleChannels(dto: SaleChannelsDto): SaleChannelsData
{
	return {
		formsMenu: dto.formsMenu,
		integrations: dto.integrations,
	};
}

// The total is optional in the answer: a total that is not a number stays absent here, so that no
// reader of the data mistakes it for a value.
function mapClientStatistics(dto: ClientStatisticsDto): ClientStatistics
{
	if (Type.isNumber(dto.total))
	{
		return {
			total: dto.total,
			totalToday: dto.totalToday,
		};
	}

	return { totalToday: dto.totalToday };
}

function mapMoneyStatistics(dto: MoneyStatisticsDto): MoneyStatistics
{
	return {
		today: dto.today,
		month: dto.month,
	};
}

function extractFavoriteIds(response: MainPageGetResponse): (number | null)[]
{
	return response.favorites.resources.map((resource: ResourceDto) => resource.id);
}

function extractBookings(response: MainPageGetResponse): BookingModel[]
{
	return response.bookings.map((booking: BookingDto): BookingModel => {
		return bookingService.fromDto(booking);
	});
}

function extractClients(response: MainPageGetResponse): (ClientModel | null)[]
{
	return [
		...extractRecentClients(response, CrmEntity.Contact),
		...extractRecentClients(response, CrmEntity.Company),
		...extractClientsFromItems(response.waitListItems),
		...extractClientsFromItems(response.bookings),
	];
}

function extractRecentClients(response: MainPageGetResponse, code: RecentClientCode): ClientModel[]
{
	const module = response.clients.providerModuleId;
	if (!module)
	{
		return [];
	}

	const recent: Record<number, RecentClientDto> = response.clients.recent[code];

	return Object.values(recent).map((client: RecentClientDto): ClientModel => ({
		...client,
		type: { module, code },
	} as ClientModel));
}

function extractClientsFromItems(items: { clients: ClientDto[] }[]): (ClientModel | null)[]
{
	return items.flatMap(({ clients }) => clients.map((client: ClientDto): ClientModel | null => {
		return crmClientService.fromDto(client);
	}));
}

function extractResources(response: MainPageGetResponse): ResourceModel[]
{
	const favoriteResources = response.favorites?.resources ?? [];
	const bookingResources = response.bookings.flatMap(({ resources }) => resources);

	const result: Record<string, ResourceModel> = {};
	[...favoriteResources, ...bookingResources].forEach((resourceDto: ResourceDto) => {
		result[String(resourceDto.id)] ??= resourceService.fromDto(resourceDto);
	});

	return Object.values(result);
}

function extractResourceTypes(response: MainPageGetResponse): ResourceTypeModel[]
{
	return response.resourceTypes.map((resourceTypeDto: ResourceTypeDto): ResourceTypeModel => {
		return resourceTypeService.fromDto(resourceTypeDto);
	});
}

function extractWaitListItems(response: MainPageGetResponse): WaitListItemModel[]
{
	return response.waitListItems.map((waitListItemDto: WaitListItemDto): WaitListItemModel => {
		return waitListItemService.fromDto(waitListItemDto);
	});
}
