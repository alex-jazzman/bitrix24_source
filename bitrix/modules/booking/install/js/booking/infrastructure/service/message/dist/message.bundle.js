/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
this.BX.Booking.Infrastructure = this.BX.Booking.Infrastructure || {};
(function (exports, booking_lib_apiClient) {
	'use strict';

	function mapDtoToModel(dto) {
		return {
			id: dto.id,
			bookingId: dto.bookingId,
			notificationType: dto.notificationType
		};
	}

	class MessageService {
		fromPullPayload(messageDto) {
			return mapDtoToModel(messageDto);
		}
		async send(bookingId, notificationType) {
			try {
				const request = {
					bookingId,
					notificationType
				};
				const dto = await booking_lib_apiClient.apiClient.post('Message.send', request);
				return [null, mapDtoToModel(dto)];
			} catch (error) {
				return [error, null];
			}
		}
	}
	const messageService = new MessageService();

	exports.messageService = messageService;

})(this.BX.Booking.Infrastructure.Service = this.BX.Booking.Infrastructure.Service || {}, BX.Booking.Lib);
//# sourceMappingURL=message.bundle.js.map
