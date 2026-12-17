/* eslint-disable */
type NotificationTypeEntry = {
	name: string;
	value: string;
};

declare namespace BX.Booking.Feature {
	const bookingActionsFeature: BookingActionsFeature;

	class BookingActionsFeature {
		getDocData(bookingId: string): Promise<void>;
		getMessageData(bookingId: number): Promise<void>;
		sendMessage(bookingId: number, notificationType: string): Promise<void>;
	}
}
