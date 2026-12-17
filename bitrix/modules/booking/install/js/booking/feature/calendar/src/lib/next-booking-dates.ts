import {
	calendarService,
	type BookingsDates,
	type BookingsDatesFilter,
	type BookingsDatesFilterWithWindow,
} from 'booking.infrastructure.service.calendar';

export type NextBookingsDatesRequest = {
	timezone: string,
	filter: BookingsDatesFilter,
	startDateTs: number,
	limitDateTs: number,
};

type WindowDates = {
	fromDate: Date,
	toDate: Date,
};

export async function getNextBookingsDates(request: NextBookingsDatesRequest): Promise<BookingsDates>
{
	const { timezone, filter, startDateTs, limitDateTs } = request;

	const generator = requestNextBookingDatesGenerator(
		startDateTs,
		limitDateTs,
		filter,
		async (windowFilter: BookingsDatesFilterWithWindow): Promise<BookingsDates> => {
			const [error, dates] = await calendarService.getBookingsDates({
				timezone,
				dateFromTs: windowFilter.WITHIN.DATE_FROM,
				dateToTs: windowFilter.WITHIN.DATE_TO,
				filter: windowFilter,
			});

			if (error !== null)
			{
				throw error;
			}

			return dates;
		},
	);

	const found = await generator.next();

	return found.done === true ? { foundDates: [], foundDatesWithCounters: [] } : found.value;
}

async function* requestNextBookingDatesGenerator(
	startDateTs: number,
	limitDateTs: number,
	filter: BookingsDatesFilter,
	request: (filter: BookingsDatesFilterWithWindow) => Promise<BookingsDates>,
): AsyncGenerator<BookingsDates, void>
{
	const direction = startDateTs < limitDateTs ? 1 : -1;
	const getWithin = getWithinBuilder(3, direction, limitDateTs);
	let { fromDate, toDate } = getWithin(new Date(startDateTs));

	const isLimit = (toDateTs: number): boolean => {
		return direction === 1 ? toDateTs > limitDateTs : toDateTs < limitDateTs;
	};

	while (!isLimit(fromDate.getTime()))
	{
		// Sequential on purpose: every window starts where the previous one ended.
		// eslint-disable-next-line no-await-in-loop
		const data = await request({
			...filter,
			WITHIN: {
				DATE_FROM: fromDate.getTime() / 1000,
				DATE_TO: toDate.getTime() / 1000,
			},
		});

		const nextDates = getWithin(direction === 1 ? toDate : fromDate);
		fromDate = nextDates.fromDate;
		toDate = nextDates.toDate;

		if (data.foundDates.length > 0)
		{
			yield data;
		}
	}
}

function getWithinBuilder(duration: number, direction: 1 | -1, limitDateTs: number): (firstDate: Date) => WindowDates
{
	let intervalDuration = duration;

	return function(firstDate: Date): WindowDates {
		intervalDuration++;

		const secondDate = new Date(firstDate);
		secondDate.setMonth(secondDate.getMonth() + (intervalDuration + 1) * direction);
		secondDate.setDate(0);

		if (direction === 1)
		{
			return {
				fromDate: firstDate,
				toDate: secondDate.getDate() > limitDateTs ? new Date(limitDateTs) : secondDate,
			};
		}

		const fromDate = secondDate.getTime() < limitDateTs ? new Date(limitDateTs) : secondDate;
		const toDate = firstDate;

		if (toDate.getTime() === fromDate.getTime())
		{
			toDate.setDate(toDate.getDate() + 1);
		}

		return {
			fromDate,
			toDate,
		};
	};
}
