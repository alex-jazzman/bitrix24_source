/* eslint-disable */
type MessageDto = {
	id: number;
	bookingId: number;
	notificationType: string;
};

declare namespace BX.Booking.Infrastructure.Service {
	const messageService: MessageService;

	class MessageService {
		fromPullPayload(messageDto: MessageDto): BX.Booking.Model.MessageModel;
		send(bookingId: number, notificationType: string): Promise<BX.Booking.Const.ServiceResult<BX.Booking.Model.MessageModel>>;
	}
}
