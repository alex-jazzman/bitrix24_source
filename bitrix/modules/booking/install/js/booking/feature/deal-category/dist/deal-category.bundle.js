/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
(function (exports, booking_infrastructure_service_dealCategory) {
	'use strict';

	function emptyList() {
		return {
			crmAvailable: true,
			categories: [],
			defaultCategoryId: 0,
			currentCategoryMissing: false
		};
	}

	class DealCategoryFeature {
		#names = new Map();
		async getList(currentCategoryId = null) {
			const [error, list] = await booking_infrastructure_service_dealCategory.dealCategoryService.getList(currentCategoryId);
			if (error !== null) {
				console.error('DealCategoryFeature: getList error', error);
				booking_infrastructure_service_dealCategory.dealCategoryService.clearListCache();
				return emptyList();
			}
			list.categories.forEach(category => {
				this.#names.set(category.id, category.name);
			});
			return list;
		}
		getCategoryName(id) {
			return this.#names.get(id) ?? null;
		}
		clearListCache() {
			booking_infrastructure_service_dealCategory.dealCategoryService.clearListCache();
			this.#names.clear();
		}
	}
	const dealCategoryFeature = new DealCategoryFeature();

	exports.dealCategoryFeature = dealCategoryFeature;

})(this.BX.Booking.Feature = this.BX.Booking.Feature || {}, BX.Booking.Infrastructure.Service);
//# sourceMappingURL=deal-category.bundle.js.map
