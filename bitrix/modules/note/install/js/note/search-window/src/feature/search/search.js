import { Type } from 'main.core';

import { createSearchWindowModel } from '../../model/search-window-model';

/**
 * The search of the window and of the screen of the phone: asks the answers for the query and its settings,
 * pages them, keeps the newest one only and remembers the search for the page.
 */
export function createSearch({
	service,
	memory = null,
	debounceMs = 250,
	slowMs = 300,
	skeletonMs = 180,
	model = createSearchWindowModel(),
}): Object
{
	const search = new Search({ service, memory, debounceMs, slowMs, skeletonMs, model });

	return {
		state: model.state,
		open: search.open.bind(search),
		setQuery: search.setQuery.bind(search),
		setFilter: search.setFilter.bind(search),
		chooseCreator: search.chooseCreator.bind(search),
		creatorName: () => model.personName(model.state.filter.createdBy),
		setSort: search.setSort.bind(search),
		toggleFiltersRow: () => model.toggleFiltersRow(),
		addFilter: (key) => model.addFilter(key),
		dropFilter: search.dropFilter.bind(search),
		activeSettingsCount: (options) => model.activeSettingsCount(options),
		resetFilters: search.resetFilters.bind(search),
		resetSettings: search.resetSettings.bind(search),
		resetCollection: search.resetCollection.bind(search),
		setCollectionTitle: (title) => model.setCollectionTitle(title),
		setScrollTop: (scrollTop) => model.setScrollTop(scrollTop),
		loadMore: search.loadMore.bind(search),
		retry: search.retry.bind(search),
		select: (index) => model.select(index),
		moveSelection: search.moveSelection.bind(search),
		selected: () => model.selected(),
		canOpen: () => model.canOpen(),
		close: search.close.bind(search),
		remember: search.remember.bind(search),
	};
}

class Search
{
	#requestId = 0;
	#controller = null;
	#debounceTimer = null;
	#slowTimer = null;
	#skeletonTimer = null;
	#opened = false;
	#service;
	#memory;
	#model;
	#debounceMs;
	#slowMs;
	#skeletonMs;
	// The row chosen before a reload, looked for in the answer of the request that restores the search.
	#restoredSelection = null;

	constructor({ service, memory, debounceMs, slowMs, skeletonMs, model })
	{
		this.#service = service;
		this.#memory = memory;
		this.#model = model;
		this.#debounceMs = debounceMs;
		this.#slowMs = slowMs;
		this.#skeletonMs = skeletonMs;
	}

