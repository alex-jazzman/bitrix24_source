import { catalogServiceSkuService } from 'booking.infrastructure.service.catalog-service-sku';

export class CatalogServiceSkuFeature
{
	async create(iblockId: number, serviceName: string): Promise<number | null>
	{
		const [error, skuId] = await catalogServiceSkuService.create(iblockId, serviceName);

		if (error !== null)
		{
			console.error('CatalogServiceSkuFeature. Create error', error);

			return null;
		}

		return skuId;
	}
}

export const catalogServiceSkuFeature: CatalogServiceSkuFeature = new CatalogServiceSkuFeature();
