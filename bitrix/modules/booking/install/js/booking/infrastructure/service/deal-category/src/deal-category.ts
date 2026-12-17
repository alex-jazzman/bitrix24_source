import { apiClient } from 'booking.lib.api-client';
import { RequestCache } from 'booking.lib.request-cache';

import { mapDealCategoryListDtoToModel } from './mappers';
import {
	type DealCategoryListDto,
	type DealCategoryListRequest,
	type DealCategoryListResult,
} from './types';

export class DealCategoryService
{
	#listRequests: RequestCache<DealCategoryListResult> = new RequestCache<DealCategoryListResult>();

	getList(currentCategoryId: number | null): Promise<DealCategoryListResult>
	{
		return this.#listRequests.get(
			String(currentCategoryId),
			() => this.#requestList(currentCategoryId),
		);
	}

	clearListCache(): void
	{
		this.#listRequests.clear();
	}

	async #requestList(currentCategoryId: number | null): Promise<DealCategoryListResult>
	{
		try
		{
			const request: DealCategoryListRequest = { currentCategoryId };
			const dto: DealCategoryListDto = await apiClient.post('DealCategory.list', request);

			return [null, mapDealCategoryListDtoToModel(dto)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}
}

export const dealCategoryService: DealCategoryService = new DealCategoryService();
