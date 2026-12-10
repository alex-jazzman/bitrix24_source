import {
	FavoritesRequestError,
	type FavoriteItemResult,
} from '../../infrastructure/service/favorites/favorites';
import { type FavoriteBulkAction } from '../notify-result/notify-result';
import { isGoneStatus, requestFavorites, type ToggleFavoriteDeps } from '../toggle-favorite/toggle-favorite';

export type BulkSummary = {
	succeeded: number[],
	failed: number[],
	gone: number[],
};

const CHUNK_SIZE = 100;

function toChunks(objectIds: number[]): number[][]
{
	const chunks: number[][] = [];
	for (let offset = 0; offset < objectIds.length; offset += CHUNK_SIZE)
	{
		chunks.push(objectIds.slice(offset, offset + CHUNK_SIZE));
	}

	return chunks;
}

function uniqueIds(objectIds: number[]): number[]
{
	return [...new Set(objectIds.filter((id: number) => Number.isInteger(id) && id > 0))];
}

type ChunkOutcome = {
	items: FavoriteItemResult[],
	retryable: boolean,
};

async function sendChunk(action: FavoriteBulkAction, chunk: number[], deps: ToggleFavoriteDeps): Promise<ChunkOutcome>
{
	try
	{
		const items = await requestFavorites(deps.service, action === 'add', chunk);

		return { items, retryable: true };
	}
	catch (error)
	{
		const retryable = error instanceof FavoritesRequestError ? error.retryable : true;
		const items = chunk.map((objectId: number): FavoriteItemResult => {
			return { objectId, status: 'failed', isFavorite: null };
		});

		return { items, retryable };
	}
}

/**
 * Puts the answer of one chunk on its rows; tells whether a failed row of it may succeed on a repeat.
 */
function applyChunk(
	action: FavoriteBulkAction,
	chunk: number[],
	outcome: ChunkOutcome,
	summary: BulkSummary,
	deps: ToggleFavoriteDeps,
): boolean
{
	const byId = new Map(outcome.items.map((result: FavoriteItemResult) => [result.objectId, result]));
	let hasFailed = false;
	for (const objectId of chunk)
	{
		const result = byId.get(objectId);
		if (!result || result.status === 'failed')
		{
			summary.failed.push(objectId);
			hasFailed = true;
		}
		else if (isGoneStatus(result.status))
		{
			summary.gone.push(objectId);
			deps.store.set(objectId, false);
		}
		else
		{
			summary.succeeded.push(objectId);
			deps.store.set(objectId, result.isFavorite ?? action === 'add');
		}
	}

	return hasFailed && outcome.retryable;
}

function notifySummary(
	action: FavoriteBulkAction,
	summary: BulkSummary,
	retryable: boolean,
	deps: ToggleFavoriteDeps,
): void
{
	const { notify } = deps;
	const failed = [...summary.failed];
	const retry = retryable && failed.length > 0
		? (): void => {
			void runBulk(action, failed, deps);
		}
		: null;

	if (summary.failed.length === 0 && summary.gone.length === 0)
	{
		notify.bulkSucceeded(action);
	}
	else if (summary.succeeded.length === 0)
	{
		notify.bulkFailed(retry);
	}
	else
	{
		notify.bulkPartial(summary.succeeded.length, summary.failed.length + summary.gone.length, retry);
	}
}

/**
 * Adds or removes many objects: chunks of 100 ids go one after another, a refused chunk fails all its ids
 * and does not stop the next ones; every row takes the state the server answered for it.
 */
export async function runBulk(
	action: FavoriteBulkAction,
	objectIds: number[],
	deps: ToggleFavoriteDeps,
): Promise<BulkSummary>
{
	const { store } = deps;
	const summary: BulkSummary = { succeeded: [], failed: [], gone: [] };
	const ids = uniqueIds(objectIds);
	if (ids.length === 0)
	{
		return summary;
	}

	// A row already waiting for a single click keeps its own pending mark.
	const ownPending = ids.filter((id: number) => !store.isPending(id));
	ownPending.forEach((id: number) => store.setPending(id, true));

	let retryable = false;
	for (const chunk of toChunks(ids))
	{
		// eslint-disable-next-line no-await-in-loop -- the chunks are sent one after another on purpose
		const outcome = await sendChunk(action, chunk, deps);
		retryable = applyChunk(action, chunk, outcome, summary, deps) || retryable;
	}

	ownPending.forEach((id: number) => store.setPending(id, false));
	summary.gone.forEach((objectId: number) => deps.onRowGone(objectId));
	notifySummary(action, summary, retryable, deps);

	return summary;
}
