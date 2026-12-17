import { type ServiceResult } from 'booking.const';
import { apiClient } from 'booking.lib.api-client';
import { type ResourceModel, type ResourceSkuRelationsModel } from 'booking.model.resources';

import { mapDtoToModel, mapModelToDto } from './mappers';
import {
	type ResourceSkuRelationsDto,
	type ResourceSkuRelationsListDto,
	type ResourceSkuRelationsPayloadDto,
} from './types';

export class ResourceSkuRelationsService
{
	fromDto(resourceDto: ResourceSkuRelationsDto): ResourceSkuRelationsModel
	{
		return mapDtoToModel(resourceDto);
	}

	async get(): Promise<ServiceResult<ResourceSkuRelationsModel[]>>
	{
		try
		{
			const { resources }: ResourceSkuRelationsListDto = await apiClient.get('ResourceSkuRelations.get');

			return [null, resources.map(
				(resourceDto: ResourceSkuRelationsDto): ResourceSkuRelationsModel => mapDtoToModel(resourceDto),
			)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async save(resources: (ResourceSkuRelationsModel | ResourceModel)[]): Promise<ServiceResult<void>>
	{
		try
		{
			await apiClient.post('ResourceSkuRelations.save', {
				resources: resources.map(
					(resource: ResourceSkuRelationsModel | ResourceModel): ResourceSkuRelationsPayloadDto => {
						return mapModelToDto(resource);
					},
				),
			});

			return [null, undefined];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}
}

export const resourceSkuRelationsService: ResourceSkuRelationsService = new ResourceSkuRelationsService();
