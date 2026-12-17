import { apiClient } from 'booking.lib.api-client';
import { RequestCache } from 'booking.lib.request-cache';

import {
	mapBookingsDatesCountDtoToModel,
	mapBookingsDatesDtoToModel,
	mapFreeMarksQueryToKey,
} from './mappers';
import {
	type BookingsDatesCountDto,
	type BookingsDatesCountRequest,
	type BookingsDatesCountResult,
	type BookingsDatesDto,
	type BookingsDatesFilter,
	type BookingsDatesFilterWithWindow,
	type BookingsDatesRequest,
	type BookingsDatesResult,
	type DatesResult,
	type FreeDatesForResourceQuery,
	type FreeMarksQuery,
	type OccupationContext,
	type ResourceOccupationDto,
	type ResourceOccupationRequest,
} from './types';

export class CalendarService
{
	#freeMarksRequests: RequestCache<DatesResult> = new RequestCache<DatesResult>();
	#freeDatesForResourceRequests: RequestCache<DatesResult> = new RequestCache<DatesResult>();
	#filterMarksRequests: RequestCache<BookingsDatesResult> = new RequestCache<BookingsDatesResult>();
	#counterMarksRequests: RequestCache<DatesResult> = new RequestCache<DatesResult>();
	#bookingsDatesCountRequests: RequestCache<BookingsDatesCountResult> = new RequestCache<BookingsDatesCountResult>();

	async getResourceOccupation(request: ResourceOccupationRequest): Promise<DatesResult>
	{
		try
		{
			const { freeDates }: ResourceOccupationDto = await apiClient.post(
				'Calendar.getResourceOccupation',
				request,
			);

			return [null, freeDates];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async getBookingsDates(request: BookingsDatesRequest): Promise<BookingsDatesResult>
	{
		try
		{
			const dto: BookingsDatesDto = await apiClient.post('Calendar.getBookingsDates', request);

			return [null, mapBookingsDatesDtoToModel(dto)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async getBookingsDatesCount(request: BookingsDatesCountRequest): Promise<BookingsDatesCountResult>
	{
		try
		{
			const dto: BookingsDatesCountDto = await apiClient.post('Calendar.getBookingsDatesCount', request);

			return [null, mapBookingsDatesCountDtoToModel(dto)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	getFreeMarks(query: FreeMarksQuery, context: OccupationContext): Promise<DatesResult>
	{
		return this.#freeMarksRequests.get(
			mapFreeMarksQueryToKey(query),
			() => this.#requestOccupation(query.dateTs, query.resources, context),
		);
	}

	isLastFreeMarksRequest(query: FreeMarksQuery): boolean
	{
		return this.#freeMarksRequests.isLast(mapFreeMarksQueryToKey(query));
	}

	getFreeDatesForResource(
		{ resourceId, dateTs }: FreeDatesForResourceQuery,
		context: OccupationContext,
	): Promise<DatesResult>
	{
		return this.#freeDatesForResourceRequests.get(
			JSON.stringify({ resourceId, dateTs }),
			() => this.#requestOccupation(dateTs, [[resourceId]], context),
		);
	}

	getFilterMarks(filter: BookingsDatesFilterWithWindow, timezone: string): Promise<BookingsDatesResult>
	{
		return this.#filterMarksRequests.get(
			JSON.stringify(filter),
			() => this.getBookingsDates({
				timezone,
				dateFromTs: filter.WITHIN.DATE_FROM,
				dateToTs: filter.WITHIN.DATE_TO,
				filter,
			}),
		);
	}

	isLastFilterMarksRequest(filter: BookingsDatesFilterWithWindow): boolean
	{
		return this.#filterMarksRequests.isLast(JSON.stringify(filter));
	}

	clearFilterMarksCache(): void
	{
		this.#filterMarksRequests.clear();
	}

	getCounterMarks(dateTs: number, timezone: string, force: boolean = false): Promise<DatesResult>
	{
		const key = dateTs.toString();
		const start = (): Promise<DatesResult> => this.#requestCounterMarks(dateTs, timezone);

		return force
			? this.#counterMarksRequests.restart(key, start)
			: this.#counterMarksRequests.get(key, start)
		;
	}

	getBookingsDateCount(filter: BookingsDatesFilter, timezone: string): Promise<BookingsDatesCountResult>
	{
		return this.#bookingsDatesCountRequests.get(
			JSON.stringify(filter),
			() => this.getBookingsDatesCount({ timezone, filter }),
		);
	}

	clearBookingsDateCountCache(): void
	{
		this.#bookingsDatesCountRequests.clear();
	}

	async #requestOccupation(
		dateTs: number,
		resources: number[][],
		{ offset, timezone }: OccupationContext,
	): Promise<DatesResult>
	{
		const now = new Date();
		const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
		const minTs = today.getTime() + offset;

		const dateFromTs = Math.max(minTs, dateTs) / 1000;
		const dateToTs = new Date(dateTs).setMonth(new Date(dateTs).getMonth() + 1) / 1000;

		if (dateToTs <= minTs / 1000)
		{
			return [null, []];
		}

		return this.getResourceOccupation({ timezone, dateFromTs, dateToTs, resources });
	}

	async #requestCounterMarks(dateTs: number, timezone: string): Promise<DatesResult>
	{
		const dateFromTs = dateTs / 1000;
		const dateToTs = new Date(dateTs).setMonth(new Date(dateTs).getMonth() + 1) / 1000;

		const [error, dates] = await this.getBookingsDates({
			timezone,
			dateFromTs,
			dateToTs,
			filter: {
				HAS_COUNTERS_USER_ID: 1,
			},
		});

		if (error !== null)
		{
			return [error, null];
		}

		return [null, dates.foundDatesWithCounters];
	}
}

export const calendarService: CalendarService = new CalendarService();
