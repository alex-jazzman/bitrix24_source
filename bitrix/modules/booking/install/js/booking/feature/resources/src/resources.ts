import { Model } from 'booking.const';
import { deepToRaw } from 'booking.lib.deep-to-raw';
import { bookingStore } from 'booking.lib.store';
import {
	resourceService,
	type ResourceChunkRequest,
	type ResourceDto,
	type ResourceTransferChunkRequest,
} from 'booking.infrastructure.service.resource';
import { resourceSkuRelationsService } from 'booking.infrastructure.service.resource-sku-relations';
import { type BookingModel } from 'booking.model.bookings';
import { type ResourceModel, type ResourceModelWithFile, type ResourceSkuRelationsModel } from 'booking.model.resources';

import {
	SetUnavailabilityOutcome,
	type BookingsChunkResult,
	type BookingsInPeriodCount,
	type ResourceWriteResult,
} from './types';

const TRIAL_POPUP_DELAY = 2000;
const PeriodNotEmptyCode = 'BOOKING_RESOURCE_PERIOD_NOT_EMPTY';

// The numeric code is shared by every failure of the request, so match the stable string code.
function isPeriodNotEmptyRefusal(error: unknown): boolean
{
	const errors = (error as { errors?: { code?: string }[] })?.errors;

	return Array.isArray(errors) && errors.some((item: { code?: string }) => item?.code === PeriodNotEmptyCode);
}

// Mirrors the server: a booking that already holds the target just loses the source.
function replaceResourceId(resourcesIds: number[], resourceId: number, targetResourceId: number): number[]
{
	const holdsTarget = resourcesIds.includes(targetResourceId);

	return resourcesIds.flatMap((id: number) => {
		if (id !== resourceId)
		{
			return [id];
		}

		return holdsTarget ? [] : [targetResourceId];
	});
}

export class ResourceFeature
{
	async add(resource: ResourceModelWithFile, sourceResourceId: number | null = null): Promise<ResourceWriteResult>
	{
		try
		{
			const [error, createdResource] = await resourceService.add(resource, sourceResourceId);

			if (error !== null)
			{
				throw error;
			}

			const store = bookingStore.get();

			store.commit(`${Model.Resources}/upsert`, createdResource);

			if (createdResource.isMain)
			{
				await store.dispatch(`${Model.Favorites}/add`, createdResource.id);
			}

			if (store.getters[`${Model.Interface}/canTurnOnTrial`])
			{
				void this.#turnOnTrial();
			}

			this.#updateResourcesFromFavorites();

			return createdResource;
		}
		catch (error)
		{
			console.error('ResourceFeature: add error', error);

			return error as ResourceWriteResult;
		}
	}

	async update(resource: ResourceModelWithFile): Promise<ResourceWriteResult>
	{
		const id = resource.id;
		const resourceBeforeUpdate = { ...bookingStore.get().getters[`${Model.Resources}/getById`](id) };

		try
		{
			const [error, updatedResource] = await resourceService.update(resource);

			if (error !== null)
			{
				throw error;
			}

			const store = bookingStore.get();

			store.commit(`${Model.Resources}/upsert`, updatedResource);

			if (resourceBeforeUpdate.isMain && !updatedResource.isMain)
			{
				await store.dispatch(`${Model.Favorites}/delete`, id);
			}

			this.#updateResourcesFromFavorites();

			return updatedResource;
		}
		catch (error)
		{
			console.error('ResourceFeature: update error', error);

			return error as ResourceWriteResult;
		}
	}

	async delete(resourceId: number, withFutureBookings: boolean = false): Promise<void>
	{
		try
		{
			const [error, deleteResult] = withFutureBookings
				? await resourceService.forceDelete(resourceId)
				: await resourceService.delete(resourceId);

			if (error !== null)
			{
				throw error;
			}

			const { removedBookingIds } = deleteResult;
			const store = bookingStore.get();
			const updateStoreActions = [
				store.dispatch(`${Model.Resources}/delete`, resourceId),
				store.dispatch(`${Model.Favorites}/delete`, resourceId),
				store.dispatch(`${Model.Interface}/deleteResourceId`, resourceId),
				store.dispatch(`${Model.Interface}/removeDeletingResource`, resourceId),
			];

			if (removedBookingIds)
			{
				updateStoreActions.push(store.dispatch(`${Model.Bookings}/deleteMany`, removedBookingIds));
			}

			await Promise.all(updateStoreActions);
		}
		catch (error)
		{
			console.error('ResourceFeature: delete error', error);
		}
	}

