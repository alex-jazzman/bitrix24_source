/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
this.BX.Booking.Infrastructure = this.BX.Booking.Infrastructure || {};
(function (exports, booking_lib_apiClient) {
	'use strict';

	const mapDtoToIds = dto => dto.resources.map(({
		id
	}) => id);

	class FavoritesService {
		async add(resourcesIds) {
			try {
				const request = {
					resourcesIds
				};
				const dto = await booking_lib_apiClient.apiClient.post('Favorites.add', request);
				return [null, mapDtoToIds(dto)];
			} catch (error) {
				return [error, null];
			}
		}
		async delete(resourcesIds) {
			try {
				const request = {
					resourcesIds
				};
				await booking_lib_apiClient.apiClient.post('Favorites.delete', request);
				return [null, undefined];
			} catch (error) {
				return [error, null];
			}
		}
	}
	const favoritesService = new FavoritesService();

	exports.favoritesService = favoritesService;

})(this.BX.Booking.Infrastructure.Service = this.BX.Booking.Infrastructure.Service || {}, BX.Booking.Lib);
//# sourceMappingURL=favorites.bundle.js.map
