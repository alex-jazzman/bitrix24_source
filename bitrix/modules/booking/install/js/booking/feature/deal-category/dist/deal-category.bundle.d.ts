/* eslint-disable */
declare namespace BX.Booking.Feature {
	const dealCategoryFeature: DealCategoryFeature;

	class DealCategoryFeature {
		getList(currentCategoryId?: number | null): Promise<BX.Booking.Infrastructure.Service.DealCategoryList>;
		getCategoryName(id: number): string | null;
		clearListCache(): void;
	}
}
