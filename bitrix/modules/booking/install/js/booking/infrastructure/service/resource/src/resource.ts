import { type ServiceResult } from 'booking.const';
import { apiClient } from 'booking.lib.api-client';
import { type ResourceModel, type ResourceModelWithFile } from 'booking.model.resources';

import {
	mapDeleteResultDtoToModel,
	mapDtoToModel,
	mapModelToDto,
	mapRefusalToRemovalChunk,
} from './mappers';
import {
	type ResourceBookingsCount,
	type ResourceChunkRequest,
	type ResourceDeleteResult,
	type ResourceDeleteResultDto,
	type ResourceDto,
	type ResourceDtoWithFile,
	type ResourceRemovalChunk,
	type ResourceRemovalChunkServiceResult,
	type ResourceTransferChunk,
	type ResourceTransferChunkRequest,
	type ResourceUnavailabilityPeriodRequest,
} from './types';

export class ResourceService
{
	fromDto(resourceDto: ResourceDto): ResourceModel
	{
		return mapDtoToModel(resourceDto);
	}

	toDto(resource: ResourceModelWithFile): Promise<ResourceDtoWithFile>
	{
		return mapModelToDto(resource);
	}

	async add(
		resource: ResourceModelWithFile,
		sourceResourceId: number | null = null,
	): Promise<ServiceResult<ResourceModel>>
	{
		try
		{
			const payload: ResourceDtoWithFile = await mapModelToDto(resource);
			const dto: ResourceDto = await apiClient.post('Resource.add', {
				resource: {
					...payload,
					avatar: payload.avatar ? { ...payload.avatar, id: null } : null,
				},
				sourceResourceId,
			});

			return [null, mapDtoToModel(dto)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async update(resource: ResourceModelWithFile): Promise<ServiceResult<ResourceModel>>
	{
		try
		{
			const dto: ResourceDto = await apiClient.post(
				'Resource.update',
				{ resource: await mapModelToDto(resource) },
			);

			return [null, mapDtoToModel(dto)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async delete(resourceId: number): Promise<ServiceResult<ResourceDeleteResult>>
	{
		try
		{
			const dto: ResourceDeleteResultDto = await apiClient.post('Resource.delete', { id: resourceId });

			return [null, mapDeleteResultDtoToModel(dto)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async forceDelete(resourceId: number): Promise<ServiceResult<ResourceDeleteResult>>
	{
		try
		{
			const dto: ResourceDeleteResultDto = await apiClient.post('Resource.forceDelete', { id: resourceId });

			return [null, mapDeleteResultDtoToModel(dto)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async hasFutureBookings(resourceId: number): Promise<ServiceResult<boolean>>
	{
		try
		{
			const hasBookings: boolean = await apiClient.post('Resource.hasFutureBookings', { resourceId });

			return [null, hasBookings];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async hasBookingsInPeriod(request: ResourceUnavailabilityPeriodRequest): Promise<ServiceResult<boolean>>
	{
		try
		{
			const hasBookings: boolean = await apiClient.post('Resource.hasBookingsInPeriod', request);

			return [null, hasBookings];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async countBookingsInPeriod(
		request: ResourceUnavailabilityPeriodRequest,
	): Promise<ServiceResult<ResourceBookingsCount>>
	{
		try
		{
			const result: ResourceBookingsCount = await apiClient.post(
				'Resource.countBookingsInPeriod',
				request,
			);

			return [null, result];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async setUnavailability(request: ResourceUnavailabilityPeriodRequest): Promise<ServiceResult<null>>
	{
		try
		{
			await apiClient.post('Resource.setUnavailability', request);

			return [null, null];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async transferBookingsChunk(
		request: ResourceTransferChunkRequest,
	): Promise<ServiceResult<ResourceTransferChunk>>
	{
		try
		{
			const chunk: ResourceTransferChunk = await apiClient.post('Resource.transferBookingsChunk', request);

			return [null, chunk];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async forceSetUnavailabilityChunk(request: ResourceChunkRequest): Promise<ResourceRemovalChunkServiceResult>
	{
		try
		{
			const chunk: ResourceRemovalChunk = await apiClient.post(
				'Resource.forceSetUnavailabilityChunk',
				request,
			);

			return [null, chunk];
		}
		catch (error)
		{
			return [error as Error, mapRefusalToRemovalChunk(error)];
		}
	}

	async clearUnavailability(resourceId: number): Promise<ServiceResult<null>>
	{
		try
		{
			await apiClient.post('Resource.clearUnavailability', { resourceId });

			return [null, null];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}
}

export const resourceService: ResourceService = new ResourceService();
