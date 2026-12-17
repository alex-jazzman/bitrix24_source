import { bookingStore } from 'booking.lib.store';
import { Model } from 'booking.const';
import { mainPageFeature } from 'booking.feature.main-page';
import { favoritesFeature } from 'booking.feature.favorites';

import { keepPersonalOrder } from './personal-order';

/**
 * The grid takes the new composition at once, laid out by the order it already shows. Only the
 * server knows where a resource that comes back belongs - it hands out weights to visible resources
 * alone - so whenever the composition grew, its answer replaces that first guess.
 */
export async function hideResources(ids: number[]): Promise<void>
{
	const store = bookingStore.get();
	const orderedIds = keepPersonalOrder(ids, store.getters[`${Model.Favorites}/get`]);

	await store.dispatch(`${Model.Interface}/setResourcesIds`, orderedIds);

	mainPageFeature.clearCache(orderedIds);

	if (store.getters[`${Model.Interface}/isEditingBookingMode`])
	{
		await store.dispatch(`${Model.Favorites}/set`, orderedIds);

		return;
	}

	const confirmedIds = await favoritesFeature.set(orderedIds);

	if (confirmedIds !== null)
	{
		await store.dispatch(`${Model.Interface}/setResourcesIds`, confirmedIds);
	}
}

/**
 * The filter narrows the grid down to the resources of the bookings it left, and it finds them in
 * the order of those bookings. Only the composition is temporary: the slice is laid out by the
 * personal order, and a resource that order does not know goes to the tail.
 */
export async function showFilteredResources(ids: number[]): Promise<void>
{
	const store = bookingStore.get();
	const orderedIds = keepPersonalOrder(ids, store.getters[`${Model.Favorites}/get`]);

	await store.dispatch(`${Model.Interface}/setResourcesIds`, orderedIds);
}
