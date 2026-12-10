import { Type } from 'main.core';
import { reactive } from 'ui.vue3';

export const SEARCH_SORTS = ['best', 'updated_desc', 'updated_asc', 'created_desc', 'created_asc'];
export const ADDED_FILTERS = ['updatedBy', 'createdWithin', 'updatedWithin'];

/**
 * A shown row opens whatever the search is doing: the rows of the last answer stay on the screen while the next
 * one loads. Only the error and the closed search have no rows to open.
 */
export function canOpenRows(status: string): boolean
{
	return !['error', 'idle'].includes(status);
}
const FILTER_KEYS = new Set(['collectionId', 'titleOnly', 'createdBy', ...ADDED_FILTERS]);

export function rowKey(row: ?Object): string
{
	if (!row)
	{
		return '';
	}

	return row.type === 'collection' ? `c${row.collectionId}` : `d${row.documentId}`;
}

function uniqueItems(items: Array): Array
{
	const seen = new Set();

	return items.filter((item) => {
		if (seen.has(item.documentId))
		{
			return false;
		}
		seen.add(item.documentId);

		return true;
	});
}

/**
 * The state of the search: the query, its settings and the rows of the last answer. The requests that bring
 * the answers are made by the feature of the search.
 */
export function createSearchWindowModel(): SearchWindowModel
{
	return new SearchWindowModel();
}

export class SearchWindowModel
{
	constructor()
	{
		this.state = reactive({
			query: '',
			filter: {},
			sort: 'best',
			filtersRowOpen: false,
			addedFilters: [],
			collectionTitle: '',
			// The names of the people chosen in the filters, by their ids: the shown filter names them as chosen.
			peopleNames: {},
			items: [],
			collections: [],
			mode: 'recent',
			nextCursor: null,
			selectedIndex: -1,
			status: 'idle',
			moreStatus: 'idle',
			firstLoad: true,
			// The last answer found nothing: its message stays on screen until the next answer, as rows do.
			emptyAnswer: false,
			// The wait has lasted long enough to be shown: the list on screen dims, an empty one gives way to the skeleton.
			overdue: false,
			scrollTop: 0,
		});
	}

	rows(): Array
	{
		return [...this.state.collections, ...this.state.items];
	}

	selected(): ?Object
	{
		return this.rows()[this.state.selectedIndex] ?? null;
	}

	canOpen(): boolean
	{
		return canOpenRows(this.state.status) && Boolean(this.selected());
	}

	// Too short a query asks nothing.
	isTooShort(): boolean
	{
		const query = this.state.query.trim();

		return query !== '' && [...query].length < 3;
	}

	// The window shows its sort outside the row of the filters, so it counts them without it.
	activeSettingsCount({ withSort = true } = {}): number
	{
		return Object.values(this.state.filter).filter(Boolean).length
			+ Number(withSort && this.state.sort !== 'best');
	}

	personName(id: ?number): string
	{
		return id && Type.isStringFilled(this.state.peopleNames[id]) ? this.state.peopleNames[id] : '';
	}

	// What the next request asks: the first page, or the page after the rows on screen.
	request(more: boolean = false): Object
	{
		const query = this.state.query.trim();

		return {
			query,
			filter: { ...this.state.filter },
			// The recent ones keep their own order and groups; the chosen sort waits for the next query.
			sort: query === '' ? 'best' : this.state.sort,
			cursor: more ? { ...this.state.nextCursor } : null,
		};
	}

	start({ collectionId, collectionTitle = '', query = '' } = {}): void
	{
		this.state.query = query;
		this.state.sort = 'best';
		this.state.filtersRowOpen = Boolean(collectionId);
		this.state.addedFilters = [];
		this.state.filter = collectionId ? { collectionId } : {};
		this.state.collectionTitle = collectionId ? collectionTitle : '';
		this.state.peopleNames = {};
		this.#clearRows();
	}

