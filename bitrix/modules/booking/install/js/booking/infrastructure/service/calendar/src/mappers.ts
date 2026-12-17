import {
	type BookingsDates,
	type BookingsDatesCount,
	type BookingsDatesCountDto,
	type BookingsDatesDto,
	type FreeMarksQuery,
} from './types';

export function mapBookingsDatesDtoToModel(dto: BookingsDatesDto): BookingsDates
{
	return {
		foundDates: dto.foundDates,
		foundDatesWithCounters: dto.foundDatesWithCounters,
	};
}

export function mapBookingsDatesCountDtoToModel(dto: BookingsDatesCountDto): BookingsDatesCount
{
	return {
		count: dto.count,
		minDate: dto.minDate,
		maxDate: dto.maxDate,
	};
}

/**
 * The cache identity of a free marks query: the same resources in another order are the same query.
 * Sorts the ids of the caller in place, as the transport always did.
 */
export function mapFreeMarksQueryToKey({ dateTs, resources }: FreeMarksQuery): string
{
	const sortedResources = resources
		.map((ids: number[]) => {
			return ids.sort((a, b) => a - b);
		})
		.sort((a, b) => a[0] - b[0])
	;

	return JSON.stringify({ dateTs, sortedResources });
}
