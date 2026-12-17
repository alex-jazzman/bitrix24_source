/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
(function (exports, booking_infrastructure_service_catalogServiceSku) {
	'use strict';

	class CatalogServiceSkuFeature {
		async create(iblockId, serviceName) {
			const [error, skuId] = await booking_infrastructure_service_catalogServiceSku.catalogServiceSkuService.create(iblockId, serviceName);
			if (error !== null) {
				console.error('CatalogServiceSkuFeature. Create error', error);
				return null;
			}
			return skuId;
		}
	}
	const catalogServiceSkuFeature = new CatalogServiceSkuFeature();

	exports.CatalogServiceSkuFeature = CatalogServiceSkuFeature;
	exports.catalogServiceSkuFeature = catalogServiceSkuFeature;

})(this.BX.Booking.Feature = this.BX.Booking.Feature || {}, BX.Booking.Infrastructure.Service);
//# sourceMappingURL=catalog-service-sku.bundle.js.map
