/* eslint-disable */
declare namespace BX.Booking.Feature {
	const calendarFeature: CalendarFeature;

	class CalendarFeature {
		clearFilterCache(): void;
		clearDataCountCache(): void;
		loadMarks(dateTs: number, resources: number[][]): Promise<void>;
		loadFilterMarks(fields: BX.Booking.Lib.BookingUIFilter, inFuture?: boolean): Promise<void>;
		loadCounterMarks(dateTs: number, force?: boolean): Promise<void>;
		loadBookingsDateCount(fields: BX.Booking.Lib.BookingUIFilter, futureOnly?: boolean): Promise<void>;
		loadNextFilterMarks(fields: BX.Booking.Lib.BookingUIFilter, startDateTs: number, limitDateTs: number): Promise<void>;
		getFreeDatesForResource(resourceId: number, dateTs: number): Promise<string[]>;
	}
}
