import { Model } from 'booking.const';
import { bookingStore } from 'booking.lib.store';
import { waitListItemService, type WaitListItemDto } from 'booking.infrastructure.service.wait-list-item';
import { type WaitListItemModel } from 'booking.model.wait-list';
import { mainPageFeature } from 'booking.feature.main-page';

import { type WaitListItemSaveResult } from './types';

export class WaitListFeature
{
	async getById(id: number): Promise<void>
	{
		// The catch stays: it is also the failure path of the store write below.
		try
		{
			const [error, waitListItem] = await waitListItemService.get(id);

			if (error !== null)
			{
				throw error;
			}

			await bookingStore.get().dispatch(`${Model.WaitList}/upsert`, waitListItem);
		}
		catch (error)
		{
			console.error('WaitListFeature. getById error', error);
		}
	}

	// Every optimistic method below keeps its try/catch: the catch is the rollback of the store
	// write that goes out before the request, so a failed request is routed into it.
	async add(waitListItem: WaitListItemModel): Promise<WaitListItemSaveResult>
	{
		const id = waitListItem.id;
		const $store = bookingStore.get();

		try
		{
			await $store.dispatch(`${Model.WaitList}/add`, waitListItem);

			const [error, createdWaitListItem] = await waitListItemService.add(waitListItem);

			if (error !== null)
			{
				throw error;
			}

			await $store.dispatch(`${Model.Interface}/setAnimationPause`, true);
			await $store.dispatch(`${Model.WaitList}/update`, {
				id,
				waitListItem: createdWaitListItem,
			});

			void mainPageFeature.fetchCounters();

			return {
				success: true,
				waitListItem: createdWaitListItem,
			};
		}
		catch (error)
		{
			void $store.dispatch(`${Model.WaitList}/delete`, id);

			console.error('WaitListFeature: add error', error);

			return {
				success: false,
			};
		}
		finally
		{
			await $store.dispatch(`${Model.Interface}/setAnimationPause`, false);
		}
	}

	async createFromBooking(
		bookingId: number,
		waitListItem: WaitListItemModel,
	): Promise<WaitListItemSaveResult>
	{
		const id = waitListItem.id;
		const $store = bookingStore.get();

		try
		{
			if ($store.getters[`${Model.Interface}/isBookingCreatedFromEmbed`](bookingId))
			{
				await $store.dispatch(`${Model.Interface}/addCreatedFromEmbedWaitListItem`, bookingId);
			}

			await $store.dispatch(`${Model.WaitList}/add`, waitListItem);

			const [error, createdWaitListItem] = await waitListItemService.createFromBooking(bookingId);

			if (error !== null)
			{
				throw error;
			}

			await $store.dispatch(`${Model.Interface}/setAnimationPause`, true);
			await Promise.all([
				$store.dispatch(`${Model.WaitList}/update`, {
					id,
					waitListItem: createdWaitListItem,
				}),
				$store.dispatch(
					`${Model.Interface}/addCreatedFromEmbedWaitListItem`,
					createdWaitListItem.id,
				),
			]);

			void mainPageFeature.fetchCounters();

			return {
				success: true,
				waitListItem: createdWaitListItem,
			};
		}
		catch (error)
		{
			void $store.dispatch(`${Model.WaitList}/delete`, id);

			console.error('WaitListFeature: createFromBooking error', error);

			return {
				success: false,
			};
		}
		finally
		{
			await $store.dispatch(`${Model.Interface}/setAnimationPause`, false);
		}
	}

	async update(waitListItem: WaitListItemModel): Promise<void>
	{
		const id = waitListItem.id;
		const $store = bookingStore.get();
		const waitListItemBeforeUpdate = { ...$store.getters[`${Model.WaitList}/getById`](id) };

		try
		{
			await $store.dispatch(`${Model.WaitList}/update`, { id, waitListItem });

			const [error, updated] = await waitListItemService.update(waitListItem);

			if (error !== null)
			{
				throw error;
			}

			const { waitListItem: updatedWaitListItem, clients } = updated;

			await $store.dispatch(`${Model.WaitList}/update`, {
				id,
				waitListItem: updatedWaitListItem,
			});

			await $store.dispatch(`${Model.Clients}/upsertMany`, clients);

			void mainPageFeature.fetchCounters();
		}
		catch (error)
		{
			void $store.dispatch(`${Model.WaitList}/update`, {
				id,
				waitListItem: waitListItemBeforeUpdate,
			});

			console.error('WaitListFeature: update error', error);
		}
	}

	async delete(id: number): Promise<void>
	{
		const $store = bookingStore.get();
		const waitListItem = { ...$store.getters[`${Model.WaitList}/getById`](id) };

		try
		{
			await $store.dispatch(`${Model.WaitList}/delete`, id);

			const [error] = await waitListItemService.delete(id);

			if (error !== null)
			{
				throw error;
			}

			await this.#onAfterDelete(id);
		}
		catch (error)
		{
			await $store.dispatch(`${Model.WaitList}/upsert`, waitListItem);
			console.error('WaitListItemService. delete error', error);
		}
	}

	async deleteList(ids: number[]): Promise<void>
	{
		const $store = bookingStore.get();
		const collection = $store.state[Model.WaitList].collection;
		const waitListItems = ids
			.map((id: number) => ((id in collection) ? { ...collection[id] } : null))
			.filter((waitListItem) => waitListItem !== null)
		;

		try
		{
			await $store.dispatch(`${Model.WaitList}/deleteMany`, ids);

			const [error] = await waitListItemService.deleteList(ids);

			if (error !== null)
			{
				throw error;
			}

			await Promise.all(ids.map((id: number) => this.#onAfterDelete(id)));
		}
		catch (error)
		{
			await $store.dispatch(`${Model.WaitList}/upsertMany`, waitListItems);
			console.error('WaitListFeature. Delete list error', error);
		}
	}

	applyPulledWaitListItem(waitListItemDto: WaitListItemDto): void
	{
		const { waitListItem, clients } = waitListItemService.fromPullPayload(waitListItemDto);

		const $store = bookingStore.get();

		void Promise.all([
			$store.dispatch(`${Model.WaitList}/upsert`, waitListItem),
			$store.dispatch(`${Model.Clients}/upsertMany`, clients),
		]);
	}

	applyPulledWaitListItemDeletion(id: number): void
	{
		const $store = bookingStore.get();

		void $store.dispatch(`${Model.WaitList}/delete`, id);
		$store.commit(`${Model.Interface}/addDeletingWaitListItemId`, id);
	}

	async #onAfterDelete(id: number): Promise<void>
	{
		const $store = bookingStore.get();
		const editingWaitListItemId = $store.getters[`${Model.Interface}/editingWaitListItemId`];
		if (id === editingWaitListItemId)
		{
			await $store.dispatch(`${Model.Interface}/setEditingWaitListItemId`, 0);
		}

		await $store.dispatch(`${Model.Interface}/addDeletingWaitListItemId`, id);
	}
}

export const waitListFeature: WaitListFeature = new WaitListFeature();
