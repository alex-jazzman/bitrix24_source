import { type BookingSource, type ServiceResult } from 'booking.const';
import { type ClientDto } from 'booking.infrastructure.service.crm-client';
import { type ResourceDto } from 'booking.infrastructure.service.resource';
import { type BookingCounter, type BookingModel } from 'booking.model.bookings';
import { type ClientModel } from 'booking.model.clients';
import { type ResourceModel } from 'booking.model.resources';

export type ResourceRefDto = {
	id: number,
};

export type ClientRefDto = {
	id: number,
	type: {
		module: string,
		code: string,
	},
};

type DatePeriodEdgeDto = {
	timestamp: number,
	timezone: string,
};

export type DatePeriodDto = {
	from: DatePeriodEdgeDto,
	to: DatePeriodEdgeDto,
};

export type DealDataDto = {
	moduleId: string,
	entityTypeId: string,
	value: string,
	data: {
		createdTimestamp: number,
		currencyId: string,
		opportunity: number,
	},
};

export type SkuDto = {
	id: number,
	name: string,
	price: number,
	currencyId: string,
};

export type PaymentDto = {
	id: number,
	isPaid: boolean,
	isPaidManually: boolean,
};

export type BookingDto = {
	id: number,
	updatedAt: number,
	resources: ResourceDto[],
	primaryClient: ClientDto,
	clients: ClientDto[],
	counter: number,
	counters: BookingCounter[],
	createdAt: number,
	name: string,
	datePeriod: DatePeriodDto,
	isConfirmed: boolean | null,
	rrule: string | null,
	note: string | null,
	visitStatus: string,
	externalData: DealDataDto[],
	isConfirmationSent: boolean | null,
	skus: SkuDto[],
	payment: PaymentDto,
	source: BookingSource,
};

export type BookingPayloadDto = Partial<Omit<BookingDto, 'resources' | 'primaryClient' | 'clients'> & {
	resources: ResourceRefDto[],
	primaryClient: ClientRefDto,
	clients: ClientRefDto[],
}>;

export type BookingFromWaitListItemDto = {
	waitListItemId: number,
	resources: ResourceRefDto[],
	datePeriod: DatePeriodDto,
};

export type BookingData = {
	booking: BookingModel,
	clients: (ClientModel | null)[],
};

export type PulledBookingData = BookingData & {
	resources: ResourceModel[],
};

export type BookingListData = {
	bookings: BookingModel[],
	bookingIds: number[],
	clients: (ClientModel | null)[],
	resources: ResourceModel[],
};

export type BookingListResult = ServiceResult<BookingListData>;
