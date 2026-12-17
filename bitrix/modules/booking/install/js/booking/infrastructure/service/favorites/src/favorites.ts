import { type ServiceResult } from 'booking.const';
import { apiClient } from 'booking.lib.api-client';

import { mapDtoToIds } from './mappers';
import { type FavoritesDto, type FavoritesRequest } from './types';

export class FavoritesService
{
	/** Answers with the whole favorites list of the manager in the personal order the server keeps. */
	async add(resourcesIds: number[]): Promise<ServiceResult<number[]>>
	{
		try
		{
			const request: FavoritesRequest = { resourcesIds };

			const dto: FavoritesDto = await apiClient.post('Favorites.add', request);

			return [null, mapDtoToIds(dto)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async delete(resourcesIds: number[]): Promise<ServiceResult<void>>
	{
		try
		{
			const request: FavoritesRequest = { resourcesIds };

			await apiClient.post('Favorites.delete', request);

			return [null, undefined];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}
}

export const favoritesService: FavoritesService = new FavoritesService();
