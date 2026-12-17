import { Event, Type } from 'main.core';

import { bookingStore } from 'booking.lib.store';
import { EventName, Model } from 'booking.const';
import { type BookingModel } from 'booking.model.bookings';

import {
	getResourceBookings,
	isBoundedTransfer,
	tryFinishTransferAgain,
	updateFilterMarks,
	updateFilterResultCounter,
} from './lib/deleting-resource-filter-updates';

// A batch is answered once, not booking by booking: each answer asks the server for the counter anew.
async function applyDeletedBookings(bookings: BookingModel[]): Promise<void>
{
	const id = bookingStore.get().getters[`${Model.Filter}/deletingResource`]?.id;
	const ofResource = bookings.filter(({ resourcesIds }) => (resourcesIds || []).includes(id));

	if (ofResource.length === 0)
	{
		return;
	}

	await updateFilterResultCounter();

	const datesTs = new Set(ofResource.map(({ dateFromTs }) => dateFromTs));
	const isAnyDateEmptied = [...datesTs].some(
		(dateFromTs: number) => getResourceBookings(new Date(dateFromTs)).length === 0,
	);

	if (isAnyDateEmptied)
	{
		void updateFilterMarks();
	}

	void tryFinishTransferAgain(id);
}

class DeletingResourceFilterResultCountActualizer
{
	subscribe(): void
	{
		Event.EventEmitter.subscribe(EventName.CreateBookings, this.afterCreateBooking);
		Event.EventEmitter.subscribe(EventName.DeleteBooking, this.afterDeleteBooking);
		Event.EventEmitter.subscribe(EventName.DeleteBookings, this.afterDeleteBookings);
		Event.EventEmitter.subscribe(EventName.UpdateBooking, this.afterUpdateBooking);
	}

	unsubscribe(): void
	{
		Event.EventEmitter.unsubscribe(EventName.CreateBookings, this.afterCreateBooking);
		Event.EventEmitter.unsubscribe(EventName.DeleteBooking, this.afterDeleteBooking);
		Event.EventEmitter.unsubscribe(EventName.DeleteBookings, this.afterDeleteBookings);
		Event.EventEmitter.unsubscribe(EventName.UpdateBooking, this.afterUpdateBooking);
	}

	afterCreateBooking({ data }): void
	{
		const id = bookingStore.get().getters[`${Model.Filter}/deletingResource`]?.id;
		const bookings = data.bookings || [];

		if (!Type.isArray(bookings) || bookings.every(({ resourcesIds }) => !resourcesIds.includes(id)))
		{
			return;
		}

		void updateFilterResultCounter();

		const selectedDateTs = bookingStore.get().getters[`${Model.Interface}/selectedDateTs`];
		const resourceBookings = bookingStore.get().getters[`${Model.Bookings}/getByDateAndResources`](
			selectedDateTs,
			[id],
		);
		if (resourceBookings.length === 1)
		{
			void updateFilterMarks();
		}
	}

	async afterDeleteBooking({ data }): void
	{
		await applyDeletedBookings([data.booking]);
	}

	async afterDeleteBookings({ data }): void
	{
		await applyDeletedBookings(Type.isArray(data.bookings) ? data.bookings : []);
	}

	async afterUpdateBooking({ data }): void
	{
		const oldResourcesIds = data.oldBooking.resourcesIds;
		const newResourcesIds = data.newBooking.resourcesIds;
		const id = bookingStore.get().getters[`${Model.Filter}/deletingResource`]?.id;

		const staysOnResource = oldResourcesIds.includes(id) && newResourcesIds.includes(id);
		const isUnrelated = !oldResourcesIds.includes(id) && !newResourcesIds.includes(id);

		// In a bounded transfer, carrying a booking past the term takes it out of the period too.
		if (isUnrelated || (staysOnResource && !isBoundedTransfer()))
		{
			return;
		}

		await updateFilterResultCounter();

		if (getResourceBookings().length < 2)
		{
			void updateFilterMarks();
		}

		void tryFinishTransferAgain(id);
	}
}

export const deletingResourceFilterResultCountActualizer = new DeletingResourceFilterResultCountActualizer();
