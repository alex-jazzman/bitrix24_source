/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
this.BX.Booking.Infrastructure = this.BX.Booking.Infrastructure || {};
(function (exports, booking_lib_apiClient, booking_lib_requestCache) {
	'use strict';

	function mapDealCategoryListDtoToModel(dto) {
		return {
			crmAvailable: dto.crmAvailable,
			categories: dto.categories.map(categoryDto => mapDealCategoryDtoToModel(categoryDto)),
			defaultCategoryId: dto.defaultCategoryId,
			currentCategoryMissing: dto.currentCategoryMissing
		};
	}
	function mapDealCategoryDtoToModel(dto) {
		return {
			id: dto.id,
			name: dto.name,
			isDefault: dto.isDefault,
			canAdd: dto.canAdd,
			isHidden: dto.isHidden
		};
	}

	class DealCategoryService {
		#listRequests = new booking_lib_requestCache.RequestCache();
		getList(currentCategoryId) {
			return this.#listRequests.get(String(currentCategoryId), () => this.#requestList(currentCategoryId));
		}
		clearListCache() {
			this.#listRequests.clear();
		}
		async #requestList(currentCategoryId) {
			try {
				const request = {
					currentCategoryId
				};
				const dto = await booking_lib_apiClient.apiClient.post('DealCategory.list', request);
				return [null, mapDealCategoryListDtoToModel(dto)];
			} catch (error) {
				return [error, null];
			}
		}
	}
	const dealCategoryService = new DealCategoryService();

	exports.dealCategoryService = dealCategoryService;

})(this.BX.Booking.Infrastructure.Service = this.BX.Booking.Infrastructure.Service || {}, BX.Booking.Lib, BX.Booking.Lib);
//# sourceMappingURL=deal-category.bundle.js.map
