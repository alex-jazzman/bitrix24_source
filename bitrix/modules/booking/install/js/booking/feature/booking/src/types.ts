import { type BookingModel } from 'booking.model.bookings';

export type BookingSaveResult = {
	success: boolean,
	booking?: BookingModel,
};

// Mirror of ui.notification-manager, where the text is optional.
export type NotificationManagerExports = {
	Notifier: {
		notify: (options: { id: string, text?: string | null }) => void,
	},
};

// `unavailableFrom` arrives raised to the current moment, not as the column holds it.
export type UnavailableResourceError = {
	code: string,
	message?: string,
	customData: {
		resourceId: number,
		unavailableFrom?: number | null,
		unavailableUntil: number,
	},
};
