/* eslint-disable */
type FavoritesRequest = {
	resourcesIds: number[];
};

declare namespace BX.Booking.Infrastructure.Service {
	const favoritesService: FavoritesService;

	class FavoritesService {
		/** Answers with the whole favorites list of the manager in the personal order the server keeps. */
		add(resourcesIds: number[]): Promise<BX.Booking.Const.ServiceResult<number[]>>;
		delete(resourcesIds: number[]): Promise<BX.Booking.Const.ServiceResult<void>>;
	}
}
