/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
this.BX.Booking.Infrastructure = this.BX.Booking.Infrastructure || {};
(function (exports, booking_lib_apiClient) {
	'use strict';

	class AiCallBannerService {
		async switchAllToAiCall() {
			try {
				await booking_lib_apiClient.apiClient.post('AiCallBanner.switchAllToAiCall', {});
				return [null, undefined];
			} catch (error) {
				return [error, null];
			}
		}
		async registerShown() {
			try {
				await booking_lib_apiClient.apiClient.post('AiCallBanner.registerShown', {});
				return [null, undefined];
			} catch (error) {
				return [error, null];
			}
		}
	}
	const aiCallBannerService = new AiCallBannerService();

	exports.aiCallBannerService = aiCallBannerService;

})(this.BX.Booking.Infrastructure.Service = this.BX.Booking.Infrastructure.Service || {}, BX.Booking.Lib);
//# sourceMappingURL=ai-call-banner.bundle.js.map
