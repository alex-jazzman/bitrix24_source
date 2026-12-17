import { type ServiceResult } from 'booking.const';
import { apiClient } from 'booking.lib.api-client';
import { type MessageStatusModel } from 'booking.model.message-status';

import { mapDtoToModel } from './mappers';
import { type MessageStatusDto, type MessageStatusGetRequest } from './types';

export class MessageStatusService
{
	async get(bookingId: number): Promise<ServiceResult<MessageStatusModel | null>>
	{
		try
		{
			const request: MessageStatusGetRequest = { bookingId };
			const dto: MessageStatusDto | null = await apiClient.post('MessageStatus.get', request);

			return [null, dto ? mapDtoToModel(dto) : null];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}
}

export const messageStatusService: MessageStatusService = new MessageStatusService();
