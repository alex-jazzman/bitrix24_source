import { Model } from 'booking.const';
import { bookingStore } from 'booking.lib.store';
import { calendarDataService } from 'booking.infrastructure.service.calendar-data';

export class CalendarDataFeature
{
	async loadBookingInfo(bookingId: number): Promise<void>
	{
		// The catch stays: it is also the failure path of the store write below.
		try
		{
			const [error, bookingInfo] = await calendarDataService.bookingInfo(bookingId);

			if (error !== null)
			{
				throw error;
			}

			await bookingStore.get().dispatch(`${Model.BookingInfo}/setBookingInfo`, bookingInfo);
		}
		catch (error)
		{
			console.error('CalendarDataFeature. Load booking info error', error);
		}
	}
}

export const calendarDataFeature: CalendarDataFeature = new CalendarDataFeature();
