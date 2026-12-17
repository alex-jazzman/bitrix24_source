import { bookingStore } from 'booking.lib.store';
import { Model, TransferIntent } from 'booking.const';
import { RemoveResource } from 'booking.lib.remove-resource';
import { DisableResource } from 'booking.lib.disable-resource';
import { calendarFeature } from 'booking.feature.calendar';
import { type BookingModel } from 'booking.model.bookings';

export function getResourceBookings(dateTs: ?number): BookingModel[]
{
	const selectedDateTs = dateTs || bookingStore.get().getters[`${Model.Interface}/selectedDateTs`];
	const resourceId = bookingStore.get().getters[`${Model.Filter}/deletingResource`]?.id;

	return bookingStore.get().getters[`${Model.Bookings}/getByDateAndResources`](selectedDateTs, [resourceId]);
}

export async function updateFilterResultCounter(): Promise<void>
{
	const $store = bookingStore.get();
	const fields = $store.getters[`${Model.Filter}/fields`];

	calendarFeature.clearDataCountCache();
	await calendarFeature.loadBookingsDateCount(fields, true);
}

export async function updateFilterMarks(): void
{
	const $store = bookingStore.get();
	const fields = $store.getters[`${Model.Filter}/fields`];

	await $store.dispatch(`${Model.Filter}/setFilteredMarks`, []);

	calendarFeature.clearFilterCache();
	await calendarFeature.loadFilterMarks(fields);
}

// The deletion scenario has no upper bound; a bounded transfer lets a booking leave by moving later.
export function isBoundedTransfer(): boolean
{
	return bookingStore.get().getters[`${Model.Filter}/transferUntilTs`] !== null;
}

// Both intents are named on purpose: the default branch would offer to delete a resource asked to be disabled.
export async function tryFinishTransferAgain(resourceId: number): Promise<void>
{
	if (bookingStore.get().getters[`${Model.Filter}/datesCount`]?.count > 0)
	{
		return;
	}

	switch (bookingStore.get().getters[`${Model.Filter}/transferIntent`])
	{
		case TransferIntent.Disable:
			await (new DisableResource(resourceId)).runAfterMoveBookings();
			break;

		case TransferIntent.Delete:
		default:
			await (new RemoveResource(resourceId)).runAfterMoveBookings();
			break;
	}
}
