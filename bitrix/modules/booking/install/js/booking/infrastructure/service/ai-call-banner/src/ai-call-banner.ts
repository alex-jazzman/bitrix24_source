import { type ServiceResult } from 'booking.const';
import { apiClient } from 'booking.lib.api-client';

export class AiCallBannerService
{
	async switchAllToAiCall(): Promise<ServiceResult<void>>
	{
		try
		{
			await apiClient.post('AiCallBanner.switchAllToAiCall', {});

			return [null, undefined];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async registerShown(): Promise<ServiceResult<void>>
	{
		try
		{
			await apiClient.post('AiCallBanner.registerShown', {});

			return [null, undefined];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}
}

export const aiCallBannerService: AiCallBannerService = new AiCallBannerService();
