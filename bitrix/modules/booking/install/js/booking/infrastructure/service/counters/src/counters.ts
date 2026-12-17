import { type ServiceResult } from 'booking.const';
import { apiClient } from 'booking.lib.api-client';
import { type CountersModel } from 'booking.model.counters';

import { mapDtoToModel } from './mappers';
import { type CountersDto } from './types';

export class CountersService
{
	async get(): Promise<ServiceResult<CountersModel>>
	{
		try
		{
			const dto: CountersDto = await apiClient.get('Counters.get');

			return [null, mapDtoToModel(dto)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}
}

export const countersService: CountersService = new CountersService();
