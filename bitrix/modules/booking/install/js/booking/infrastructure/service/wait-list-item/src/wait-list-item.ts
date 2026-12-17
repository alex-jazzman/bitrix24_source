import { type ServiceResult } from 'booking.const';
import { apiClient } from 'booking.lib.api-client';
import { type WaitListItemModel } from 'booking.model.wait-list';

import { extractClients, mapDtoToModel, mapModelToDto } from './mappers';
import { type WaitListItemData, type WaitListItemDto } from './types';

export class WaitListItemService
{
	fromDto(waitListItemDto: WaitListItemDto): WaitListItemModel
	{
		return mapDtoToModel(waitListItemDto);
	}

	fromPullPayload(waitListItemDto: WaitListItemDto): WaitListItemData
	{
		return {
			waitListItem: mapDtoToModel(waitListItemDto),
			clients: extractClients([waitListItemDto]),
		};
	}

	async get(id: number): Promise<ServiceResult<WaitListItemModel>>
	{
		try
		{
			const dto: WaitListItemDto = await apiClient.post('WaitListItem.get', { id });

			return [null, mapDtoToModel(dto)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async add(waitListItem: WaitListItemModel): Promise<ServiceResult<WaitListItemModel>>
	{
		try
		{
			const dto: WaitListItemDto = await apiClient.post(
				'WaitListItem.add',
				{ waitListItem: mapModelToDto(waitListItem) },
			);

			return [null, mapDtoToModel(dto)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async createFromBooking(bookingId: number): Promise<ServiceResult<WaitListItemModel>>
	{
		try
		{
			const dto: WaitListItemDto = await apiClient.post('WaitListItem.createFromBooking', { bookingId });

			return [null, mapDtoToModel(dto)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async update(waitListItem: WaitListItemModel): Promise<ServiceResult<WaitListItemData>>
	{
		try
		{
			const dto: WaitListItemDto = await apiClient.post(
				'WaitListItem.update',
				{ waitListItem: mapModelToDto(waitListItem) },
			);

			return [null, {
				waitListItem: mapDtoToModel(dto),
				clients: extractClients([dto]),
			}];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async delete(id: number): Promise<ServiceResult<void>>
	{
		try
		{
			await apiClient.post('WaitListItem.delete', { id });

			return [null, undefined];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async deleteList(ids: number[]): Promise<ServiceResult<void>>
	{
		try
		{
			await apiClient.post('WaitListItem.deleteList', { ids });

			return [null, undefined];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}
}

export const waitListItemService: WaitListItemService = new WaitListItemService();
