/* eslint-disable */
declare namespace BX.Booking.Feature {
	const favoritesFeature: FavoritesFeature;

	class FavoritesFeature {
		/**
		 * Answers with the order the server confirmed, and with null when it had no say: only an
		 * addition makes the server report the list back.
		 */
		set(favoritesIds: number[]): Promise<number[] | null>;
		/** Answers with the whole favorites list in the personal order of the server, null on failure. */
		add(favoritesIds: number[]): Promise<number[] | null>;
		delete(favoritesIds: number[]): Promise<void>;
	}
}
