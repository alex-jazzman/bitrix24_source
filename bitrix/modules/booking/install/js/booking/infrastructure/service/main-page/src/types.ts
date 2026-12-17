import { type AiCallBannerMode, type CrmEntity } from 'booking.const';
import { type BookingDto } from 'booking.infrastructure.service.booking';
import { type ResourceDto } from 'booking.infrastructure.service.resource';
import { type ResourceTypeDto } from 'booking.infrastructure.service.resource-type';
import { type WaitListItemDto } from 'booking.infrastructure.service.wait-list-item';
import { type BookingModel } from 'booking.model.bookings';
import { type ClientModel } from 'booking.model.clients';
import { type CountersModel } from 'booking.model.counters';
import { type MoneyStatistics } from 'booking.model.interface';
import { type NotificationsSenderModel } from 'booking.model.notifications';
import { type ResourceTypeModel } from 'booking.model.resource-types';
import { type ResourceModel } from 'booking.model.resources';
import { type FormsMenu, type IntegrationItem } from 'booking.model.sale-channels';
import { type CatalogSkuEntityOptions } from 'booking.model.sku';
import { type WaitListItemModel } from 'booking.model.wait-list';

export type MainPageGetRequest = {
	dateFromTs: number,
	dateToTs: number,
};

export type MainPageGetForBookingRequest = MainPageGetRequest & {
	bookingId: number,
	resourcesIds: number[],
};

export type RecentClientDto = {
	id: number,
	name?: string,
	image?: string,
	contactId?: number | null,
	phones: string[],
	emails: string[],
	isReturning?: boolean,
};

export type RecentClientsDto = {
	[CrmEntity.Contact]: Record<number, RecentClientDto>,
	[CrmEntity.Company]: Record<number, RecentClientDto>,
};

export type RecentClientCode = keyof RecentClientsDto;

export type MainPageGetResponse = {
	favorites: {
		managerId: number,
		resources: ResourceDto[],
	},
	bookings: BookingDto[],
	resourceTypes: ResourceTypeDto[],
	waitListItems: WaitListItemDto[],
	clients: {
		providerModuleId: string,
		recent: RecentClientsDto,
	},
	counters: CountersModel,
	isIntersectionForAll: boolean,
	shouldShowWhatsAppEmergency: boolean,
	aiCallBannerMode: AiCallBannerMode | null,
	catalogSkuEntityOptions: CatalogSkuEntityOptions,
	senders: NotificationsSenderModel[],
};

export type MoneyStatisticsDto = {
	today: {
		currencyId: string,
		opportunity: number,
	}[],
	month: {
		currencyId: string,
		opportunity: number,
	}[],
};

export type ClientStatisticsDto = {
	total?: number,
	totalToday: number,
};

export type MainPageGetCountersResponse = {
	clientStatistics: ClientStatisticsDto,
	moneyStatistics: MoneyStatisticsDto,
	counters: CountersModel,
};

export type TimezoneDto = {
	timezoneId: string,
	title: string,
};

export type SaleChannelsDto = {
	formsMenu: FormsMenu,
	integrations: IntegrationItem[],
};

export type MainPageData = {
	favoriteIds: (number | null)[],
	bookings: BookingModel[],
	resources: ResourceModel[],
	resourceTypes: ResourceTypeModel[],
	waitListItems: WaitListItemModel[],
	clients: (ClientModel | null)[],
	clientsProviderModuleId: string,
	counters: CountersModel,
	isIntersectionForAll: boolean,
	shouldShowWhatsAppEmergency: boolean,
	aiCallBannerMode: AiCallBannerMode | null,
	catalogSkuEntityOptions: CatalogSkuEntityOptions,
	senders: NotificationsSenderModel[],
};

export type ClientStatistics = {
	total?: number,
	totalToday: number,
};

export type MainPageCountersData = {
	clientStatistics: ClientStatistics,
	moneyStatistics: MoneyStatistics,
	counters: CountersModel,
};

export type Timezone = {
	timezoneId: string,
	title: string,
};

export type SaleChannelsData = {
	formsMenu: FormsMenu,
	integrations: IntegrationItem[],
};
