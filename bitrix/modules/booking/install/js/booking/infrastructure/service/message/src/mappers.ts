import { type MessageModel } from 'booking.model.bookings';

import { type MessageDto } from './types';

export function mapDtoToModel(dto: MessageDto): MessageModel
{
	return {
		id: dto.id,
		bookingId: dto.bookingId,
		notificationType: dto.notificationType,
	};
}