	async hasFutureBookings(resourceId: number): Promise<boolean>
	{
		const [error, hasBookings] = await resourceService.hasFutureBookings(resourceId);

		if (error !== null)
		{
			throw error;
		}

		return hasBookings;
	}

	async hasBookingsInPeriod(resourceId: number, fromTs: number | null, untilTs: number): Promise<boolean>
	{
		const [error, hasBookings] = await resourceService.hasBookingsInPeriod({ resourceId, fromTs, untilTs });

		if (error !== null)
		{
			throw error;
		}

		return hasBookings;
	}

	async countBookingsInPeriod(
		resourceId: number,
		fromTs: number | null,
		untilTs: number,
	): Promise<BookingsInPeriodCount>
	{
		const [error, result] = await resourceService.countBookingsInPeriod({ resourceId, fromTs, untilTs });

		if (error !== null)
		{
			throw error;
		}

		return result;
	}

	async setUnavailability(
		resourceId: number,
		fromTs: number | null,
		untilTs: number,
	): Promise<SetUnavailabilityOutcome>
	{
		const [error] = await resourceService.setUnavailability({ resourceId, fromTs, untilTs });

		if (error !== null)
		{
			if (isPeriodNotEmptyRefusal(error))
			{
				return SetUnavailabilityOutcome.PeriodNotEmpty;
			}

			console.error('ResourceFeature: setUnavailability error', error);

			return SetUnavailabilityOutcome.Failed;
		}

		this.applyUnavailability(resourceId, fromTs, untilTs);

		return SetUnavailabilityOutcome.Done;
	}

	// The store is repaired per chunk: a walk cut short in the middle still has to leave the grid truthful.
	async transferBookingsChunk(request: ResourceTransferChunkRequest): Promise<BookingsChunkResult | null>
	{
		const [error, chunk] = await resourceService.transferBookingsChunk(request);

		if (error !== null)
		{
			console.error('ResourceFeature: transferBookingsChunk error', error);

			return null;
		}

		await this.#applyTransferredBookings(chunk.transferredBookingIds, request);

		return {
			processed: chunk.transferredBookingIds.length + chunk.conflictedBookingIds.length,
			applied: chunk.transferredBookingIds.length,
			cursor: chunk.afterBookingId,
			fromTs: chunk.fromTs,
			isDone: chunk.isDone,
		};
	}

	// A chunk refused halfway still reports what it deleted, so the store is updated before the error branch.
	async removeBookingsChunk(request: ResourceChunkRequest): Promise<BookingsChunkResult | null>
	{
		const [error, chunk] = await resourceService.forceSetUnavailabilityChunk(request);

		if (chunk !== null)
		{
			await this.#applyRemovedBookings(chunk.removedBookingIds);
		}

		if (error !== null)
		{
			console.error('ResourceFeature: removeBookingsChunk error', error);

			return null;
		}

		return {
			processed: chunk.removedBookingIds.length,
			applied: chunk.removedBookingIds.length,
			cursor: chunk.afterBookingId,
			fromTs: chunk.fromTs,
			isDone: chunk.isDone,
		};
	}

	async clearUnavailability(resourceId: number): Promise<boolean>
	{
		const [error] = await resourceService.clearUnavailability(resourceId);

		if (error !== null)
		{
			console.error('ResourceFeature: clearUnavailability error', error);

			return false;
		}

		this.applyUnavailability(resourceId, null, null);

		return true;
	}

	applyUnavailability(resourceId: number, unavailableFrom: number | null, unavailableUntil: number | null): void
	{
		const store = bookingStore.get();
		const resource: ResourceModel | undefined = store.getters[`${Model.Resources}/getById`](resourceId);

		if (!resource)
		{
			return;
		}

		// The getter answers with a reactive proxy: without deepToRaw its nested proxies leak into the raw state.
		void store.dispatch(
			`${Model.Resources}/upsert`,
			deepToRaw({ ...resource, unavailableFrom, unavailableUntil }),
		);
	}