	#cancel(): void
	{
		this.#requestId++;
		this.#controller?.abort();
		this.#controller = null;
		clearTimeout(this.#debounceTimer);
		clearTimeout(this.#slowTimer);
		clearTimeout(this.#skeletonTimer);
	}

	#startWaitTimers(id: number): void
	{
		this.#slowTimer = setTimeout(() => {
			if (id === this.#requestId)
			{
				this.#model.markSlow();
			}
		}, this.#slowMs);
		if (!this.#model.state.overdue)
		{
			this.#skeletonTimer = setTimeout(() => {
				if (id === this.#requestId)
				{
					this.#model.markOverdue();
				}
			}, this.#skeletonMs);
		}
	}

	async #request(more: boolean = false): Promise<void>
	{
		this.#cancel();
		const id = this.#requestId;
		this.#controller = new AbortController();
		const { signal } = this.#controller;
		this.#model.markLoading(more);
		if (!more)
		{
			this.#startWaitTimers(id);
		}

		try
		{
			const answer = await this.#service.load({ ...this.#model.request(more), signal });
			if (id !== this.#requestId || !this.#opened)
			{
				return;
			}

			const kept = !more && this.#restoredSelection?.id === id ? this.#restoredSelection.key : null;
			if (!more)
			{
				this.#restoredSelection = null;
			}
			this.#model.applyAnswer(answer, more, kept);
			this.remember();
		}
		catch (error)
		{
			if (id !== this.#requestId || !this.#opened || error?.name === 'AbortError')
			{
				return;
			}
			this.#model.failLoading(more);
		}
		finally
		{
			if (id === this.#requestId)
			{
				clearTimeout(this.#slowTimer);
				clearTimeout(this.#skeletonTimer);
				this.#controller = null;
			}
		}
	}

	#refresh(debounce: boolean = false): Promise<void>
	{
		this.#cancel();
		this.#model.dropPages();
		if (!this.#opened)
		{
			return Promise.resolve();
		}

		// The mode is the one of the rows on screen: the old rows keep their heading and groups until the answer.
		// Too short a query asks nothing and keeps the rows on screen: the hint stands above them.
		if (this.#model.isTooShort())
		{
			this.#model.markTooShort();

			return Promise.resolve();
		}

		this.#model.markLoading();
		if (debounce)
		{
			this.#debounceTimer = setTimeout(() => this.#request(), this.#debounceMs);

			return Promise.resolve();
		}

		return this.#request();
	}

	open(options: Object = {}): Promise<void>
	{
		this.#opened = true;
		// A query of its own (a link with one) starts a new search; otherwise the search comes back as it was left.
		const saved = (options.query ?? '') === '' ? this.#memory?.load() : null;
		if (!saved)
		{
			this.#model.start(options);

			return this.#refresh();
		}

		if (this.#model.restore(saved))
		{
			// The answer of this page is shown as it was left: nothing is asked again.
			this.#cancel();

			return Promise.resolve();
		}

		const loading = this.#refresh();
		this.#restoredSelection = Type.isStringFilled(saved.selectedKey)
			? { id: this.#requestId, key: saved.selectedKey } : null;

		return loading;
	}

	remember(): void
	{
		if (this.#opened && this.#memory)
		{
			this.#memory.save(this.#model.snapshot());
		}
	}

	setQuery(query: string): Promise<void>
	{
		this.#model.setQuery(query);

		return this.#refresh(true);
	}

	setFilter(patch: Object, peopleNames: ?Object = null): Promise<void>
	{
		this.#model.setFilter(patch, peopleNames);

		return this.#refresh();
	}

	// The author is chosen with the name to show for it, by the menu of the page or by the picker of the app alike.
	chooseCreator(person: ?{ id: number, name: string }): Promise<void>
	{
		return person
			? this.setFilter({ createdBy: person.id }, { [person.id]: person.name })
			: this.setFilter({ createdBy: null });
	}

	setSort(sort: string): Promise<void>
	{
		return this.#model.setSort(sort) ? this.#refresh() : Promise.resolve();
	}

	dropFilter(key: string): Promise<void>
	{
		return this.#model.dropFilter(key) ? this.#refresh() : Promise.resolve();
	}

	resetFilters(): Promise<void>
	{
		this.#model.resetFilters();

		return this.#refresh();
	}

	resetSettings(): Promise<void>
	{
		this.#model.resetSettings();

		return this.#refresh();
	}

	resetCollection(): Promise<void>
	{
		this.#model.resetCollection();

		return this.#refresh();
	}

	loadMore(): Promise<void>
	{
		const { state } = this.#model;
		if (!this.#opened || state.status !== 'ready' || state.moreStatus === 'loading' || !state.nextCursor)
		{
			return Promise.resolve();
		}

		return this.#request(true);
	}

	retry(): Promise<void>
	{
		return this.#model.state.moreStatus === 'error' ? this.loadMore() : this.#refresh();
	}

	// The arrow down on the last row brings the next page and goes on to its first row.
	async moveSelection(direction: number): Promise<void>
	{
		const { state } = this.#model;
		if (!this.#model.canMoveSelection())
		{
			return;
		}
		const count = this.#model.rows().length;
		if (direction > 0 && state.selectedIndex === count - 1 && state.nextCursor && state.status === 'ready')
		{
			const id = this.#requestId;
			await this.loadMore();
			if (
				this.#requestId === id + 1
				&& state.moreStatus === 'idle'
				&& state.selectedIndex === count - 1
				&& this.#model.rows().length > count
			)
			{
				this.#model.select(count);
			}

			return;
		}

		this.#model.moveSelection(direction);
	}

	close(): void
	{
		this.remember();
		this.#opened = false;
		this.#cancel();
		this.#model.stop();
	}
}
