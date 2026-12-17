import { type ServiceResult } from 'booking.const';
import { apiClient } from 'booking.lib.api-client';
import { type ResourceTypeModel } from 'booking.model.resource-types';

import { mapDtoToModel, mapModelToDto } from './mappers';
import {
	type ResourceTypeDto,
	type ResourceTypeListParams,
	type ResourceTypeRemoveResult,
} from './types';

// The list of the field is read page by page and the first page comes from the provider of the
// wizard: the same sort keeps the two halves of the list in one order.
const LIST_SORT = { NAME: 'asc' };

type ListNavigation = {
	navigation?: { page: number, size: number },
};

export class ResourceTypeService
{
	fromDto(resourceTypeDto: ResourceTypeDto): ResourceTypeModel
	{
		return mapDtoToModel(resourceTypeDto);
	}

	async add(resourceType: ResourceTypeModel): Promise<ServiceResult<ResourceTypeModel>>
	{
		try
		{
			const dto: ResourceTypeDto = await apiClient.post(
				'ResourceType.add',
				{ resourceType: mapModelToDto(resourceType) },
			);

			return [null, mapDtoToModel(dto)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async update(resourceType: ResourceTypeModel): Promise<ServiceResult<ResourceTypeModel>>
	{
		try
		{
			const dto: ResourceTypeDto = await apiClient.post(
				'ResourceType.update',
				{ resourceType: mapModelToDto(resourceType) },
			);

			return [null, mapDtoToModel(dto)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async remove(id: number, newTypeId: number | null): Promise<ServiceResult<ResourceTypeRemoveResult>>
	{
		try
		{
			const removal: ResourceTypeRemoveResult | null = await apiClient.post(
				'ResourceType.delete',
				{ id, newTypeId },
			);

			return [null, {
				movedToTypeId: removal?.movedToTypeId ?? null,
				movedToType: removal?.movedToType ?? null,
				resourceIds: removal?.resourceIds ?? [],
			}];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async list(params: ResourceTypeListParams = {}): Promise<ServiceResult<ResourceTypeModel[]>>
	{
		try
		{
			const dtos: ResourceTypeDto[] = await apiClient.post(
				'ResourceType.list',
				this.#buildListRequest(params),
				this.#buildListNavigation(params),
			);

			return [null, dtos.map((dto: ResourceTypeDto): ResourceTypeModel => mapDtoToModel(dto))];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	#buildListRequest({ searchQuery }: ResourceTypeListParams): Record<string, unknown>
	{
		const request: Record<string, unknown> = { sort: { ...LIST_SORT } };

		if (searchQuery)
		{
			request.filter = { SEARCH_QUERY: searchQuery };
		}

		return request;
	}

	#buildListNavigation({ offset = 0, limit }: ResourceTypeListParams): ListNavigation
	{
		if (!limit)
		{
			return {};
		}

		return { navigation: { page: Math.floor(offset / limit) + 1, size: limit } };
	}
}

export const resourceTypeService: ResourceTypeService = new ResourceTypeService();
