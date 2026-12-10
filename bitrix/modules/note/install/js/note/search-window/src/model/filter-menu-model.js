import { Loc } from 'main.core';
import { reactive } from 'ui.vue3';

/**
 * The rows of a menu of a filter: its own rows first, then the list found for the query. The list is asked
 * by the feature of the menu.
 */
export function createFilterMenuModel(options: Object): FilterMenuModel
{
	return new FilterMenuModel(options);
}

export class FilterMenuModel
{
	#kind;
	#currentUserId;
	#pageCollection;
	#withAnyone;
	// The whole list, kept for the session of the window once loaded.
	#list = null;
	#self = null;

	constructor({ kind, currentUserId, pageCollection = null, withAnyone = true })
	{
		this.#kind = kind;
		this.#withAnyone = withAnyone;
		this.#currentUserId = currentUserId;
		this.#pageCollection = pageCollection;
		this.state = reactive({ query: '', rows: [], activeIndex: -1, status: 'loading' });
	}

	list(): ?Array
	{
		return this.#list;
	}

	#serviceRows(): Array
	{
		if (this.#kind === 'collection')
		{
			return [{ type: 'all', title: Loc.getMessage('NOTE_SEARCH_WINDOW_FILTER_ALL') }];
		}

		// The sheet of the phone resets the author with its own action, without a row of anyone.
		const anyone = this.#withAnyone
			? [{ type: 'anyone', title: Loc.getMessage('NOTE_SEARCH_WINDOW_FILTER_ANYONE') }]
			: [];

		// The current user is named as in the list; until the list brings the name, there is no row to name.
		return this.#self ? [...anyone, { ...this.#self, type: 'me', id: this.#currentUserId }] : anyone;
	}

	#matches(item): boolean
	{
		const title = item.title.toLocaleLowerCase();

		return this.state.query.trim().toLocaleLowerCase().split(/\s+/).every((word) => title.includes(word));
	}

	#show(items: Array, local: boolean = false): void
	{
		const self = items.find((item) => item.id === this.#currentUserId);
		if (self)
		{
			this.#self = { ...self, name: self.title };
		}
		const rows = items.filter((item) => this.#kind !== 'people' || item.id !== this.#currentUserId)
			.map((item) => ({ ...item, type: 'item' }));
		const serviceRows = this.#serviceRows().filter((row) => this.#matches(row));
		this.state.rows = [...serviceRows, ...(local ? rows.filter((row) => this.#matches(row)) : rows)];
		this.state.activeIndex = this.state.rows.length > 0 ? 0 : -1;
		this.state.status = 'ready';
	}

	// The list is asked anew: nothing is drawn until it comes.
	startOver(): void
	{
		this.#list = null;
		this.state.query = '';
		this.state.rows = [];
		this.state.activeIndex = -1;
		this.state.status = 'loading';
	}

	setQuery(query: string): void
	{
		this.state.query = query;
	}

	markLoading(): void
	{
		this.state.status = 'loading';
		this.state.activeIndex = -1;
	}

	applyList(items: Array): void
	{
		this.#list = items;
		this.#show(items);
	}

	applyFound(items: Array): void
	{
		this.#show(items);
	}

	// The kept list matched by the query on the page.
	filterList(): void
	{
		this.#show(this.#list ?? [], true);
	}

	// Without the list the menu keeps its own rows and the collection of the page.
	fail(): void
	{
		this.state.rows = this.#serviceRows();
		if (this.#kind === 'collection' && this.#pageCollection)
		{
			this.state.rows.push({ ...this.#pageCollection, type: 'item' });
		}
		this.state.activeIndex = 0;
		this.state.status = 'error';
	}

	move(direction: number): void
	{
		if (this.state.status !== 'loading' && this.state.rows.length > 0)
		{
			this.state.activeIndex = (this.state.activeIndex + direction + this.state.rows.length) % this.state.rows.length;
		}
	}

	active(): ?Object
	{
		return this.state.status === 'loading' ? null : (this.state.rows[this.state.activeIndex] ?? null);
	}
}
