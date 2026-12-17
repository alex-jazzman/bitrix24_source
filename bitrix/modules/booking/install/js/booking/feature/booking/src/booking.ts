import { Event, Loc, Runtime } from 'main.core';

import { EventName, Model, type ServiceResult } from 'booking.const';
import { bookingStore } from 'booking.lib.store';
import { resourceFeature } from 'booking.feature.resources';
import {
	formatUnavailableFrom,
	formatUnavailableUntil,
	resourceUnavailability,
	type ResourceUnavailabilityInput,
} from 'booking.lib.resource-unavailability';
import {
	bookingService,
	type BookingDto,
	type BookingListData,
} from 'booking.infrastructure.service.booking';
import { messageService, type MessageDto } from 'booking.infrastructure.service.message';
import {
	bookingFilter,
	type BookingListFilter,
	type BookingUIFilter,
} from 'booking.lib.booking-filter';
import { DatePeriod } from 'booking.lib.date-period';
import { deepToRaw } from 'booking.lib.deep-to-raw';
import { RequestRevisionGuard } from 'booking.lib.request-revision-guard';
import { type BookingModel } from 'booking.model.bookings';
import { mainPageFeature } from 'booking.feature.main-page';

import {
	type BookingSaveResult,
	type NotificationManagerExports,
	type UnavailableResourceError,
} from './types';

const ResourceUnavailableCode = 'BOOKING_RESOURCE_UNAVAILABLE';

export class BookingFeature
{
	#updateRequestRevisionGuard: RequestRevisionGuard = new RequestRevisionGuard();

	// Every method that writes to the store keeps its try/catch: the catch is also the failure
	// path of that write, so a failed request is routed into it.
	async add(booking: BookingModel): Promise<BookingSaveResult>
	{
		const id = booking.id;
		const $store = bookingStore.get();

		try
		{
			await $store.dispatch(`${Model.Interface}/addCreatedFromEmbedBooking`, id);
			await $store.dispatch(`${Model.Filter}/addQuickFilterIgnoredBookingId`, id);
			await $store.dispatch(`${Model.Bookings}/add`, booking);

			const [error, created] = await bookingService.add(booking);

			if (error !== null)
			{
				throw error;
			}

			const { booking: createdBooking, clients } = created;

			void $store.dispatch(`${Model.Clients}/upsertMany`, clients);

			await $store.dispatch(`${Model.Interface}/setAnimationPause`, true);
			await $store.dispatch(`${Model.Interface}/addCreatedFromEmbedBooking`, createdBooking.id);
			await $store.dispatch(`${Model.Filter}/addQuickFilterIgnoredBookingId`, createdBooking.id);
			await $store.dispatch(`${Model.Bookings}/update`, {
				id,
				booking: createdBooking,
			});

			Event.EventEmitter.emit(EventName.CreateBookings, {
				bookings: [createdBooking],
			});

			void mainPageFeature.fetchCounters();

			return {
				success: true,
				booking: createdBooking,
			};
		}
		catch (error)
		{
			void $store.dispatch(`${Model.Bookings}/delete`, id);

			void this.#reportUnavailableResource(error);
			console.error('BookingFeature: add error', error);

			return { success: false };
		}
		finally
		{
			await $store.dispatch(`${Model.Interface}/setAnimationPause`, false);
		}
	}

	async addList(bookings: BookingModel[]): Promise<BookingModel[]>
	{
		const $store = bookingStore.get();

		try
		{
			await $store.dispatch(
				`${Model.Interface}/addCreatedFromEmbedBooking`,
				bookings.map(({ id }: BookingModel) => id),
			);

			const [error, createdBookings] = await bookingService.addList(bookings);

			if (error !== null)
			{
				throw error;
			}

			await Promise.all([
				$store.dispatch(
					`${Model.Interface}/addCreatedFromEmbedBooking`,
					createdBookings.map(({ id }: BookingModel) => id),
				),
				$store.dispatch(`${Model.Bookings}/upsertMany`, createdBookings),
			]);

			Event.EventEmitter.emit(EventName.CreateBookings, {
				bookings: createdBookings,
			});

			void mainPageFeature.fetchCounters();

			return createdBookings;
		}
		catch (error)
		{
			void this.#reportUnavailableResource(error);
			console.error('BookingFeature: add list error', error);

			return [];
		}
	}