	async loadResourceSkuRelations(): Promise<void>
	{
		try
		{
			const [error, resourcesSkuRelationsModel] = await resourceSkuRelationsService.get();

			if (error !== null)
			{
				throw error;
			}

			await bookingStore.get().dispatch(
				`${Model.Resources}/setResourcesSkuRelations`,
				resourcesSkuRelationsModel,
			);
		}
		catch (error)
		{
			console.error('BookingLoadResourceSkuRelations: error', error);
		}
	}

	async updateResourceSkuRelations(resources: (ResourceSkuRelationsModel | ResourceModel)[]): Promise<void>
	{
		try
		{
			const [error] = await resourceSkuRelationsService.save(resources);

			if (error !== null)
			{
				throw error;
			}

			await bookingStore.get().dispatch(`${Model.Sku}/setReloadRelations`, true);
		}
		catch (error)
		{
			console.error('ResourceFeature updateResourceSkuRelations API error:', error);
		}
	}

	async applyPulledNewResource(resourceDto: ResourceDto): Promise<void>
	{
		const resource = resourceService.fromDto(resourceDto);

		await bookingStore.get().dispatch(`${Model.Resources}/upsert`, resource);

		if (resource.isMain)
		{
			await bookingStore.get().dispatch(`${Model.Favorites}/addMany`, [resource.id]);
		}

		this.#updateResourcesFromFavorites();
	}

	applyPulledResource(resourceDto: ResourceDto): void
	{
		void bookingStore.get().dispatch(
			`${Model.Resources}/upsert`,
			resourceService.fromDto(resourceDto),
		);
	}

	applyPulledResourceDeletion(id: number): void
	{
		const store = bookingStore.get();

		void Promise.all([
			store.dispatch(`${Model.Resources}/delete`, id),
			store.dispatch(`${Model.Favorites}/delete`, id),
			store.dispatch(`${Model.Interface}/deleteResourceId`, id),
		]);
	}

	async #applyRemovedBookings(bookingIds: number[]): Promise<void>
	{
		if (bookingIds.length === 0)
		{
			return;
		}

		const store = bookingStore.get();

		await Promise.all([
			store.dispatch(`${Model.Bookings}/deleteMany`, bookingIds),
			store.dispatch(`${Model.Interface}/removeDeletingBooking`, bookingIds),
		]);
	}

	// `upsertMany` merges, so a booking the grid never loaded would land in the store as a stub.
	async #applyTransferredBookings(
		bookingIds: number[],
		{ resourceId, targetResourceId }: ResourceTransferChunkRequest,
	): Promise<void>
	{
		const store = bookingStore.get();
		const getById = store.getters[`${Model.Bookings}/getById`];

		const transferred = bookingIds
			.map((bookingId: number) => getById(bookingId))
			.filter((booking: BookingModel | void) => Boolean(booking))
			.map((booking: BookingModel) => ({
				id: booking.id,
				resourcesIds: replaceResourceId(booking.resourcesIds, resourceId, targetResourceId),
			}))
		;

		if (transferred.length > 0)
		{
			await store.dispatch(`${Model.Bookings}/upsertMany`, transferred);
		}
	}

	#updateResourcesFromFavorites(): void
	{
		const store = bookingStore.get();
		if (store.getters[`${Model.Filter}/isFilterMode`])
		{
			return;
		}

		void store.dispatch(`${Model.Interface}/setResourcesIds`, store.getters[`${Model.Favorites}/get`]);
	}

	async #turnOnTrial(): Promise<void>
	{
		const store = bookingStore.get();

		await Promise.all([
			store.dispatch(`${Model.Interface}/setCanTurnOnTrial`, false),
			store.dispatch(`${Model.Interface}/setIsFeatureEnabled`, true),
		]);

		await new Promise((resolve) => {
			setTimeout(resolve, TRIAL_POPUP_DELAY);
		});

		await store.dispatch(`${Model.Interface}/setIsShownTrialPopup`, true);
	}
}

export const resourceFeature: ResourceFeature = new ResourceFeature();