	/**
	 * Brings back the settings of a kept search and its answer when it has one; without it the rows wait for
	 * a request. Tells whether the answer came back.
	 */
	restore(saved: Object): boolean
	{
		const filter = Type.isPlainObject(saved.filter) ? saved.filter : {};
		this.state.query = Type.isString(saved.query) ? saved.query : '';
		this.state.sort = SEARCH_SORTS.includes(saved.sort) ? saved.sort : 'best';
		this.state.filtersRowOpen = saved.filtersRowOpen === true;
		this.state.addedFilters = Array.isArray(saved.addedFilters)
			? saved.addedFilters.filter((key) => ADDED_FILTERS.includes(key)) : [];
		this.state.filter = Object.fromEntries(Object.entries(filter).filter(([key]) => FILTER_KEYS.has(key)));
		this.state.collectionTitle = Type.isString(saved.collectionTitle) ? saved.collectionTitle : '';
		this.state.peopleNames = Type.isPlainObject(saved.peopleNames) ? { ...saved.peopleNames } : {};
		this.state.overdue = false;
		this.state.moreStatus = 'idle';

		const { answer } = saved;
		if (!answer)
		{
			this.#clearRows();

			return false;
		}

		// The answer is shown as it was left, with its pages, row and scroll.
		this.state.items = answer.items;
		this.state.collections = answer.collections;
		this.state.mode = answer.mode;
		this.state.nextCursor = answer.nextCursor;
		this.state.selectedIndex = answer.selectedIndex < this.rows().length ? answer.selectedIndex : -1;
		// The rows of a too short query come back under the hint as they were left.
		this.state.status = this.isTooShort() ? 'tooShort' : 'ready';
		this.state.emptyAnswer = this.rows().length === 0;
		this.state.firstLoad = false;
		this.state.scrollTop = saved.scrollTop ?? 0;

		return true;
	}

	#clearRows(): void
	{
		this.state.items = [];
		this.state.collections = [];
		this.state.selectedIndex = -1;
		this.state.firstLoad = true;
		this.state.emptyAnswer = false;
		this.state.overdue = false;
		this.state.scrollTop = 0;
		this.state.mode = this.state.query.trim() === '' ? 'recent' : 'search';
	}

	/**
	 * What is kept of the search. A first page still awaited is kept without an answer: it is asked again.
	 */
	snapshot(): Object
	{
		const ready = ['ready', 'tooShort'].includes(this.state.status);

		return {
			query: this.state.query,
			filter: { ...this.state.filter },
			sort: this.state.sort,
			filtersRowOpen: this.state.filtersRowOpen,
			addedFilters: [...this.state.addedFilters],
			collectionTitle: this.state.collectionTitle,
			peopleNames: this.#chosenPeopleNames(),
			selectedKey: rowKey(this.selected()),
			scrollTop: this.state.scrollTop,
			answer: ready ? {
				items: [...this.state.items],
				collections: [...this.state.collections],
				mode: this.state.mode,
				nextCursor: this.state.nextCursor,
				selectedIndex: this.state.selectedIndex,
			} : null,
		};
	}

	#chosenPeopleNames(): Object
	{
		const names = {};
		for (const id of [this.state.filter.createdBy, this.state.filter.updatedBy])
		{
			const name = this.personName(id);
			if (name)
			{
				names[id] = name;
			}
		}

		return names;
	}

	setQuery(query: string): void
	{
		this.state.query = query;
	}

	setFilter(patch: Object, peopleNames: ?Object = null): void
	{
		if (Type.isPlainObject(peopleNames))
		{
			this.state.peopleNames = { ...this.state.peopleNames, ...peopleNames };
		}
		this.state.filter = { ...this.state.filter, ...patch };
	}

	// Tells whether the sort changed.
	setSort(sort: string): boolean
	{
		if (!SEARCH_SORTS.includes(sort) || sort === this.state.sort)
		{
			return false;
		}
		this.state.sort = sort;

		return true;
	}

