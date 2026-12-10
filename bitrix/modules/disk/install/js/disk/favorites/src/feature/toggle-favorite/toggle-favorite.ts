import {
	FavoritesRequestError,
	type FavoriteItemResult,
} from '../../infrastructure/service/favorites/favorites';
import { type FavoriteStateStore } from '../../model/favorite-state/favorite-state';
import { type FavoriteNotifier } from '../notify-result/notify-result';

export type FavoritesService = {
	addFavorites(objectIds: number[]): Promise<FavoriteItemResult[]>,
	removeFavorites(objectIds: number[]): Promise<FavoriteItemResult[]>,
};

export type FavoriteItem = {
	objectId: number,
	isFolder: boolean,
	name?: string,
};

export type ToggleFavoriteDeps = {
	store: FavoriteStateStore,
	service: FavoritesService,
	notify: FavoriteNotifier,
	onRowGone: (id: number) => void,
};

export function isGoneStatus(status: FavoriteItemResult['status']): boolean
{
	return status === 'accessDenied' || status === 'notFound';
}

export function requestFavorites(
	service: FavoritesService,
	isFavorite: boolean,
	objectIds: number[],
): Promise<FavoriteItemResult[]>
{
	return isFavorite ? service.addFavorites(objectIds) : service.removeFavorites(objectIds);
}

async function applyFavorite(item: FavoriteItem, isFavorite: boolean, deps: ToggleFavoriteDeps): Promise<void>
{
	const { objectId, isFolder } = item;
	const { store, service, notify } = deps;
	if (store.isPending(objectId))
	{
		return;
	}

	const previous = store.isFavorite(objectId);
	const retry = (): void => {
		void applyFavorite(item, isFavorite, deps);
	};

	store.set(objectId, isFavorite);
	store.setPending(objectId, true);

	let result: FavoriteItemResult | null = null;
	try
	{
		const items = await requestFavorites(service, isFavorite, [objectId]);
		result = items.find((candidate: FavoriteItemResult) => candidate.objectId === objectId) ?? null;
	}
	catch (error)
	{
		store.set(objectId, previous);
		store.setPending(objectId, false);
		const retryable = error instanceof FavoritesRequestError ? error.retryable : true;
		notify.error(retryable ? retry : null);

		return;
	}

	if (result === null || result.status === 'failed')
	{
		store.set(objectId, previous);
		store.setPending(objectId, false);
		notify.error(retry);

		return;
	}

	if (isGoneStatus(result.status))
	{
		store.set(objectId, false);
		store.setPending(objectId, false);
		deps.onRowGone(objectId);
		notify.gone();

		return;
	}

	const actual = result.isFavorite ?? isFavorite;
	store.set(objectId, actual);
	store.setPending(objectId, false);
	notify.changed(actual, isFolder, item.name ?? '');
}

/**
 * Turns the star of one object over: the star changes at once and takes the state the server answered.
 * A click while the previous one is still waiting for the answer is ignored.
 */
export function toggleFavorite(item: FavoriteItem, deps: ToggleFavoriteDeps): Promise<void>
{
	if (deps.store.isPending(item.objectId))
	{
		return Promise.resolve();
	}

	return applyFavorite(item, !deps.store.isFavorite(item.objectId), deps);
}
