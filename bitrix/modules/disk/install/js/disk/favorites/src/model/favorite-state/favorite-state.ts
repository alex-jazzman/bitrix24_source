export type FavoriteStateListener = (id: number) => void;

/**
 * The marks of the rows of the list and the rows whose change is still waiting for the server.
 * A redraw of the list hydrates the marks again, but a pending row keeps the state the click gave it:
 * the redraw was read before the answer and would undo the optimistic change.
 */
export class FavoriteStateStore
{
	#favorites: Map<number, boolean> = new Map();
	#pending: Set<number> = new Set();
	#listeners: Set<FavoriteStateListener> = new Set();

	hydrate(entries: Array<[number, boolean]>): void
	{
		entries.forEach(([id, isFavorite]: [number, boolean]) => {
			if (!this.#pending.has(id))
			{
				this.#write(id, isFavorite);
			}
		});
	}

	isFavorite(id: number): boolean
	{
		return this.#favorites.get(id) === true;
	}

	set(id: number, isFavorite: boolean): void
	{
		this.#write(id, isFavorite);
	}

	isPending(id: number): boolean
	{
		return this.#pending.has(id);
	}

	setPending(id: number, pending: boolean): void
	{
		if (this.#pending.has(id) === pending)
		{
			return;
		}

		if (pending)
		{
			this.#pending.add(id);
		}
		else
		{
			this.#pending.delete(id);
		}

		this.#notify(id);
	}

	subscribe(listener: FavoriteStateListener): () => void
	{
		this.#listeners.add(listener);

		return (): void => {
			this.#listeners.delete(listener);
		};
	}

	#write(id: number, isFavorite: boolean): void
	{
		const known = this.#favorites.has(id);
		if (known && this.#favorites.get(id) === isFavorite)
		{
			return;
		}

		this.#favorites.set(id, isFavorite);
		if (known || isFavorite)
		{
			this.#notify(id);
		}
	}

	#notify(id: number): void
	{
		[...this.#listeners].forEach((listener: FavoriteStateListener) => listener(id));
	}
}
