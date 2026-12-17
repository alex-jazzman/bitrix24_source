import { BookingFilter } from './booking-filter';
import { type BookingListFilter, type BookingListFilterWithPeriod, type BookingUIFilter } from './types';

class BookingDateCountFilter extends BookingFilter
{
	public prepareUndatedFilter(fields: BookingUIFilter, withinMonth = false): BookingListFilter
	{
		const filter: BookingListFilter = super.prepareFilter(fields, withinMonth);

		delete filter.WITHIN;

		return filter;
	}

	public prepareFutureOnlyFilter(fields: BookingUIFilter, withinMonth = false): BookingListFilter
	{
		const filter: BookingListFilter = super.prepareFilter(fields, withinMonth);
		const untilTs = this.getTransferUntilTs();

		filter.WITHIN = {
			DATE_FROM: this.getTransferFromTs(),
			...(untilTs === null ? {} : { DATE_TO: untilTs }),
		};

		return filter;
	}

	public prepareFutureFilter(fields: BookingUIFilter, withinMonth = false): BookingListFilterWithPeriod
	{
		const filter = super.prepareFilter(fields, withinMonth);
		const dateFrom = filter.WITHIN.DATE_FROM;
		const windowStartTs = this.getTransferFromTs();
		const untilTs = this.getTransferUntilTs();

		if (dateFrom < windowStartTs)
		{
			filter.WITHIN.DATE_FROM = windowStartTs;
		}

		const dateTo = filter.WITHIN.DATE_TO;

		if (untilTs !== null && (dateTo === undefined || untilTs < dateTo))
		{
			filter.WITHIN.DATE_TO = untilTs;
		}

		return filter;
	}
}

export const bookingDateCountFilter = new BookingDateCountFilter();
