/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
this.BX.Booking.Infrastructure = this.BX.Booking.Infrastructure || {};
(function (exports, booking_lib_apiClient) {
	'use strict';

	class ResourceOrderService {
		async moveResource(resourceId, afterResourceId) {
			try {
				const request = {
					resourceId,
					afterResourceId
				};
				await booking_lib_apiClient.apiClient.post('ResourceOrder.move', request);
				return [null, undefined];
			} catch (error) {
				return [error, null];
			}
		}
	}
	const resourceOrderService = new ResourceOrderService();

	exports.resourceOrderService = resourceOrderService;

})(this.BX.Booking.Infrastructure.Service = this.BX.Booking.Infrastructure.Service || {}, BX.Booking.Lib);
//# sourceMappingURL=resource-order.bundle.js.map