	toggleFiltersRow(): void
	{
		this.state.filtersRowOpen = !this.state.filtersRowOpen;
	}

	addFilter(key: string): void
	{
		if (ADDED_FILTERS.includes(key) && !this.state.addedFilters.includes(key))
		{
			this.state.addedFilters.push(key);
		}
	}

	// Tells whether the dropped filter had a value, so the rows change.
	dropFilter(key: string): boolean
	{
		if (!ADDED_FILTERS.includes(key))
		{
			return false;
		}
		this.state.addedFilters = this.state.addedFilters.filter((item) => item !== key);
		const wasActive = Boolean(this.state.filter[key]);
		delete this.state.filter[key];

		return wasActive;
	}

	resetFilters(): void
	{
		this.state.addedFilters = [];
		this.state.filter = this.state.filter.collectionId ? { collectionId: this.state.filter.collectionId } : {};
	}

	// The sheet of the phone resets everything it sets: the sort, the titles only and the author.
	resetSettings(): void
	{
		this.state.sort = 'best';
		this.resetFilters();
	}

	resetCollection(): void
	{
		const { collectionId, ...filter } = this.state.filter;
		this.state.filter = filter;
		this.state.collectionTitle = '';
	}

	setCollectionTitle(title: string): void
	{
		this.state.collectionTitle = title;
	}

	setScrollTop(scrollTop: number): void
	{
		this.state.scrollTop = scrollTop;
	}

	// The rows shown while the next answer loads and those of a too short query are chosen as they open.
	canMoveSelection(): boolean
	{
		return canOpenRows(this.state.status) && this.rows().length > 0;
	}

	select(index: number): void
	{
		if (canOpenRows(this.state.status))
		{
			this.state.selectedIndex = index;
		}
	}

	moveSelection(direction: number): void
	{
		if (!this.canMoveSelection())
		{
			return;
		}
		const count = this.rows().length;
		this.state.selectedIndex = (this.state.selectedIndex + direction + count) % count;
	}

	// A new first page is to be asked: the rows on screen and their mode stay until it comes.
	dropPages(): void
	{
		this.state.moreStatus = 'idle';
		this.state.nextCursor = null;
	}

	markTooShort(): void
	{
		this.state.overdue = false;
		this.state.status = 'tooShort';
	}

	markLoading(more: boolean = false): void
	{
		this.state[more ? 'moreStatus' : 'status'] = 'loading';
	}

	markSlow(): void
	{
		this.state.status = 'slow';
	}

	markOverdue(): void
	{
		this.state.overdue = true;
	}

	/**
	 * Shows an answer. A first page chooses the row kept before the request when it is still there, the first one
	 * otherwise.
	 */
	applyAnswer(answer: Object, more: boolean = false, keptKey: ?string = null): void
	{
		this.state.items = uniqueItems(more ? [...this.state.items, ...answer.items] : answer.items);
		if (!more)
		{
			this.state.collections = answer.collections;
			this.state.emptyAnswer = this.rows().length === 0;
			const index = keptKey ? this.rows().findIndex((row) => rowKey(row) === keptKey) : -1;
			this.state.selectedIndex = index >= 0 ? index : (this.rows().length > 0 ? 0 : -1);
			this.state.overdue = false;
		}
		this.state.mode = answer.mode;
		this.state.nextCursor = answer.nextCursor;
		this.state.status = 'ready';
		this.state.moreStatus = 'idle';
		this.state.firstLoad = false;
	}

	failLoading(more: boolean = false): void
	{
		this.state[more ? 'moreStatus' : 'status'] = 'error';
		this.state.emptyAnswer = more && this.state.emptyAnswer;
		this.state.overdue = more && this.state.overdue;
	}

	stop(): void
	{
		this.state.status = 'idle';
		this.state.moreStatus = 'idle';
		this.state.overdue = false;
	}
}
