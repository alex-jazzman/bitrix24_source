import { type ServiceResult } from 'booking.const';
import { apiClient } from 'booking.lib.api-client';

export class AiAgentService
{
	async launch(): Promise<ServiceResult<void>>
	{
		try
		{
			await apiClient.post('AiAgent.launch', {});

			return [null, undefined];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}
}

export const aiAgentService: AiAgentService = new AiAgentService();
