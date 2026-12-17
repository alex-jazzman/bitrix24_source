/* eslint-disable */
type DealCategoryListResult = BX.Booking.Const.ServiceResult<DealCategoryList>;

type DealCategoryList = {
	crmAvailable: boolean;
	categories: DealCategory[];
	defaultCategoryId: number;
	currentCategoryMissing: boolean;
};

type DealCategory = {
	id: number;
	name: string | null;
	isDefault: boolean;
	canAdd: boolean;
	isHidden: boolean;
};

declare namespace BX.Booking.Infrastructure.Service {
	const dealCategoryService: DealCategoryService;

	class DealCategoryService {
		getList(currentCategoryId: number | null): Promise<DealCategoryListResult>;
		clearListCache(): void;
	}
}
