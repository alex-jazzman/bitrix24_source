/* eslint-disable */
declare namespace BX.Booking.Feature {
	const crmFormFeature: CrmFormFeature;

	class CrmFormFeature {
		getResources(ids: number[]): Promise<BX.Booking.Infrastructure.Service.CrmFormResource[]>;
		getCatalogSkuEntityOptions(): Promise<BX.Booking.Model.CatalogSkuEntityOptions | null>;
		getResourceTypeList(): Promise<void>;
		getResourceSkuRelations(resources?: BX.Booking.Infrastructure.Service.ResourceSkuRequest[]): Promise<BX.Booking.Model.ResourceSkuRelationsModel[]>;
		getDefaultResourceSkuRelations(): Promise<BX.Booking.Model.ResourceSkuRelationsModel[]>;
		getFormSpecificResourceSkuRelations(resources: BX.Booking.Infrastructure.Service.ResourceSkuRequest[]): Promise<BX.Booking.Model.ResourceSkuRelationsModel[]>;
	}
}
