import { Type } from 'main.core';

import { Model } from 'booking.const';
import { bookingStore } from 'booking.lib.store';
import {
	calendarService,
	type BookingsDatesFilterWithWindow,
	type FreeMarksQuery,
	type OccupationContext,
} from 'booking.infrastructure.service.calendar';
import {
	bookingDateCountFilter,
	bookingFilter,
	type BookingUIFilter,
} from 'booking.lib.booking-filter';

import { getNextBookingsDates } from './lib/next-booking-dates';

export class CalendarFeature
{
	clearFilterCache(): void
	{
		calendarService.clearFilterMarksCache();
		this.clearDataCountCache();
	}

	clearDataCountCache(): void
	{
		calendarService.clearBookingsDateCountCache();
	}

	// Every method that writes to the store keeps its try/catch: the catch is also the failure
	// path of that write, so a failed request is routed into it.
	async loadMarks(dateTs: number, resources: number[][]): Promise<void>
	{
		try
		{
			if (!Type.isArrayFilled(resources))
			{
				return;
			}

			const query: FreeMarksQuery = { dateTs, resources };
			const [error, freeMarks] = await calendarService.getFreeMarks(query, this.#occupationContext);

			if (error !== null)
			{
				throw error;
			}

			if (!calendarService.isLastFreeMarksRequest(query))
			{
				return;
			}

			await bookingStore.get().dispatch(`${Model.Interface}/setFreeMarks`, freeMarks);
		}
		catch (error)
		{
			console.error('BookingFeature: loadMarks error', error);
		}
	}

	async loadFilterMarks(fields: BookingUIFilter, inFuture = false): Promise<void>
	{
		try
		{
			const filter = (inFuture
				? bookingDateCountFilter.prepareFutureFilter(fields, true)
				: bookingFilter.prepareFilter(fields, true)) as BookingsDatesFilterWithWindow;

			const [error, marks] = await calendarService.getFilterMarks(filter, this.#timezone);

			if (error !== null)
			{
				throw error;
			}

			const { foundDates, foundDatesWithCounters } = marks;

			if (!calendarService.isLastFilterMarksRequest(filter))
			{
				return;
			}

			await Promise.all([
				bookingStore.get().dispatch(`${Model.Filter}/addFilterDates`, foundDates),
				bookingStore.get().dispatch(`${Model.Filter}/setFilteredMarks`, foundDates),
				bookingStore.get().dispatch(`${Model.Interface}/setCounterMarks`, foundDatesWithCounters),
			]);
		}
		catch (error)
		{
			console.error('BookingFeature: loadFilterMarks error', error);
		}
	}

	async loadCounterMarks(dateTs: number, force = false): Promise<void>
	{
		try
		{
			const [error, counterMarks] = await calendarService.getCounterMarks(dateTs, this.#timezone, force);

			if (error !== null)
			{
				throw error;
			}

			await bookingStore.get().dispatch(`${Model.Interface}/setCounterMarks`, counterMarks);
		}
		catch (error)
		{
			console.error('CalendarFeature: loadCounterMarks error', error);
		}
	}

	async loadBookingsDateCount(fields: BookingUIFilter, futureOnly = false): Promise<void>
	{
		try
		{
			const filter = futureOnly
				? bookingDateCountFilter.prepareFutureOnlyFilter(fields, true)
				: bookingDateCountFilter.prepareUndatedFilter(fields, true);

			const [error, data] = await calendarService.getBookingsDateCount(filter, this.#timezone);

			if (error !== null)
			{
				throw error;
			}

			await bookingStore.get().dispatch(`${Model.Filter}/setDatesCount`, data);
		}
		catch (error)
		{
			console.error('CalendarFeature: loadBookingDatesCount error', error);
		}
	}

	async loadNextFilterMarks(fields: BookingUIFilter, startDateTs: number, limitDateTs: number): Promise<void>
	{
		const $store = bookingStore.get();

		try
		{
			const filter = bookingFilter.prepareFilter(fields, true);

			$store.dispatch(`${Model.Filter}/setFetchingNextDate`, true);
			const { foundDates, foundDatesWithCounters } = await getNextBookingsDates({
				timezone: this.#timezone,
				filter,
				startDateTs,
				limitDateTs,
			});

			await Promise.all([
				bookingStore.get().dispatch(`${Model.Filter}/addFilterDates`, foundDates),
				bookingStore.get().dispatch(`${Model.Filter}/setFilteredMarks`, foundDates),
				bookingStore.get().dispatch(`${Model.Interface}/setCounterMarks`, foundDatesWithCounters),
			]);
		}
		catch (error)
		{
			console.error('BookingFeature: loadNextFilterMarks error', error);
		}
		finally
		{
			$store.dispatch(`${Model.Filter}/setFetchingNextDate`, false);
		}
	}

	async getFreeDatesForResource(resourceId: number, dateTs: number): Promise<string[]>
	{
		// The catch also covers the reads of the store that build the context of the request.
		try
		{
			const [error, freeDates] = await calendarService.getFreeDatesForResource(
				{ resourceId, dateTs },
				this.#occupationContext,
			);

			if (error !== null)
			{
				throw error;
			}

			return freeDates;
		}
		catch (error)
		{
			console.error('CalendarFeature: getFreeDatesForResource error', error);

			return [];
		}
	}

	get #occupationContext(): OccupationContext
	{
		return { offset: this.#offset, timezone: this.#timezone };
	}

	get #offset(): number
	{
		return bookingStore.get().getters[`${Model.Interface}/offset`];
	}

	get #timezone(): string
	{
		return bookingStore.get().getters[`${Model.Interface}/timezone`];
	}
}

export const calendarFeature: CalendarFeature = new CalendarFeature();
