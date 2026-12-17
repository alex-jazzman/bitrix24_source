import { type ServiceResult } from 'booking.const';
import { apiClient } from 'booking.lib.api-client';

import { type CatalogServiceSkuCreateRequest } from './types';

export class CatalogServiceSkuService
{
	async create(iblockId: number, serviceName: string): Promise<ServiceResult<number | null>>
	{
		try
		{
			const request: CatalogServiceSkuCreateRequest = { iblockId, serviceName };
			const skuId: number | null = await apiClient.post('CatalogServiceSku.create', request);

			return [null, skuId];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}
}

export const catalogServiceSkuService: CatalogServiceSkuService = new CatalogServiceSkuService();
