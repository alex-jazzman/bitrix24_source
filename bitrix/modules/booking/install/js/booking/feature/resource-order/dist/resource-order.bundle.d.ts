/* eslint-disable */
type ResourceOrderSnapshot = {
	favoritesIds: number[];
	resourcesIds: number[];
};

declare namespace BX.Booking.Feature {
	const resourceOrderFeature: ResourceOrderFeature;

	class ResourceOrderFeature {
		getSnapshot(): ResourceOrderSnapshot;
		moveResource(payload: BX.Booking.Model.MoveResourcePayload): void;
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
		save(snapshot: ResourceOrderSnapshot, resourceId: number): Promise<boolean>;
		/**
		 * Puts the order of `snapshot` back: a refused write takes it, and so does a gesture the user
		 * cancels before letting go.
		 */
		restore(snapshot: ResourceOrderSnapshot): void;
	}
}
