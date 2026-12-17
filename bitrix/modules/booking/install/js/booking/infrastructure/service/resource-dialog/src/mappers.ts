import { bookingService, type BookingDto } from 'booking.infrastructure.service.booking';
import { crmClientService, type ClientDto } from 'booking.infrastructure.service.crm-client';
import { resourceService, type ResourceDto } from 'booking.infrastructure.service.resource';
import { type BookingModel } from 'booking.model.bookings';
import { type ClientModel } from 'booking.model.clients';
import { type ResourceModel } from 'booking.model.resources';

import { type MainResourcesData, type ResourceDialogData, type ResourceDialogResponse } from './types';

export function mapResponseToData(response: ResourceDialogResponse): ResourceDialogData
{
	return {
		bookings: getBookings(response),
		clients: getClients(response),
		resources: getResources(response),
	};
}

export function mapMainResourcesToData(resourceDtos: ResourceDto[]): MainResourcesData
{
	return {
		ids: getMainResourceIds(resourceDtos),
		resources: resourceDtos.map(
			(resourceDto: ResourceDto): ResourceModel => resourceService.fromDto(resourceDto),
		),
	};
}

function getBookings(response: ResourceDialogResponse): BookingModel[]
{
	return response.bookings.map((booking: BookingDto): BookingModel => {
		return bookingService.fromDto(booking);
	});
}

function getClients(response: ResourceDialogResponse): (ClientModel | null)[]
{
	return response.bookings
		.flatMap(({ clients }) => clients.map((client: ClientDto): ClientModel | null => {
			return crmClientService.fromDto(client);
		}))
	;
}

function getResources(response: ResourceDialogResponse): ResourceModel[]
{
	return response.resources.map((resource: ResourceDto): ResourceModel => {
		return resourceService.fromDto(resource);
	});
}

function getMainResourceIds(resources: ResourceDto[]): (number | null)[]
{
	return resources.map((resource: ResourceDto) => resource.id);
}
