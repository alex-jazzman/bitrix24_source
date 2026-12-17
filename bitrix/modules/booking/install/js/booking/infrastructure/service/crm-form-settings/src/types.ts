import { type ResourceSkuRelationsDto } from 'booking.infrastructure.service.resource-sku-relations';

export type ResourceSlotRangeDto = {
	id: number,
	from: number,
	to: number,
	slotSize: number,
	timezone: string,
	weekDays: string[],
};

export type ResourceDto = {
	id: number,
	name: string,
	typeName: string,
	slotRanges: ResourceSlotRangeDto[],
};

export type ResourceSkuRelationsData = {
	catalogPermissions: {
		read: boolean,
	},
	resources: ResourceSkuRelationsDto[],
};

export type ResourceSkuRequest = {
	id: number,
	skus: number[],
};

export type CrmFormResourceSlotRange = {
	id: number,
	from: number,
	to: number,
	slotSize: number,
	timezone: string,
	weekDays: string[],
};

export type CrmFormResource = {
	id: number,
	name: string,
	typeName: string,
	slotRanges: CrmFormResourceSlotRange[],
};
