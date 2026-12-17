import { type ServiceResult } from 'booking.const';
import { type BookingDto } from 'booking.infrastructure.service.booking';
import { type ResourceDto } from 'booking.infrastructure.service.resource';
import { type BookingModel } from 'booking.model.bookings';
import { type ClientModel } from 'booking.model.clients';
import { type ResourceModel } from 'booking.model.resources';

export type ResourceDialogResponse = {
	bookings: BookingDto[],
	resources: ResourceDto[],
};

export type ResourceDialogData = {
	bookings: BookingModel[],
	clients: (ClientModel | null)[],
	resources: ResourceModel[],
};

export type MainResourcesData = {
	ids: (number | null)[],
	resources: ResourceModel[],
};

export type MainResourcesResult = ServiceResult<MainResourcesData>;
