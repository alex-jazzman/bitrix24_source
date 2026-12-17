/* eslint-disable */
type CrmFormResource = {
	id: number;
	name: string;
	typeName: string;
	slotRanges: CrmFormResourceSlotRange[];
};

type CrmFormResourceSlotRange = {
	id: number;
	from: number;
	to: number;
	slotSize: number;
	timezone: string;
	weekDays: string[];
};

type ResourceSkuRequest = {
	id: number;
	skus: number[];
};

declare namespace BX.Booking.Infrastructure.Service {
	const crmFormSettingsService: CrmFormSettingsService;

	class CrmFormSettingsService {
		getResources(ids: number[]): Promise<BX.Booking.Const.ServiceResult<CrmFormResource[]>>;
		getCatalogSkuEntityOptions(): Promise<BX.Booking.Const.ServiceResult<BX.Booking.Model.CatalogSkuEntityOptions>>;
		getDefaultResourceSkuRelations(): Promise<BX.Booking.Const.ServiceResult<BX.Booking.Model.ResourceSkuRelationsModel[]>>;
		getFormSpecificResourceSkuRelations(resources: ResourceSkuRequest[]): Promise<BX.Booking.Const.ServiceResult<BX.Booking.Model.ResourceSkuRelationsModel[]>>;
	}
}