	async update(booking: BookingModel): Promise<void>
	{
		const id = booking.id;
		const $store = bookingStore.get();
		const bookingBeforeUpdate = { ...$store.getters[`${Model.Bookings}/getById`](id) };
		const updateRevision = this.#updateRequestRevisionGuard.next(id);

		try
		{
			if (booking.clients)
			{
				// eslint-disable-next-line no-param-reassign
				booking.primaryClient ??= booking.clients[0];
			}

			await $store.dispatch(`${Model.Bookings}/update`, { id, booking });

			const [error, updated] = await bookingService.update(booking);

			if (error !== null)
			{
				throw error;
			}

			const { booking: updatedBooking, clients } = updated;

			if (!this.#updateRequestRevisionGuard.isActual(id, updateRevision))
			{
				return;
			}

			void $store.dispatch(`${Model.Bookings}/update`, {
				id,
				booking: updatedBooking,
			});

			void $store.dispatch(`${Model.Clients}/upsertMany`, clients);

			Event.EventEmitter.emit(EventName.UpdateBooking, {
				oldBooking: deepToRaw(bookingBeforeUpdate),
				newBooking: deepToRaw(updatedBooking),
			});

			void mainPageFeature.fetchCounters();
		}
		catch (error)
		{
			if (!this.#updateRequestRevisionGuard.isActual(id, updateRevision))
			{
				return;
			}

			void $store.dispatch(`${Model.Bookings}/update`, {
				id,
				booking: bookingBeforeUpdate,
			});

			void this.#reportUnavailableResource(error);
			console.error('BookingFeature: update error', error);
		}
	}

	async confirm(id: number, isConfirmed: boolean): Promise<void>
	{
		const $store = bookingStore.get();
		const bookingBeforeUpdate = { ...$store.getters[`${Model.Bookings}/getById`](id) };

		try
		{
			await $store.dispatch(`${Model.Bookings}/update`, { id, booking: { id, isConfirmed } });

			const [error, updatedBooking] = await bookingService.confirm(id, isConfirmed);

			if (error !== null)
			{
				throw error;
			}

			void $store.dispatch(`${Model.Bookings}/update`, {
				id,
				booking: updatedBooking,
			});

			void mainPageFeature.fetchCounters();
		}
		catch (error)
		{
			void $store.dispatch(`${Model.Bookings}/update`, {
				id,
				booking: bookingBeforeUpdate,
			});

			console.error('BookingFeature: confirm error', error);
		}
	}

	async delete(id: number): Promise<void>
	{
		const $store = bookingStore.get();
		const bookingBeforeDelete = { ...$store.getters[`${Model.Bookings}/getById`](id) };

		try
		{
			void $store.dispatch(`${Model.Bookings}/delete`, id);

			const [error] = await bookingService.delete(id);

			if (error !== null)
			{
				throw error;
			}

			Event.EventEmitter.emit(EventName.DeleteBooking, {
				booking: deepToRaw(bookingBeforeDelete),
			});

			await this.#onAfterDelete(id);
		}
		catch (error)
		{
			void $store.dispatch(`${Model.Bookings}/upsert`, bookingBeforeDelete);

			console.error('BookingFeature: delete error', error);
		}
	}

	async deleteList(ids: number[]): Promise<void>
	{
		const $store = bookingStore.get();
		// One event for the whole batch: a listener would otherwise redo its work once per booking.
		const bookingsBeforeDelete: BookingModel[] = ids
			.map((id: number) => $store.getters[`${Model.Bookings}/getById`](id))
			.filter((booking: BookingModel | undefined) => booking !== undefined)
			.map((booking: BookingModel) => deepToRaw(booking))
		;

		try
		{
			void $store.dispatch(`${Model.Bookings}/deleteMany`, ids);

			const [error] = await bookingService.deleteList(ids);

			if (error !== null)
			{
				throw error;
			}

			Event.EventEmitter.emit(EventName.DeleteBookings, {
				bookings: bookingsBeforeDelete,
			});

			await Promise.all(ids.map((id: number) => this.#onAfterDelete(id)));
		}
		catch (error)
		{
			console.error('BookingFeature: delete list error', error);
		}
	}

	async createFromWaitListItem(
		waitListItemId: number,
		booking: BookingModel,
	): Promise<BookingSaveResult>
	{
		const $store = bookingStore.get();
		const id = booking.id;
		const waitListItem = { ...$store.getters[`${Model.WaitList}/getById`](waitListItemId) };

		try
		{
			if ($store.getters[`${Model.Interface}/isWaitListItemCreatedFromEmbed`](waitListItemId))
			{
				await $store.dispatch(`${Model.Interface}/addCreatedFromEmbedBooking`, id);
			}

			await $store.dispatch(`${Model.WaitList}/delete`, waitListItemId);
			await $store.dispatch(`${Model.Bookings}/add`, booking);

			const [error, created] = await bookingService.createFromWaitListItem(waitListItemId, booking);

			if (error !== null)
			{
				throw error;
			}

			const { booking: createdBooking, clients } = created;

			await $store.dispatch(`${Model.Interface}/setAnimationPause`, true);
			await Promise.all([
				$store.dispatch(`${Model.Clients}/upsertMany`, clients),
				$store.dispatch(`${Model.Filter}/addQuickFilterIgnoredBookingId`, createdBooking.id),
				$store.dispatch(`${Model.Bookings}/update`, {
					id,
					booking: createdBooking,
				}),
				$store.dispatch(`${Model.Interface}/addCreatedFromEmbedBooking`, createdBooking.id),
			]);

			Event.EventEmitter.emit(EventName.CreateBookings, {
				bookings: [createdBooking],
			});

			void mainPageFeature.fetchCounters();

			return {
				success: true,
				booking: createdBooking,
			};
		}
		catch (error)
		{
			await $store.dispatch(`${Model.Bookings}/delete`, id);
			await $store.dispatch(`${Model.WaitList}/upsert`, waitListItem);

			void this.#reportUnavailableResource(error);
			console.error('BookingFeature: add from wait list item error', error);

			return {
				success: false,
			};
		}
		finally
		{
			await $store.dispatch(`${Model.Interface}/setAnimationPause`, false);
		}
	}

	// The caller decides what a failure means here: the card tells a deleted category
	// from a refused one by the error, so it is answered with, not only logged.
	async createDeal(id: number, categoryId: number | null = null): Promise<ServiceResult<BookingModel>>
	{
		const [error, updatedBooking] = await bookingService.createDeal(id, categoryId);

		if (error !== null)
		{
			console.error('BookingFeature: create deal error', error);

			return [error, null];
		}

		void bookingStore.get().dispatch(`${Model.Bookings}/update`, {
			id,
			booking: updatedBooking,
		});

		void mainPageFeature.fetchCounters();

		return [null, updatedBooking];
	}

	clearFilterCache(): void
	{
		bookingService.clearFilterCache();
	}

	async filter(fields: BookingUIFilter): Promise<void>
	{
		try
		{
			const filter = bookingFilter.prepareFilter(fields);
			const [error, data] = await bookingService.list(filter);

			if (error !== null)
			{
				throw error;
			}

			void this.#extractFilterData({ data, filter });
		}
		catch (error)
		{
			console.error('BookingFeature: filter error', error);
		}
	}

	async getById(id: number): Promise<void>
	{
		try
		{
			const [error, data] = await bookingService.listByIds([id]);

			if (error !== null)
			{
				throw error;
			}

			await Promise.all([
				bookingStore.get().dispatch(`${Model.Resources}/upsertMany`, data.resources),
				bookingStore.get().dispatch(`${Model.Bookings}/upsertMany`, data.bookings),
				bookingStore.get().dispatch(`${Model.Clients}/upsertMany`, data.clients),
			]);
		}
		catch (error)
		{
			console.error('BookingFeature: getById error', error);
		}
	}

	async canChangeDate(bookingId: number, dateFromTs: number, dateToTs: number): Promise<boolean>
	{
		const [error, canChange] = await bookingService.canChangeDate(bookingId, dateFromTs, dateToTs);

		if (error !== null)
		{
			console.error('BookingFeature: canChangeDate error', error);

			return false;
		}

		return canChange;
	}

	applyPulledBooking(bookingDto: BookingDto): void
	{
		const { booking, resources, clients } = bookingService.fromPullPayload(bookingDto);

		const $store = bookingStore.get();

		void Promise.all([
			$store.dispatch(`${Model.Resources}/upsertMany`, resources),
			$store.dispatch(`${Model.Bookings}/upsert`, booking),
			$store.dispatch(`${Model.Clients}/upsertMany`, clients),
		]);
	}

	applyPulledBookingDeletion(id: number): void
	{
		const $store = bookingStore.get();

		void $store.dispatch(`${Model.Bookings}/delete`, id);
		void $store.dispatch(`${Model.Interface}/addDeletingBooking`, id);
	}

	applyPulledMessage(bookingId: number, messageDto: MessageDto): void
	{
		const message = messageService.fromPullPayload(messageDto);
		const $store = bookingStore.get();
		const booking = $store.getters[`${Model.Bookings}/getById`](bookingId);
		if (!booking)
		{
			return;
		}

		const notifications = $store.getters[`${Model.Dictionary}/getNotifications`];
		const isConfirmation = message.notificationType === notifications.Confirmation?.value;

		void $store.dispatch(`${Model.Bookings}/update`, {
			id: booking.id,
			booking: {
				...booking,
				isConfirmationSent: booking.isConfirmationSent || isConfirmation,
			},
		});
	}

	// The period is read off the refusal, not off the store: the store being behind is why it came.
	async #reportUnavailableResource(error: unknown): Promise<void>
	{
		const refusal = this.#findUnavailableResourceError(error);

		if (refusal === null)
		{
			return;
		}

		const { resourceId, unavailableUntil } = refusal.customData;
		const unavailableFrom = refusal.customData.unavailableFrom ?? null;
		const timeZone = bookingStore.get().getters[`${Model.Interface}/timezone`];

		resourceFeature.applyUnavailability(resourceId, unavailableFrom, unavailableUntil);

		// Core types declare an array, runtime returns the exports object for a single extension.
		const loaded = await Runtime.loadExtension('ui.notification-manager');
		const { Notifier } = loaded as unknown as NotificationManagerExports;

		Notifier.notify({
			id: `booking-resource-unavailable-${resourceId}`,
			text: this.#unavailableResourceText({ unavailableFrom, unavailableUntil }, timeZone),
		});
	}

	// The beginning arrives already raised to now, so one still ahead means a planned period.
	#unavailableResourceText(period: ResourceUnavailabilityInput, timeZone: string): string | null
	{
		if (resourceUnavailability.isUnavailabilityScheduled(period, Date.now()))
		{
			return Loc.getMessage('BOOKING_FEATURE_BOOKING_RESOURCE_UNAVAILABLE_SCHEDULED', {
				'#DATE_FROM#': formatUnavailableFrom(period, timeZone),
				'#DATE_TO#': formatUnavailableUntil(period, timeZone),
			}) ?? null;
		}

		return Loc.getMessage('BOOKING_FEATURE_BOOKING_RESOURCE_UNAVAILABLE', {
			'#DATE_TIME#': formatUnavailableUntil(period, timeZone),
		}) ?? null;
	}

	#findUnavailableResourceError(error: unknown): UnavailableResourceError | null
	{
		const errors = (error as { errors?: UnavailableResourceError[] })?.errors;

		if (!Array.isArray(errors))
		{
			return null;
		}

		// A refusal without a usable moment is not this refusal: there would be nothing to show.
		return errors.find((item: UnavailableResourceError) => (
			item?.code === ResourceUnavailableCode
			&& Number.isFinite(item?.customData?.resourceId)
			&& Number.isFinite(item?.customData?.unavailableUntil)
		)) ?? null;
	}

	async #extractFilterData(
		{ data, filter }: { data: BookingListData, filter: BookingListFilter },
	): Promise<void>
	{
		const $store = bookingStore.get();

		await Promise.all([
			$store.dispatch(`${Model.Resources}/insertMany`, data.resources),
			$store.dispatch(`${Model.Bookings}/insertMany`, data.bookings),
			$store.dispatch(`${Model.Clients}/insertMany`, data.clients),
		]);

		if (!bookingService.isLastListRequest(filter))
		{
			return;
		}

		void $store.dispatch(`${Model.Filter}/setFilteredBookingsIds`, data.bookingIds);
	}

	async #onAfterDelete(id: number): Promise<void>
	{
		const $store = bookingStore.get();
		const editingBookingId = $store.getters[`${Model.Interface}/editingBookingId`];
		if (id === editingBookingId)
		{
			await $store.dispatch(`${Model.Interface}/setEditingBookingId`, 0);

			await mainPageFeature.loadData(DatePeriod.createByCurrentGridMode());

			const resourcesIds = $store.getters[`${Model.Interface}/resourcesIds`];

			mainPageFeature.clearCache(resourcesIds);
		}

		void $store.dispatch(`${Model.Interface}/addDeletingBooking`, id);
	}
}

export const bookingFeature: BookingFeature = new BookingFeature();
