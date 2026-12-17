/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
this.BX.Booking.Infrastructure = this.BX.Booking.Infrastructure || {};
(function (exports, booking_lib_apiClient) {
	'use strict';

	class AiAgentService {
		async launch() {
			try {
				await booking_lib_apiClient.apiClient.post('AiAgent.launch', {});
				return [null, undefined];
			} catch (error) {
				return [error, null];
			}
		}
	}
	const aiAgentService = new AiAgentService();

	exports.aiAgentService = aiAgentService;

})(this.BX.Booking.Infrastructure.Service = this.BX.Booking.Infrastructure.Service || {}, BX.Booking.Lib);
//# sourceMappingURL=ai-agent.bundle.js.map
