import { type BookingInfoModel } from 'booking.model.booking-info';

import { type BookingInfoDto } from './types';

export function mapDtoToModel(dto: BookingInfoDto): BookingInfoModel
{
	return {
		id: dto.id,
		resources: dto.resources || [],
		services: dto.services || [],
		client: dto.client,
		note: dto.note ?? '',
	};
}
