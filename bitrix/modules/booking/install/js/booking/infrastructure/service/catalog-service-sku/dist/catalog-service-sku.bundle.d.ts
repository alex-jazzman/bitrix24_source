/* eslint-disable */
type CatalogServiceSkuCreateRequest = {
	iblockId: number;
	serviceName: string;
};

declare namespace BX.Booking.Infrastructure.Service {
	const catalogServiceSkuService: CatalogServiceSkuService;

	class CatalogServiceSkuService {
		create(iblockId: number, serviceName: string): Promise<BX.Booking.Const.ServiceResult<number | null>>;
	}
}
