import { Model } from 'booking.const';
import { bookingStore } from 'booking.lib.store';
import { resourceOrderService } from 'booking.infrastructure.service.resource-order';
import { type MoveResourcePayload } from 'booking.model.interface';

export type ResourceOrderSnapshot = {
	favoritesIds: number[],
	resourcesIds: number[],
};

type ResourceMove = {
	resourceId: number,
	afterResourceId: number | null,
};

/**
 * The move to tell the server about: the resource and the one it now stands behind.
 *
 * The anchor is taken from the favorites list rather than from the grid. The grid mixes in pinned
 * resources and the ones pulled from bookings; they hold no place in the order, and the server
 * refuses an anchor it does not keep an order for. The resource in front of the moved one in the
 * favorites is the nearest member of the order, so the anchor is one the server accepts by
 * construction. A resource the order never had is not moved at all.
 */
const resolveMove = (resourceId: number, favoritesIds: number[]): ResourceMove | null => {
	const position = favoritesIds.indexOf(resourceId);

	if (position === -1)
	{
		return null;
	}

	return {
		resourceId,
		afterResourceId: position === 0 ? null : favoritesIds[position - 1],
	};
};

// ids missing from resourcesIds keep their relative order at the tail
const reorderFavoritesIds = (favoritesIds: number[], resourcesIds: number[]): number[] => {
	const favorites = new Set(favoritesIds);
	const ranked = new Set(resourcesIds.filter((id: number) => favorites.has(id)));

	return [...ranked, ...favoritesIds.filter((id: number) => !ranked.has(id))];
};

/**
 * Takes the order back without taking the composition with it: `ids` says who is on the grid now,
 * `order` says how the ones it knows used to lie. An id the order never saw keeps the slot it
 * holds, so a resource that arrived while the request was in flight neither disappears nor moves.
 */
export const restoreOrder = (ids: number[], order: number[]): number[] => {
	const current = new Set(ids);
	const ranked = order.filter((id: number) => current.has(id));
	const known = new Set(ranked);
	const restored = [...ids];
	let next = 0;

	ids.forEach((id: number, index: number) => {
		if (known.has(id))
		{
			restored[index] = ranked[next];
			next += 1;
		}
	});

	return restored;
};

export class ResourceOrderFeature
{
	#saveChain: Promise<unknown> = Promise.resolve();
	#pendingSaves: number = 0;
	#rollbackSnapshot: ResourceOrderSnapshot | null = null;

	// the personal order is stored as the favorites list: the interface getter mixes in pinned
	// resources and the ones pulled from bookings, they are not a part of the order
	getSnapshot(): ResourceOrderSnapshot
	{
		const store = bookingStore.get();

		return {
			favoritesIds: store.getters[`${Model.Favorites}/get`],
			resourcesIds: store.state[Model.Interface].resourcesIds,
		};
	}

	moveResource(payload: MoveResourcePayload): void
	{
		const store = bookingStore.get();
		const previousResourcesIds = store.state[Model.Interface].resourcesIds;

		void store.dispatch(`${Model.Interface}/moveResourceId`, payload);

		const resourcesIds = store.state[Model.Interface].resourcesIds;

		if (resourcesIds === previousResourcesIds)
		{
			return;
		}

		void store.dispatch(
			`${Model.Favorites}/set`,
			reorderFavoritesIds(store.getters[`${Model.Favorites}/get`], resourcesIds),
		);
	}

	/**
	 * Sends the move the gesture made, and puts the order the server took last back when it refuses
	 * one. Resolves with whether the server has taken the move: neither a resource the order does
	 * not hold nor a write dropped behind a refused one reaches the server, and the caller has
	 * nothing to report about them.
	 *
	 * The place of `resourceId` is read off the order the gesture left behind, not off `snapshot`:
	 * the anchor has to be the one it stands behind now. Writes are serialized, so the order the
	 * server keeps is the order of the gestures and every move lands on the layout the previous one
	 * left. A refusal goes back to the order the server took last and drops the writes still queued
	 * behind it, which is what keeps the grid and the server from parting ways. That order is
	 * `snapshot` for the first write of a series and the layout the write before it left for the
	 * rest; going back to the start of the series would wipe out an order the server already holds.
	 * The composition is not part of it: the grid keeps whatever it holds by then.
	 */
	save(snapshot: ResourceOrderSnapshot, resourceId: number): Promise<boolean>
	{
		const order = this.getSnapshot();
		const move = resolveMove(resourceId, order.favoritesIds);

		if (move === null)
		{
			return Promise.resolve(false);
		}

		if (this.#pendingSaves === 0)
		{
			this.#rollbackSnapshot = snapshot;
		}

		this.#pendingSaves += 1;

		const saved = this.#saveChain.then((): Promise<boolean> => this.#send(move, order));

		this.#saveChain = saved.catch(() => {});

		return saved;
	}

	async #send(move: ResourceMove, order: ResourceOrderSnapshot): Promise<boolean>
	{
		try
		{
			if (this.#rollbackSnapshot === null)
			{
				return false;
			}

			const [error] = await resourceOrderService.moveResource(move.resourceId, move.afterResourceId);

			if (error !== null)
			{
				this.restore(this.#rollbackSnapshot);
				this.#rollbackSnapshot = null;

				throw error;
			}

			this.#rollbackSnapshot = order;

			return true;
		}
		finally
		{
			this.#pendingSaves -= 1;
		}
	}

	/**
	 * Puts the order of `snapshot` back: a refused write takes it, and so does a gesture the user
	 * cancels before letting go.
	 */
	restore(snapshot: ResourceOrderSnapshot): void
	{
		const store = bookingStore.get();
		const current = this.getSnapshot();
		const resourcesIds = restoreOrder(current.resourcesIds, snapshot.resourcesIds);
		const favoritesIds = restoreOrder(current.favoritesIds, snapshot.favoritesIds);

		void store.dispatch(`${Model.Interface}/setResourcesIds`, resourcesIds);
		void store.dispatch(`${Model.Favorites}/set`, favoritesIds);
	}
}

export const resourceOrderFeature: ResourceOrderFeature = new ResourceOrderFeature();
