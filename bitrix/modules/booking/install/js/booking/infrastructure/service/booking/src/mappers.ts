import { Type } from 'main.core';
import { crmClientService, type ClientDto } from 'booking.infrastructure.service.crm-client';
import { resourceService, type ResourceDto } from 'booking.infrastructure.service.resource';
import { type BookingModel, type DealData } from 'booking.model.bookings';
import { type ClientData, type ClientModel } from 'booking.model.clients';
import { type ResourceModel } from 'booking.model.resources';

import {
	type BookingData,
	type BookingDto,
	type BookingFromWaitListItemDto,
	type BookingPayloadDto,
	type ClientRefDto,
	type DealDataDto,
} from './types';

export function mapModelToDto(booking: BookingModel): BookingPayloadDto
{
	const mappings: Record<string, () => unknown> = {
		id: () => Number(booking.id) || 0,
		resources: () => booking.resourcesIds.map((id: number) => ({ id })),
		primaryClient: () => mapClientRefToDto(booking.clients?.[0]),
		clients: () => booking.clients?.map((client: ClientData) => mapClientRefToDto(client)),
		name: () => booking.name,
		datePeriod: () => ({
			from: {
				timestamp: booking.dateFromTs / 1000,
				timezone: booking.timezoneFrom,
			},
			to: {
				timestamp: booking.dateToTs / 1000,
				timezone: booking.timezoneTo,
			},
		}),
		isConfirmed: () => booking.isConfirmed,
		rrule: () => booking.rrule,
		note: () => booking.note,
		visitStatus: () => booking.visitStatus,
		externalData: () => booking.externalData?.map((item: DealData) => mapExternalDataToDto(item)),
		skus: () => booking.skus,
		payment: () => booking.payment,
	};

	const dependentFields = new Map<string, string[]>([
		['resources', ['resourcesIds']],
		['datePeriod', ['dateFromTs', 'dateToTs']],
	]);

	return Object.keys(mappings).reduce((result: Record<string, unknown>, field: string) => {
		const dependencies = dependentFields.get(field);
		const hasDependencies = dependencies ? dependencies.every((dep: string) => dep in booking) : true;

		if (hasDependencies && (field in booking || dependencies))
		{
			const value = mappings[field]();
			if (value !== undefined)
			{
				// eslint-disable-next-line no-param-reassign
				result[field] = value;
			}
		}

		return result;
	}, {}) as BookingPayloadDto;
}

export function mapDtoToModel(bookingDto: BookingDto): BookingModel
{
	const clients = bookingDto.clients
		.filter((client: ClientDto) => Type.isArrayFilled(Object.values(client.data)))
		.map((client: ClientDto): ClientData => mapClientRefToModel(client))
	;

	const booking = {
		id: bookingDto.id,
		updatedAt: bookingDto.updatedAt,
		resourcesIds: getSortedResourcesByPrimary(bookingDto),
		primaryClient: clients?.[0],
		clients,
		counter: bookingDto.counter,
		counters: bookingDto.counters,
		createdAt: bookingDto.createdAt * 1000,
		name: bookingDto.name,
		dateFromTs: bookingDto.datePeriod.from.timestamp * 1000,
		timezoneFrom: bookingDto.datePeriod.from.timezone,
		dateToTs: bookingDto.datePeriod.to.timestamp * 1000,
		timezoneTo: bookingDto.datePeriod.to.timezone,
		isConfirmed: bookingDto.isConfirmed ?? false,
		rrule: bookingDto.rrule,
		note: bookingDto.note,
		visitStatus: bookingDto.visitStatus,
		externalData: bookingDto.externalData?.map((item: DealDataDto) => mapExternalDataToModel(item)),
		isConfirmationSent: bookingDto.isConfirmationSent ?? false,
		skus: bookingDto.skus,
		payment: bookingDto.payment,
		source: bookingDto.source,
	};

	return Object.fromEntries(
		Object.entries(booking).filter(([, value]: [string, unknown]) => !Type.isUndefined(value)),
	) as BookingModel;
}

export function mapDtoToBookingData(bookingDto: BookingDto): BookingData
{
	return {
		booking: mapDtoToModel(bookingDto),
		clients: extractClients([bookingDto]),
	};
}

function getSortedResourcesByPrimary({ resources }: BookingDto): number[]
{
	const sortedResources = [
		resources.find((resource: ResourceDto) => resource.isPrimary),
		...resources.filter((resource: ResourceDto) => !resource.isPrimary),
	] as ResourceDto[];

	return sortedResources.map(({ id }: ResourceDto) => id as number);
}

export function mapModelToCreateFromWaitListItemDto(
	waitListItemId: number,
	booking: BookingModel,
): BookingFromWaitListItemDto
{
	return {
		waitListItemId,
		resources: booking.resourcesIds.map((id: number) => ({ id })),
		datePeriod: {
			from: {
				timestamp: booking.dateFromTs / 1000,
				timezone: booking.timezoneFrom,
			},
			to: {
				timestamp: booking.dateToTs / 1000,
				timezone: booking.timezoneTo,
			},
		},
	};
}

export function extractBookings(bookingDtos: BookingDto[]): BookingModel[]
{
	return bookingDtos.map(
		(bookingDto: BookingDto): BookingModel => mapDtoToModel(bookingDto),
	);
}

export function extractBookingsIds(bookingDtos: BookingDto[]): number[]
{
	return bookingDtos.map(({ id }: BookingDto) => id);
}

export function extractClients(bookingDtos: BookingDto[]): (ClientModel | null)[]
{
	return bookingDtos
		.flatMap(({ clients }: BookingDto) => clients)
		.map((clientDto: ClientDto): ClientModel | null => crmClientService.fromDto(clientDto));
}

export function extractResources(bookingDtos: BookingDto[]): ResourceModel[]
{
	return bookingDtos
		.flatMap(({ resources }: BookingDto) => resources)
		.map((resourceDto: ResourceDto): ResourceModel => resourceService.fromDto(resourceDto));
}

function mapClientRefToModel(clientDto: ClientDto): ClientData
{
	return {
		id: clientDto.id,
		type: clientDto.type,
	};
}

function mapClientRefToDto(client: ClientData | undefined): ClientRefDto | undefined
{
	if (!client)
	{
		return undefined;
	}

	return {
		id: client.id,
		type: client.type,
	};
}

function mapExternalDataToModel(dto: DealDataDto): DealData
{
	return {
		moduleId: dto.moduleId,
		entityTypeId: dto.entityTypeId,
		value: dto.value,
		data: dto.data,
	};
}

function mapExternalDataToDto(externalData: DealData): DealDataDto
{
	return {
		moduleId: externalData.moduleId,
		entityTypeId: externalData.entityTypeId,
		value: externalData.value,
		data: externalData.data,
	};
}
