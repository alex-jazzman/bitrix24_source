import { type ServiceResult } from 'booking.const';
import { apiClient } from 'booking.lib.api-client';
import { type MessageModel } from 'booking.model.bookings';

import { mapDtoToModel } from './mappers';
import { type MessageDto, type MessageSendRequest } from './types';

export class MessageService
{
	fromPullPayload(messageDto: MessageDto): MessageModel
	{
		return mapDtoToModel(messageDto);
	}

	async send(bookingId: number, notificationType: string): Promise<ServiceResult<MessageModel>>
	{
		try
		{
			const request: MessageSendRequest = { bookingId, notificationType };
			const dto: MessageDto = await apiClient.post('Message.send', request);

			return [null, mapDtoToModel(dto)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}
}

export const messageService: MessageService = new MessageService();
