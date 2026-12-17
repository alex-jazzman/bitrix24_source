/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
(function (exports, booking_const, booking_lib_store, booking_infrastructure_service_message, booking_infrastructure_service_messageStatus) {
	'use strict';

	class BookingActionsFeature {
		async getDocData(bookingId) {
			return Promise.resolve();
		}
		async getMessageData(bookingId) {
			const [error, status] = await booking_infrastructure_service_messageStatus.messageStatusService.get(bookingId);
			if (error !== null) {
				throw error;
			}
			await booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.MessageStatus}/upsert`, {
				bookingId,
				status
			});
		}
		async sendMessage(bookingId, notificationType) {
			const [error, message] = await booking_infrastructure_service_message.messageService.send(bookingId, notificationType);
			if (error !== null) {
				throw error;
			}
			const store = booking_lib_store.bookingStore.get();
			const booking = store.getters[`${booking_const.Model.Bookings}/getById`](bookingId);
			const notifications = store.getters[`${booking_const.Model.Dictionary}/getNotifications`];
			const isConfirmation = message.notificationType === notifications.Confirmation?.value;
			void store.dispatch(`${booking_const.Model.Bookings}/update`, {
				id: booking.id,
				booking: {
					...booking,
					isConfirmationSent: booking.isConfirmationSent || isConfirmation
				}
			});
		}
	}
	const bookingActionsFeature = new BookingActionsFeature();

	exports.bookingActionsFeature = bookingActionsFeature;

})(this.BX.Booking.Feature = this.BX.Booking.Feature || {}, BX.Booking.Const, BX.Booking.Lib, BX.Booking.Infrastructure.Service, BX.Booking.Infrastructure.Service);
//# sourceMappingURL=booking-actions.bundle.js.map
