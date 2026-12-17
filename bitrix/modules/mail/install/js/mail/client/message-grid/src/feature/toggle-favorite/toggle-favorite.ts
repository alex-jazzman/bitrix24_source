import { EventEmitter } from 'main.core.events';
import { LiveAnnouncer } from 'ui.a11y';

import { GridEvent, Phrase } from '../../const';
import { FavoriteApi } from '../../infrastructure/service/favorite/favorite';
import { loc } from '../../lib/loc/loc';

/**
 * The registry arrives as an argument rather than being resolved here: two grids share the screen
 * and the one that started last owns the global resolution, so a scenario that asked for it by
 * itself would move the star of a message onto the drafts.
 */
type FavoriteRegistry = {
	setFavorite(rowId: string, isFavorite: boolean): void,
};

type RowQueues = Map<string, RowFavoriteQueue>;

// keyed by the registry as well: the two grids of the screen may hold the same row, each in a star of its own
const registryQueues: WeakMap<FavoriteRegistry, RowQueues> = new WeakMap();

/**
 * A row keeps a single request on its way, so the server stores the clicks of the row in their
 * order. A click only changes the desired state; the next request carries it once the server has
 * answered the previous one.
 */
class RowFavoriteQueue
{
	#registry: FavoriteRegistry;
	#rows: RowQueues;
	#rowId: string;
	#confirmed: boolean;
	#desired: boolean;
	#inFlight: boolean = false;
	#drained: Promise<void>;
	#release: () => void = (): void => {};

	constructor(registry: FavoriteRegistry, rows: RowQueues, rowId: string, confirmed: boolean)
	{
		this.#registry = registry;
		this.#rows = rows;
		this.#rowId = rowId;
		this.#confirmed = confirmed;
		this.#desired = confirmed;
		this.#drained = new Promise((resolve: () => void): void => {
			this.#release = resolve;
		});
	}

	/** The star answers the click before the server does: it carries no text, so the state is said out loud. */
	toggle(target: boolean): Promise<void>
	{
		this.#desired = target;
		this.#registry.setFavorite(this.#rowId, target);
		LiveAnnouncer.announce(loc(target ? Phrase.FavoriteAdded : Phrase.FavoriteRemoved));

		if (!this.#inFlight)
		{
			void this.#send();
		}

		return this.#drained;
	}

	async #send(): Promise<void>
	{
		const sent = this.#desired;
		this.#inFlight = true;

		try
		{
			await FavoriteApi.setState(this.#rowId, sent);
		}
		catch
		{
			this.#onRefused();

			return;
		}

		this.#onStored(sent);
	}

	#onStored(sent: boolean): void
	{
		this.#inFlight = false;
		this.#confirmed = sent;

		try
		{
			// said once the state is stored and never before: the number beside "favorites" in the left menu
			// is counted on this word alone (`list.es6.js:1301`), and a state the server refused is no state
			EventEmitter.emit(GridEvent.FavoritesChanged, { id: this.#rowId, isFavorite: sent });
		}
		finally
		{
			if (this.#desired === this.#confirmed)
			{
				this.#forget();
			}
			else
			{
				void this.#send();
			}
		}
	}

	#onRefused(): void
	{
		this.#inFlight = false;
		this.#forget();

		this.#registry.setFavorite(this.#rowId, this.#confirmed);
		LiveAnnouncer.announce(loc(Phrase.FavoriteError));
	}

	#forget(): void
	{
		if (this.#rows.get(this.#rowId) === this)
		{
			this.#rows.delete(this.#rowId);
		}

		this.#release();
	}
}

/**
 * `isFavorite` is the state the star shows now. The promise settles once the queue of the row is
 * empty, whether the server has stored the last click or refused one on the way.
 */
export function toggleFavorite(
	registry: FavoriteRegistry,
	rowId: string,
	isFavorite: boolean,
): Promise<void>
{
	let rows = registryQueues.get(registry);
	if (!rows)
	{
		rows = new Map();
		registryQueues.set(registry, rows);
	}

	let queue = rows.get(rowId);
	if (!queue)
	{
		queue = new RowFavoriteQueue(registry, rows, rowId, isFavorite);
		rows.set(rowId, queue);
	}

	return queue.toggle(!isFavorite);
}
