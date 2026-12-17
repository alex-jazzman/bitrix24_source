/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
this.BX.Booking.Infrastructure = this.BX.Booking.Infrastructure || {};
(function (exports, booking_lib_apiClient) {
	'use strict';

	function mapDtoToModel(dto) {
		return {
			title: dto.title,
			description: dto.description,
			semantic: dto.semantic,
			isDisabled: dto.isDisabled
		};
	}

	class MessageStatusService {
		async get(bookingId) {
			try {
				const request = {
					bookingId
				};
				const dto = await booking_lib_apiClient.apiClient.post('MessageStatus.get', request);
				return [null, dto ? mapDtoToModel(dto) : null];
			} catch (error) {
				return [error, null];
			}
		}
	}
	const messageStatusService = new MessageStatusService();

	exports.messageStatusService = messageStatusService;

})(this.BX.Booking.Infrastructure.Service = this.BX.Booking.Infrastructure.Service || {}, BX.Booking.Lib);
//# sourceMappingURL=message-status.bundle.js.map
