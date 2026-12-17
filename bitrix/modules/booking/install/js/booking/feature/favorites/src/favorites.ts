import { Type } from 'main.core';
import { Model } from 'booking.const';
import { bookingStore } from 'booking.lib.store';
import { favoritesService } from 'booking.infrastructure.service.favorites';

const holdsSameResources = (left: number[], right: number[]): boolean => {
	return left.length === right.length && left.every((id: number) => right.includes(id));
};

export class FavoritesFeature
{
	/**
	 * Answers with the order the server confirmed, and with null when it had no say: only an
	 * addition makes the server report the list back.
	 */
	async set(favoritesIds: number[]): Promise<number[] | null>
	{
		const store = bookingStore.get();
		const currentIds: number[] = store.getters[`${Model.Favorites}/get`];
		const favoritesAdded = favoritesIds.filter((it: number) => !currentIds.includes(it));
		const favoritesDeleted = currentIds.filter((it: number) => !favoritesIds.includes(it));

		void store.dispatch(`${Model.Favorites}/set`, favoritesIds);

		let confirmedIds: number[] | null = null;

		if (Type.isArrayFilled(favoritesAdded))
		{
			confirmedIds = await this.add(favoritesAdded);
		}

		if (Type.isArrayFilled(favoritesDeleted))
		{
			await this.delete(favoritesDeleted);
		}

		if (confirmedIds === null)
		{
			return null;
		}

		// another call, or the pull channel, has changed the composition while the request was in
		// flight: the answer speaks of a list nobody shows any more
		if (!holdsSameResources(store.getters[`${Model.Favorites}/get`], favoritesIds))
		{
			return null;
		}

		// the answer of the add call still holds what the delete call takes away
		const order = confirmedIds.filter((id: number) => favoritesIds.includes(id));

		await store.dispatch(`${Model.Favorites}/set`, order);

		return order;
	}

	/** Answers with the whole favorites list in the personal order of the server, null on failure. */
	async add(favoritesIds: number[]): Promise<number[] | null>
	{
		if (!Type.isArrayFilled(favoritesIds))
		{
			return null;
		}

		const [error, confirmedIds] = await favoritesService.add(favoritesIds);

		if (error !== null)
		{
			console.error('FavoritesFeature: add error', error);

			return null;
		}

		return confirmedIds;
	}

	async delete(favoritesIds: number[]): Promise<void>
	{
		if (!Type.isArrayFilled(favoritesIds))
		{
			return;
		}

		const [error] = await favoritesService.delete(favoritesIds);

		if (error !== null)
		{
			console.error('FavoritesFeature: delete error', error);
		}
	}
}

export const favoritesFeature: FavoritesFeature = new FavoritesFeature();
