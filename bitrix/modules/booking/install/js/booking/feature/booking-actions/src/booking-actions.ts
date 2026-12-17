import { Model } from 'booking.const';
import { bookingStore } from 'booking.lib.store';
import { messageService } from 'booking.infrastructure.service.message';
import { messageStatusService } from 'booking.infrastructure.service.message-status';
import { type BookingModel } from 'booking.model.bookings';

import { type NotificationsDictionary } from './types';

export class BookingActionsFeature
{
	async getDocData(bookingId: string): Promise<void>
	{
		return Promise.resolve();
	}

	async getMessageData(bookingId: number): Promise<void>
	{
		const [error, status] = await messageStatusService.get(bookingId);

		if (error !== null)
		{
			throw error;
		}

		await bookingStore.get().dispatch(`${Model.MessageStatus}/upsert`, { bookingId, status });
	}

	async sendMessage(bookingId: number, notificationType: string): Promise<void>
	{
		const [error, message] = await messageService.send(bookingId, notificationType);

		if (error !== null)
		{
			throw error;
		}

		const store = bookingStore.get();
		const booking: BookingModel = store.getters[`${Model.Bookings}/getById`](bookingId);

		const notifications: NotificationsDictionary = store.getters[`${Model.Dictionary}/getNotifications`];
		const isConfirmation = message.notificationType === notifications.Confirmation?.value;

		void store.dispatch(`${Model.Bookings}/update`, {
			id: booking.id,
			booking: {
				...booking,
				isConfirmationSent: booking.isConfirmationSent || isConfirmation,
			},
		});
	}
}

export const bookingActionsFeature: BookingActionsFeature = new BookingActionsFeature();
