import { createFilterMenuModel } from '../../model/filter-menu-model';

// A shorter list of collections is matched on the page, a longer one is searched by the server.
const LOCAL_COLLECTIONS_LIMIT = 50;
const SEARCH_DELAY_MS = 200;

/**
 * The menu of a filter: loads its list at the first opening, matches the query on the page when the list is
 * whole and asks the server otherwise, keeping the newest answer only.
 */
export function createFilterMenu({ kind, source, currentUserId, pageCollection = null, withAnyone = true }): Object
{
	const model = createFilterMenuModel({ kind, currentUserId, pageCollection, withAnyone });
	const menu = new FilterMenu({ kind, source, model });

	return {
		state: model.state,
		prefetch: menu.prefetch.bind(menu),
		setQuery: menu.setQuery.bind(menu),
		move: (direction) => model.move(direction),
		active: () => model.active(),
		close: menu.close.bind(menu),
	};
}

class FilterMenu
{
	#kind;
	#source;
	#model;
	#loadStarted = false;
	#requestId = 0;
	#controller = null;
	#timer = null;

	constructor({ kind, source, model })
	{
		this.#kind = kind;
		this.#source = source;
		this.#model = model;
	}

	#cancel(): void
	{
		this.#requestId++;
		this.#controller?.abort();
		this.#controller = null;
		clearTimeout(this.#timer);
	}

	async #request(load: boolean, id: number): Promise<void>
	{
		this.#controller = new AbortController();
		const { signal } = this.#controller;
		try
		{
			const items = await (load
				? this.#source.load(this.#kind, { signal })
				: this.#source.search(this.#kind, this.#model.state.query, { signal }));
			if (id !== this.#requestId)
			{
				return;
			}

			if (load)
			{
				this.#model.applyList(items);
			}
			else
			{
				this.#model.applyFound(items);
			}
		}
		catch (error)
		{
			if (id === this.#requestId && error?.name !== 'AbortError')
			{
				this.#model.fail();
			}
		}
	}

	#isLocal(): boolean
	{
		const list = this.#model.list();
		if (!list)
		{
			return false;
		}

		return this.#kind === 'collection'
			? list.length < LOCAL_COLLECTIONS_LIMIT
			: this.#source.isDynamicSearch?.(this.#kind) === false;
	}

	prefetch(): Promise<void>
	{
		this.#cancel();
		this.#loadStarted = true;
		this.#model.startOver();

		return this.#request(true, this.#requestId);
	}

	setQuery(query: string): void
	{
		if (query === this.#model.state.query)
		{
			// The first opening of the menu loads its list; later ones reuse it for the session of the window.
			if (!this.#loadStarted && query.trim() === '')
			{
				this.prefetch();
			}

			return;
		}
		this.#cancel();
		this.#model.setQuery(query);
		const list = this.#model.list();
		if (!list && query.trim() === '')
		{
			this.prefetch();

			return;
		}

		if (list && (this.#isLocal() || query.trim() === ''))
		{
			this.#model.filterList();

			return;
		}
		this.#model.markLoading();
		const id = this.#requestId;
		this.#timer = setTimeout(() => this.#request(false, id), SEARCH_DELAY_MS);
	}

	close(): void
	{
		this.#cancel();
		if (!this.#model.list())
		{
			this.#loadStarted = false;
		}
	}
}
