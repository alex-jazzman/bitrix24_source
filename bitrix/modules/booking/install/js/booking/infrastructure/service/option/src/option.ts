import { type ServiceResult } from 'booking.const';
import { apiClient } from 'booking.lib.api-client';

import { type OptionSetBoolRequest, type OptionSetRequest } from './types';

export class OptionService
{
	async set(optionName: string, value: string): Promise<ServiceResult<void>>
	{
		try
		{
			const request: OptionSetRequest = { optionName, value };

			await apiClient.post('Option.set', request);

			return [null, undefined];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async setBool(optionName: string, value: boolean): Promise<ServiceResult<void>>
	{
		try
		{
			const request: OptionSetBoolRequest = { optionName, value };

			await apiClient.post('Option.setBool', request);

			return [null, undefined];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}
}

export const optionService: OptionService = new OptionService();
