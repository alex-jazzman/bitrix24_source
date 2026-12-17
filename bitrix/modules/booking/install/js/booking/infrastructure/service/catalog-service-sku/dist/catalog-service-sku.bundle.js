/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
this.BX.Booking.Infrastructure = this.BX.Booking.Infrastructure || {};
(function (exports, booking_lib_apiClient) {
	'use strict';

	class CatalogServiceSkuService {
		async create(iblockId, serviceName) {
			try {
				const request = {
					iblockId,
					serviceName
				};
				const skuId = await booking_lib_apiClient.apiClient.post('CatalogServiceSku.create', request);
				return [null, skuId];
			} catch (error) {
				return [error, null];
			}
		}
	}
	const catalogServiceSkuService = new CatalogServiceSkuService();

	exports.catalogServiceSkuService = catalogServiceSkuService;

})(this.BX.Booking.Infrastructure.Service = this.BX.Booking.Infrastructure.Service || {}, BX.Booking.Lib);
//# sourceMappingURL=catalog-service-sku.bundle.js.map
