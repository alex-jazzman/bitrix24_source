import { type ServiceResult } from 'booking.const';
import { apiClient } from 'booking.lib.api-client';

import { mapDtoToData } from './mappers';
import { type ResourceWizardData, type ResourceWizardDto } from './types';

export class ResourceWizardService
{
	async get(): Promise<ServiceResult<ResourceWizardData>>
	{
		try
		{
			const dto: ResourceWizardDto = await apiClient.post('ResourceWizard.get', {});

			return [null, mapDtoToData(dto)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}
}

export const resourceWizardService: ResourceWizardService = new ResourceWizardService();
