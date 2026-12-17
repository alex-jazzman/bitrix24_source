import { type ServiceResult } from 'booking.const';
import { type BookingListFilter } from 'booking.lib.booking-filter';

export type BookingsDatesFilter = BookingListFilter & {
	HAS_COUNTERS_USER_ID?: number,
};

export type BookingsDatesFilterWithWindow = BookingsDatesFilter & {
	WITHIN: {
		DATE_FROM: number,
		DATE_TO: number,
	},
};

export type FreeMarksQuery = {
	dateTs: number,
	resources: number[][],
};

export type FreeDatesForResourceQuery = {
	resourceId: number,
	dateTs: number,
};

export type OccupationContext = {
	offset: number,
	timezone: string,
};

export type ResourceOccupationRequest = {
	timezone: string,
	dateFromTs: number,
	dateToTs: number,
	resources: number[][],
};

export type BookingsDatesRequest = {
	timezone: string,
	dateFromTs: number,
	dateToTs: number,
	filter: BookingsDatesFilter,
};

export type BookingsDatesCountRequest = {
	timezone: string,
	filter: BookingsDatesFilter,
};

export type ResourceOccupationDto = {
	freeDates: string[],
};

export type BookingsDatesDto = {
	foundDates: string[],
	foundDatesWithCounters: string[],
};

export type BookingsDatesCountDto = {
	count: number,
	minDate: string,
	maxDate: string,
};

export type BookingsDates = {
	foundDates: string[],
	foundDatesWithCounters: string[],
};

export type BookingsDatesCount = {
	count: number,
	minDate: string,
	maxDate: string,
};

export type DatesResult = ServiceResult<string[]>;

export type BookingsDatesResult = ServiceResult<BookingsDates>;

export type BookingsDatesCountResult = ServiceResult<BookingsDatesCount>;
