/* eslint-disable */
declare namespace BX.Booking.Feature {
	class CatalogServiceSkuFeature {
		create(iblockId: number, serviceName: string): Promise<number | null>;
	}

	const catalogServiceSkuFeature: CatalogServiceSkuFeature;
}
