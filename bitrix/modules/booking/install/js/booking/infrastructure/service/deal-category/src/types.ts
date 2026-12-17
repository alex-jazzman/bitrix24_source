import { type ServiceResult } from 'booking.const';

export type DealCategoryListRequest = {
	currentCategoryId: number | null,
};

export type DealCategoryDto = {
	id: number,
	name: string | null,
	isDefault: boolean,
	canAdd: boolean,
	isHidden: boolean,
};

export type DealCategoryListDto = {
	crmAvailable: boolean,
	categories: DealCategoryDto[],
	defaultCategoryId: number,
	currentCategoryMissing: boolean,
};

export type DealCategory = {
	id: number,
	name: string | null,
	isDefault: boolean,
	canAdd: boolean,
	isHidden: boolean,
};

// crmAvailable stands apart from an empty list: booking has no availability flag of its own,
// and a disabled crm is a different screen from a crm without a single readable category.
export type DealCategoryList = {
	crmAvailable: boolean,
	categories: DealCategory[],
	defaultCategoryId: number,
	currentCategoryMissing: boolean,
};

export type DealCategoryListResult = ServiceResult<DealCategoryList>;
