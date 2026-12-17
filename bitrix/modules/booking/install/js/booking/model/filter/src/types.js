import { TransferIntent } from 'booking.const';

export type FilterModelState = {
	datesCount: DatesCount,
	fields: FilterFields,
	filterDates: number[],
	fetchingNextDate: boolean,
	filteredBookingsIds: number[],
	filteredMarks: string[],
	isFilterMode: boolean,
	quickFilter: QuickFilter,
	deletingResourceFilter: DeletingResourceFilter | null;
}

export type QuickFilter = {
	hovered: {
		[hour: number]: number,
	},
	active: {
		[hour: number]: number,
	},
	ignoredBookingIds: {
		[bookingId: number]: number,
	},
};

export type DatesCount = {
	count: number,
	minDate: string,
	maxDate: string,
};

export type FilterFields = { [key: string]: string | string[] }

// Deleting a resource is this mode with no boundaries and the `delete` intent, not a mode of its own.
export type DeletingResourceFilter = {
	resourceId: number;
	/** lower boundary of the period in seconds; null means the current moment */
	fromTs: ?number;
	/** upper boundary of the period in seconds; null means every future booking */
	untilTs: ?number;
	intent: $Values<typeof TransferIntent>;
	requestFields: ?FilterFields;
};
