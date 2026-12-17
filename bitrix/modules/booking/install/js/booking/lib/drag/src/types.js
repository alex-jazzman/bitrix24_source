import { type BookingModel } from 'booking.model.bookings';
import { type Cell } from 'booking.model.interface';

export type MoveBookingOnGridParams = {
	bookingId: number | string,
	resourceId: number,
	cell: Cell,
};

export type CreateBookingFromWaitListItemParams = {
	waitListItemId: number,
	cell: Cell,
};

export type EditingState = {
	editingBookingId: number | string,
	editingWaitListItemId: number | string,
};

export type BookingGridDragPolicyParams = {
	booking: BookingModel | null,
	isWeekMode: boolean,
};

export type BookingCheckListDragPolicyParams = {
	draggedBookingId: number | string | null,
	draggedBookingResourceId: ?number,
};
