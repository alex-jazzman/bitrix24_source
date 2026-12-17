/* eslint-disable */
type ResourceOccupationRequest = {
	timezone: string;
	dateFromTs: number;
	dateToTs: number;
	resources: number[][];
};

type DatesResult = BX.Booking.Const.ServiceResult<string[]>;

type BookingsDatesRequest = {
	timezone: string;
	dateFromTs: number;
	dateToTs: number;
	filter: BookingsDatesFilter;
};

type BookingsDatesFilter = BX.Booking.Lib.BookingListFilter & {
	HAS_COUNTERS_USER_ID?: number;
};

type BookingsDatesResult = BX.Booking.Const.ServiceResult<BookingsDates>;

type BookingsDates = {
	foundDates: string[];
	foundDatesWithCounters: string[];
};

type BookingsDatesCountRequest = {
	timezone: string;
	filter: BookingsDatesFilter;
};

type BookingsDatesCountResult = BX.Booking.Const.ServiceResult<BookingsDatesCount>;

type BookingsDatesCount = {
	count: number;
	minDate: string;
	maxDate: string;
};

type FreeMarksQuery = {
	dateTs: number;
	resources: number[][];
};

type OccupationContext = {
	offset: number;
	timezone: string;
};

type FreeDatesForResourceQuery = {
	resourceId: number;
	dateTs: number;
};

type BookingsDatesFilterWithWindow = BookingsDatesFilter & {
	WITHIN: {
		DATE_FROM: number;
		DATE_TO: number;
	};
};

declare namespace BX.Booking.Infrastructure.Service {
	const calendarService: CalendarService;

	class CalendarService {
		getResourceOccupation(request: ResourceOccupationRequest): Promise<DatesResult>;
		getBookingsDates(request: BookingsDatesRequest): Promise<BookingsDatesResult>;
		getBookingsDatesCount(request: BookingsDatesCountRequest): Promise<BookingsDatesCountResult>;
		getFreeMarks(query: FreeMarksQuery, context: OccupationContext): Promise<DatesResult>;
		isLastFreeMarksRequest(query: FreeMarksQuery): boolean;
		getFreeDatesForResource({ resourceId, dateTs }: FreeDatesForResourceQuery, context: OccupationContext): Promise<DatesResult>;
		getFilterMarks(filter: BookingsDatesFilterWithWindow, timezone: string): Promise<BookingsDatesResult>;
		isLastFilterMarksRequest(filter: BookingsDatesFilterWithWindow): boolean;
		clearFilterMarksCache(): void;
		getCounterMarks(dateTs: number, timezone: string, force?: boolean): Promise<DatesResult>;
		getBookingsDateCount(filter: BookingsDatesFilter, timezone: string): Promise<BookingsDatesCountResult>;
		clearBookingsDateCountCache(): void;
	}
}
