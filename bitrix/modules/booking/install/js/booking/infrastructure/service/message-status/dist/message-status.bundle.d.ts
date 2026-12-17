/* eslint-disable */
type MessageStatusGetRequest = {
	bookingId: number;
};

declare namespace BX.Booking.Infrastructure.Service {
	const messageStatusService: MessageStatusService;

	class MessageStatusService {
		get(bookingId: number): Promise<BX.Booking.Const.ServiceResult<BX.Booking.Model.MessageStatusModel | null>>;
	}
}
