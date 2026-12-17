import { type BookingDto } from 'booking.infrastructure.service.booking';
import { bookingFeature } from 'booking.feature.booking';
import { mainPageFeature } from 'booking.feature.main-page';

import { BasePullHandler } from './base-pull-handler';

export class BookingPullHandler extends BasePullHandler
{
	getMap(): { [command: string]: Function }
	{
		return {
			bookingAdded: this.#handleBookingAdded,
			bookingUpdated: this.#handleBookingAdded,
			bookingDeleted: this.#handleBookingDeleted,
		};
	}

	getDelayedMap(): { [command: string]: Function }
	{
		return {
			bookingAdded: this.#updateCounters,
			bookingUpdated: this.#updateCounters,
			bookingDeleted: this.#updateCounters,
		};
	}

	#handleBookingAdded = (params: { booking: BookingDto }): void => {
		bookingFeature.applyPulledBooking(params.booking);
	};

	#handleBookingDeleted = (params: { id: number }): void => {
		bookingFeature.applyPulledBookingDeletion(params.id);
	};

	#updateCounters = async (): Promise<void> => {
		await mainPageFeature.fetchCounters();
	};
}
