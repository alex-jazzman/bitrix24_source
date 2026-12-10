/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_date, ui_system_dialog, ui_iconSet, note_analytics, note_ui_themeContext, main_core, note_client, ui_vue3, main_core_events, ui_iconSet_api_vue, ui_system_typography_vue, ui_vue3_components_button, note_ui_loader, ui_system_skeleton_vue, ui_iconSet_outline, note_ui_documentHistory, note_ui_excerpt, note_ui_avatarStack, main_loader, note_ui_mobileBridge) {
	'use strict';

	const FILTER_KEYS$2 = ['collectionId', 'titleOnly', 'createdBy', 'updatedBy', 'createdWithin', 'updatedWithin'];
	function compactFilter(filter) {
		const result = {};
		FILTER_KEYS$2.forEach(key => {
			const value = filter[key];
			if (!main_core.Type.isNil(value) && value !== '' && value !== false && value !== 0) {
				result[key] = value;
			}
		});
		return result;
	}
	function normalizeCursor(cursor) {
		if (Number.isInteger(cursor?.offset) && cursor.offset > 0) {
			// The order of the best matches fixed by the first page goes back as it came, so the pages keep to it.
			return main_core.Type.isStringFilled(cursor.order) ? {
				offset: cursor.offset,
				order: cursor.order
			} : {
				offset: cursor.offset
			};
		}
		if (!main_core.Type.isStringFilled(cursor?.at) || !main_core.Type.isString(cursor?.title) || !Number.isInteger(cursor?.id)) {
			return null;
		}
		return main_core.Type.isStringFilled(cursor.order) ? {
			at: cursor.at,
			title: cursor.title,
			id: cursor.id,
			order: cursor.order
		} : {
			at: cursor.at,
			title: cursor.title,
			id: cursor.id
		};
	}
	class SearchWindowService {
		constructor(client = note_client.getNoteClient()) {
			this.client = client;
		}
		async load({
			query = '',
			cursor = null,
			filter = {},
			sort = 'best',
			signal
		} = {}) {
			try {
				if (signal?.aborted) {
					throw new DOMException('Request aborted', 'AbortError');
				}
				const data = await this.client.run('note.infrastructure.SearchController.window', {
					query,
					cursor: normalizeCursor(cursor),
					filter: compactFilter(filter),
					...(sort === 'best' ? {} : {
						sort
					})
				}, {
					signal
				});
				if (signal?.aborted) {
					throw new DOMException('Request aborted', 'AbortError');
				}
				return {
					mode: data?.mode === 'search' || data?.mode !== 'recent' && query.trim() !== '' ? 'search' : 'recent',
					items: main_core.Type.isArray(data?.items) ? data.items : [],
					collections: main_core.Type.isArray(data?.collections) ? data.collections : [],
					nextCursor: normalizeCursor(data?.nextCursor)
				};
			} catch (error) {
				if (signal?.aborted || error?.name === 'AbortError') {
					throw new DOMException('Request aborted', 'AbortError');
				}
				throw new Error(main_core.Type.isStringFilled(error?.message) ? error.message : 'Search request failed');
			}
		}
	}

	const SEARCH_SORTS = ['best', 'updated_desc', 'updated_asc', 'created_desc', 'created_asc'];
	const ADDED_FILTERS = ['updatedBy', 'createdWithin', 'updatedWithin'];

	/**
	 * A shown row opens whatever the search is doing: the rows of the last answer stay on the screen while the next
	 * one loads. Only the error and the closed search have no rows to open.
	 */
	function canOpenRows(status) {
		return !['error', 'idle'].includes(status);
	}
	const FILTER_KEYS$1 = new Set(['collectionId', 'titleOnly', 'createdBy', ...ADDED_FILTERS]);
	function rowKey(row) {
		if (!row) {
			return '';
		}
		return row.type === 'collection' ? `c${row.collectionId}` : `d${row.documentId}`;
	}
	function uniqueItems(items) {
		const seen = new Set();
		return items.filter(item => {
			if (seen.has(item.documentId)) {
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
	function createSearchWindowModel() {
		return new SearchWindowModel();
	}
	class SearchWindowModel {
		constructor() {
			this.state = ui_vue3.reactive({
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
				scrollTop: 0
			});
		}
		rows() {
			return [...this.state.collections, ...this.state.items];
		}
		selected() {
			return this.rows()[this.state.selectedIndex] ?? null;
		}
		canOpen() {
			return canOpenRows(this.state.status) && Boolean(this.selected());
		}

		// Too short a query asks nothing.
		isTooShort() {
			const query = this.state.query.trim();
			return query !== '' && [...query].length < 3;
		}

		// The window shows its sort outside the row of the filters, so it counts them without it.
		activeSettingsCount({
			withSort = true
		} = {}) {
			return Object.values(this.state.filter).filter(Boolean).length + Number(withSort && this.state.sort !== 'best');
		}
		personName(id) {
			return id && main_core.Type.isStringFilled(this.state.peopleNames[id]) ? this.state.peopleNames[id] : '';
		}

		// What the next request asks: the first page, or the page after the rows on screen.
		request(more = false) {
			const query = this.state.query.trim();
			return {
				query,
				filter: {
					...this.state.filter
				},
				// The recent ones keep their own order and groups; the chosen sort waits for the next query.
				sort: query === '' ? 'best' : this.state.sort,
				cursor: more ? {
					...this.state.nextCursor
				} : null
			};
		}
		start({
			collectionId,
			collectionTitle = '',
			query = ''
		} = {}) {
			this.state.query = query;
			this.state.sort = 'best';
			this.state.filtersRowOpen = Boolean(collectionId);
			this.state.addedFilters = [];
			this.state.filter = collectionId ? {
				collectionId
			} : {};
			this.state.collectionTitle = collectionId ? collectionTitle : '';
			this.state.peopleNames = {};
			this.#clearRows();
		}

		/**
		 * Brings back the settings of a kept search and its answer when it has one; without it the rows wait for
		 * a request. Tells whether the answer came back.
		 */
		restore(saved) {
			const filter = main_core.Type.isPlainObject(saved.filter) ? saved.filter : {};
			this.state.query = main_core.Type.isString(saved.query) ? saved.query : '';
			this.state.sort = SEARCH_SORTS.includes(saved.sort) ? saved.sort : 'best';
			this.state.filtersRowOpen = saved.filtersRowOpen === true;
			this.state.addedFilters = Array.isArray(saved.addedFilters) ? saved.addedFilters.filter(key => ADDED_FILTERS.includes(key)) : [];
			this.state.filter = Object.fromEntries(Object.entries(filter).filter(([key]) => FILTER_KEYS$1.has(key)));
			this.state.collectionTitle = main_core.Type.isString(saved.collectionTitle) ? saved.collectionTitle : '';
			this.state.peopleNames = main_core.Type.isPlainObject(saved.peopleNames) ? {
				...saved.peopleNames
			} : {};
			this.state.overdue = false;
			this.state.moreStatus = 'idle';
			const {
				answer
			} = saved;
			if (!answer) {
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
		#clearRows() {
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
		snapshot() {
			const ready = ['ready', 'tooShort'].includes(this.state.status);
			return {
				query: this.state.query,
				filter: {
					...this.state.filter
				},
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
					selectedIndex: this.state.selectedIndex
				} : null
			};
		}
		#chosenPeopleNames() {
			const names = {};
			for (const id of [this.state.filter.createdBy, this.state.filter.updatedBy]) {
				const name = this.personName(id);
				if (name) {
					names[id] = name;
				}
			}
			return names;
		}
		setQuery(query) {
			this.state.query = query;
		}
		setFilter(patch, peopleNames = null) {
			if (main_core.Type.isPlainObject(peopleNames)) {
				this.state.peopleNames = {
					...this.state.peopleNames,
					...peopleNames
				};
			}
			this.state.filter = {
				...this.state.filter,
				...patch
			};
		}

		// Tells whether the sort changed.
		setSort(sort) {
			if (!SEARCH_SORTS.includes(sort) || sort === this.state.sort) {
				return false;
			}
			this.state.sort = sort;
			return true;
		}
		toggleFiltersRow() {
			this.state.filtersRowOpen = !this.state.filtersRowOpen;
		}
		addFilter(key) {
			if (ADDED_FILTERS.includes(key) && !this.state.addedFilters.includes(key)) {
				this.state.addedFilters.push(key);
			}
		}

		// Tells whether the dropped filter had a value, so the rows change.
		dropFilter(key) {
			if (!ADDED_FILTERS.includes(key)) {
				return false;
			}
			this.state.addedFilters = this.state.addedFilters.filter(item => item !== key);
			const wasActive = Boolean(this.state.filter[key]);
			delete this.state.filter[key];
			return wasActive;
		}
		resetFilters() {
			this.state.addedFilters = [];
			this.state.filter = this.state.filter.collectionId ? {
				collectionId: this.state.filter.collectionId
			} : {};
		}

		// The sheet of the phone resets everything it sets: the sort, the titles only and the author.
		resetSettings() {
			this.state.sort = 'best';
			this.resetFilters();
		}
		resetCollection() {
			const {
				collectionId,
				...filter
			} = this.state.filter;
			this.state.filter = filter;
			this.state.collectionTitle = '';
		}
		setCollectionTitle(title) {
			this.state.collectionTitle = title;
		}
		setScrollTop(scrollTop) {
			this.state.scrollTop = scrollTop;
		}

		// The rows shown while the next answer loads and those of a too short query are chosen as they open.
		canMoveSelection() {
			return canOpenRows(this.state.status) && this.rows().length > 0;
		}
		select(index) {
			if (canOpenRows(this.state.status)) {
				this.state.selectedIndex = index;
			}
		}
		moveSelection(direction) {
			if (!this.canMoveSelection()) {
				return;
			}
			const count = this.rows().length;
			this.state.selectedIndex = (this.state.selectedIndex + direction + count) % count;
		}

		// A new first page is to be asked: the rows on screen and their mode stay until it comes.
		dropPages() {
			this.state.moreStatus = 'idle';
			this.state.nextCursor = null;
		}
		markTooShort() {
			this.state.overdue = false;
			this.state.status = 'tooShort';
		}
		markLoading(more = false) {
			this.state[more ? 'moreStatus' : 'status'] = 'loading';
		}
		markSlow() {
			this.state.status = 'slow';
		}
		markOverdue() {
			this.state.overdue = true;
		}

		/**
		 * Shows an answer. A first page chooses the row kept before the request when it is still there, the first one
		 * otherwise.
		 */
		applyAnswer(answer, more = false, keptKey = null) {
			this.state.items = uniqueItems(more ? [...this.state.items, ...answer.items] : answer.items);
			if (!more) {
				this.state.collections = answer.collections;
				this.state.emptyAnswer = this.rows().length === 0;
				const index = keptKey ? this.rows().findIndex(row => rowKey(row) === keptKey) : -1;
				this.state.selectedIndex = index >= 0 ? index : this.rows().length > 0 ? 0 : -1;
				this.state.overdue = false;
			}
			this.state.mode = answer.mode;
			this.state.nextCursor = answer.nextCursor;
			this.state.status = 'ready';
			this.state.moreStatus = 'idle';
			this.state.firstLoad = false;
		}
		failLoading(more = false) {
			this.state[more ? 'moreStatus' : 'status'] = 'error';
			this.state.emptyAnswer = more && this.state.emptyAnswer;
			this.state.overdue = more && this.state.overdue;
		}
		stop() {
			this.state.status = 'idle';
			this.state.moreStatus = 'idle';
			this.state.overdue = false;
		}
	}

	/**
	 * The search of the window and of the screen of the phone: asks the answers for the query and its settings,
	 * pages them, keeps the newest one only and remembers the search for the page.
	 */
	function createSearch({
		service,
		memory = null,
		debounceMs = 250,
		slowMs = 300,
		skeletonMs = 180,
		model = createSearchWindowModel()
	}) {
		const search = new Search({
			service,
			memory,
			debounceMs,
			slowMs,
			skeletonMs,
			model
		});
		return {
			state: model.state,
			open: search.open.bind(search),
			setQuery: search.setQuery.bind(search),
			setFilter: search.setFilter.bind(search),
			chooseCreator: search.chooseCreator.bind(search),
			creatorName: () => model.personName(model.state.filter.createdBy),
			setSort: search.setSort.bind(search),
			toggleFiltersRow: () => model.toggleFiltersRow(),
			addFilter: key => model.addFilter(key),
			dropFilter: search.dropFilter.bind(search),
			activeSettingsCount: options => model.activeSettingsCount(options),
			resetFilters: search.resetFilters.bind(search),
			resetSettings: search.resetSettings.bind(search),
			resetCollection: search.resetCollection.bind(search),
			setCollectionTitle: title => model.setCollectionTitle(title),
			setScrollTop: scrollTop => model.setScrollTop(scrollTop),
			loadMore: search.loadMore.bind(search),
			retry: search.retry.bind(search),
			select: index => model.select(index),
			moveSelection: search.moveSelection.bind(search),
			selected: () => model.selected(),
			canOpen: () => model.canOpen(),
			close: search.close.bind(search),
			remember: search.remember.bind(search)
		};
	}
	class Search {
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
		constructor({
			service,
			memory,
			debounceMs,
			slowMs,
			skeletonMs,
			model
		}) {
			this.#service = service;
			this.#memory = memory;
			this.#model = model;
			this.#debounceMs = debounceMs;
			this.#slowMs = slowMs;
			this.#skeletonMs = skeletonMs;
		}
		#cancel() {
			this.#requestId++;
			this.#controller?.abort();
			this.#controller = null;
			clearTimeout(this.#debounceTimer);
			clearTimeout(this.#slowTimer);
			clearTimeout(this.#skeletonTimer);
		}
		#startWaitTimers(id) {
			this.#slowTimer = setTimeout(() => {
				if (id === this.#requestId) {
					this.#model.markSlow();
				}
			}, this.#slowMs);
			if (!this.#model.state.overdue) {
				this.#skeletonTimer = setTimeout(() => {
					if (id === this.#requestId) {
						this.#model.markOverdue();
					}
				}, this.#skeletonMs);
			}
		}
		async #request(more = false) {
			this.#cancel();
			const id = this.#requestId;
			this.#controller = new AbortController();
			const {
				signal
			} = this.#controller;
			this.#model.markLoading(more);
			if (!more) {
				this.#startWaitTimers(id);
			}
			try {
				const answer = await this.#service.load({
					...this.#model.request(more),
					signal
				});
				if (id !== this.#requestId || !this.#opened) {
					return;
				}
				const kept = !more && this.#restoredSelection?.id === id ? this.#restoredSelection.key : null;
				if (!more) {
					this.#restoredSelection = null;
				}
				this.#model.applyAnswer(answer, more, kept);
				this.remember();
			} catch (error) {
				if (id !== this.#requestId || !this.#opened || error?.name === 'AbortError') {
					return;
				}
				this.#model.failLoading(more);
			} finally {
				if (id === this.#requestId) {
					clearTimeout(this.#slowTimer);
					clearTimeout(this.#skeletonTimer);
					this.#controller = null;
				}
			}
		}
		#refresh(debounce = false) {
			this.#cancel();
			this.#model.dropPages();
			if (!this.#opened) {
				return Promise.resolve();
			}

			// The mode is the one of the rows on screen: the old rows keep their heading and groups until the answer.
			// Too short a query asks nothing and keeps the rows on screen: the hint stands above them.
			if (this.#model.isTooShort()) {
				this.#model.markTooShort();
				return Promise.resolve();
			}
			this.#model.markLoading();
			if (debounce) {
				this.#debounceTimer = setTimeout(() => this.#request(), this.#debounceMs);
				return Promise.resolve();
			}
			return this.#request();
		}
		open(options = {}) {
			this.#opened = true;
			// A query of its own (a link with one) starts a new search; otherwise the search comes back as it was left.
			const saved = (options.query ?? '') === '' ? this.#memory?.load() : null;
			if (!saved) {
				this.#model.start(options);
				return this.#refresh();
			}
			if (this.#model.restore(saved)) {
				// The answer of this page is shown as it was left: nothing is asked again.
				this.#cancel();
				return Promise.resolve();
			}
			const loading = this.#refresh();
			this.#restoredSelection = main_core.Type.isStringFilled(saved.selectedKey) ? {
				id: this.#requestId,
				key: saved.selectedKey
			} : null;
			return loading;
		}
		remember() {
			if (this.#opened && this.#memory) {
				this.#memory.save(this.#model.snapshot());
			}
		}
		setQuery(query) {
			this.#model.setQuery(query);
			return this.#refresh(true);
		}
		setFilter(patch, peopleNames = null) {
			this.#model.setFilter(patch, peopleNames);
			return this.#refresh();
		}

		// The author is chosen with the name to show for it, by the menu of the page or by the picker of the app alike.
		chooseCreator(person) {
			return person ? this.setFilter({
				createdBy: person.id
			}, {
				[person.id]: person.name
			}) : this.setFilter({
				createdBy: null
			});
		}
		setSort(sort) {
			return this.#model.setSort(sort) ? this.#refresh() : Promise.resolve();
		}
		dropFilter(key) {
			return this.#model.dropFilter(key) ? this.#refresh() : Promise.resolve();
		}
		resetFilters() {
			this.#model.resetFilters();
			return this.#refresh();
		}
		resetSettings() {
			this.#model.resetSettings();
			return this.#refresh();
		}
		resetCollection() {
			this.#model.resetCollection();
			return this.#refresh();
		}
		loadMore() {
			const {
				state
			} = this.#model;
			if (!this.#opened || state.status !== 'ready' || state.moreStatus === 'loading' || !state.nextCursor) {
				return Promise.resolve();
			}
			return this.#request(true);
		}
		retry() {
			return this.#model.state.moreStatus === 'error' ? this.loadMore() : this.#refresh();
		}

		// The arrow down on the last row brings the next page and goes on to its first row.
		async moveSelection(direction) {
			const {
				state
			} = this.#model;
			if (!this.#model.canMoveSelection()) {
				return;
			}
			const count = this.#model.rows().length;
			if (direction > 0 && state.selectedIndex === count - 1 && state.nextCursor && state.status === 'ready') {
				const id = this.#requestId;
				await this.loadMore();
				if (this.#requestId === id + 1 && state.moreStatus === 'idle' && state.selectedIndex === count - 1 && this.#model.rows().length > count) {
					this.#model.select(count);
				}
				return;
			}
			this.#model.moveSelection(direction);
		}
		close() {
			this.remember();
			this.#opened = false;
			this.#cancel();
			this.#model.stop();
		}
	}

	function groupRecent(items, now = new Date()) {
		const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
		const yesterday = new Date(today);
		yesterday.setDate(today.getDate() - 1);
		const week = new Date(today);
		week.setDate(today.getDate() - (today.getDay() + 6) % 7);
		const tomorrow = new Date(today);
		tomorrow.setDate(today.getDate() + 1);
		const groups = {
			today: [],
			yesterday: [],
			week: [],
			earlier: []
		};
		items.forEach(item => {
			const viewedAt = new Date(item.viewedAt);
			if (viewedAt >= today && viewedAt < tomorrow) {
				groups.today.push(item);
			} else if (viewedAt >= yesterday && viewedAt < today) {
				groups.yesterday.push(item);
			} else if (viewedAt >= week && viewedAt < yesterday) {
				groups.week.push(item);
			} else {
				groups.earlier.push(item);
			}
		});
		return groups;
	}

	class FilterSourceService {
		#dynamicSearch = {};
		load(kind, {
			signal
		} = {}) {
			return this.#request(kind, null, signal);
		}
		search(kind, query, {
			signal
		} = {}) {
			return this.#request(kind, query, signal);
		}
		isDynamicSearch(kind) {
			return this.#dynamicSearch[kind] !== false;
		}
		#entity(kind) {
			if (kind === 'collection') {
				return {
					id: 'note-collection',
					options: {
						accessLevel: 'view'
					},
					dynamicLoad: true,
					dynamicSearch: true,
					fillRecentItems: false
				};
			}
			return {
				id: 'note-user',
				options: {
					activeUsers: null
				},
				dynamicLoad: true,
				dynamicSearch: true
			};
		}
		async #request(kind, query, signal) {
			const entity = this.#entity(kind);
			const json = {
				dialog: {
					id: 'note-search-window-filter',
					entities: [entity]
				}
			};
			const userId = Number(main_core.Loc.getMessage('USER_ID'));
			if (kind === 'people' && userId > 0) {
				json.dialog.preselectedItems = [['note-user', userId]];
			}
			if (!main_core.Type.isNull(query)) {
				json.searchQuery = {
					queryWords: query.trim().split(/\s+/).filter(Boolean),
					query
				};
			}
			const response = await this.#send(main_core.Type.isNull(query) ? 'ui.entityselector.load' : 'ui.entityselector.doSearch', json, signal);
			const dialog = response?.data?.dialog;
			if (!dialog || main_core.Type.isArrayFilled(dialog.errors)) {
				throw new Error(dialog?.errors?.[0]?.message || 'Filter request failed');
			}
			const metadata = dialog.entities?.find(item => item.id === entity.id);
			if (metadata) {
				this.#dynamicSearch[kind] = metadata.dynamicSearch;
			}
			return (dialog.items ?? []).filter(item => item.entityId === entity.id).map(item => ({
				id: Number(item.id),
				title: item.title,
				...(kind === 'collection' ? {
					emoji: item.customData?.emoji ?? ''
				} : {
					avatar: item.avatar ?? '',
					...(item.customData?.color ? {
						color: item.customData.color
					} : {})
				})
			}));
		}
		#send(action, json, signal) {
			let xhr = null;
			let abort = null;
			const request = new Promise((resolve, reject) => {
				abort = () => {
					reject(new DOMException('Request aborted', 'AbortError'));
					xhr?.abort();
				};
				if (signal?.aborted) {
					abort();
					return;
				}
				if (signal) {
					main_core.Event.bind(signal, 'abort', abort, {
						once: true
					});
				}
				Promise.resolve(main_core.ajax.runAction(action, {
					json,
					onrequeststart: requestXhr => {
						xhr = requestXhr;
						if (signal?.aborted) {
							xhr.abort();
						}
					}
				})).then(resolve).catch(reject);
			});
			return request.finally(() => {
				if (signal) {
					main_core.Event.unbind(signal, 'abort', abort);
				}
			});
		}
	}

	/**
	 * The rows of a menu of a filter: its own rows first, then the list found for the query. The list is asked
	 * by the feature of the menu.
	 */
	function createFilterMenuModel(options) {
		return new FilterMenuModel(options);
	}
	class FilterMenuModel {
		#kind;
		#currentUserId;
		#pageCollection;
		#withAnyone;
		// The whole list, kept for the session of the window once loaded.
		#list = null;
		#self = null;
		constructor({
			kind,
			currentUserId,
			pageCollection = null,
			withAnyone = true
		}) {
			this.#kind = kind;
			this.#withAnyone = withAnyone;
			this.#currentUserId = currentUserId;
			this.#pageCollection = pageCollection;
			this.state = ui_vue3.reactive({
				query: '',
				rows: [],
				activeIndex: -1,
				status: 'loading'
			});
		}
		list() {
			return this.#list;
		}
		#serviceRows() {
			if (this.#kind === 'collection') {
				return [{
					type: 'all',
					title: main_core.Loc.getMessage('NOTE_SEARCH_WINDOW_FILTER_ALL')
				}];
			}

			// The sheet of the phone resets the author with its own action, without a row of anyone.
			const anyone = this.#withAnyone ? [{
				type: 'anyone',
				title: main_core.Loc.getMessage('NOTE_SEARCH_WINDOW_FILTER_ANYONE')
			}] : [];

			// The current user is named as in the list; until the list brings the name, there is no row to name.
			return this.#self ? [...anyone, {
				...this.#self,
				type: 'me',
				id: this.#currentUserId
			}] : anyone;
		}
		#matches(item) {
			const title = item.title.toLocaleLowerCase();
			return this.state.query.trim().toLocaleLowerCase().split(/\s+/).every(word => title.includes(word));
		}
		#show(items, local = false) {
			const self = items.find(item => item.id === this.#currentUserId);
			if (self) {
				this.#self = {
					...self,
					name: self.title
				};
			}
			const rows = items.filter(item => this.#kind !== 'people' || item.id !== this.#currentUserId).map(item => ({
				...item,
				type: 'item'
			}));
			const serviceRows = this.#serviceRows().filter(row => this.#matches(row));
			this.state.rows = [...serviceRows, ...(local ? rows.filter(row => this.#matches(row)) : rows)];
			this.state.activeIndex = this.state.rows.length > 0 ? 0 : -1;
			this.state.status = 'ready';
		}

		// The list is asked anew: nothing is drawn until it comes.
		startOver() {
			this.#list = null;
			this.state.query = '';
			this.state.rows = [];
			this.state.activeIndex = -1;
			this.state.status = 'loading';
		}
		setQuery(query) {
			this.state.query = query;
		}
		markLoading() {
			this.state.status = 'loading';
			this.state.activeIndex = -1;
		}
		applyList(items) {
			this.#list = items;
			this.#show(items);
		}
		applyFound(items) {
			this.#show(items);
		}

		// The kept list matched by the query on the page.
		filterList() {
			this.#show(this.#list ?? [], true);
		}

		// Without the list the menu keeps its own rows and the collection of the page.
		fail() {
			this.state.rows = this.#serviceRows();
			if (this.#kind === 'collection' && this.#pageCollection) {
				this.state.rows.push({
					...this.#pageCollection,
					type: 'item'
				});
			}
			this.state.activeIndex = 0;
			this.state.status = 'error';
		}
		move(direction) {
			if (this.state.status !== 'loading' && this.state.rows.length > 0) {
				this.state.activeIndex = (this.state.activeIndex + direction + this.state.rows.length) % this.state.rows.length;
			}
		}
		active() {
			return this.state.status === 'loading' ? null : this.state.rows[this.state.activeIndex] ?? null;
		}
	}

	// A shorter list of collections is matched on the page, a longer one is searched by the server.
	const LOCAL_COLLECTIONS_LIMIT = 50;
	const SEARCH_DELAY_MS = 200;

	/**
	 * The menu of a filter: loads its list at the first opening, matches the query on the page when the list is
	 * whole and asks the server otherwise, keeping the newest answer only.
	 */
	function createFilterMenu({
		kind,
		source,
		currentUserId,
		pageCollection = null,
		withAnyone = true
	}) {
		const model = createFilterMenuModel({
			kind,
			currentUserId,
			pageCollection,
			withAnyone
		});
		const menu = new FilterMenu$1({
			kind,
			source,
			model
		});
		return {
			state: model.state,
			prefetch: menu.prefetch.bind(menu),
			setQuery: menu.setQuery.bind(menu),
			move: direction => model.move(direction),
			active: () => model.active(),
			close: menu.close.bind(menu)
		};
	}
	let FilterMenu$1 = class FilterMenu {
		#kind;
		#source;
		#model;
		#loadStarted = false;
		#requestId = 0;
		#controller = null;
		#timer = null;
		constructor({
			kind,
			source,
			model
		}) {
			this.#kind = kind;
			this.#source = source;
			this.#model = model;
		}
		#cancel() {
			this.#requestId++;
			this.#controller?.abort();
			this.#controller = null;
			clearTimeout(this.#timer);
		}
		async #request(load, id) {
			this.#controller = new AbortController();
			const {
				signal
			} = this.#controller;
			try {
				const items = await (load ? this.#source.load(this.#kind, {
					signal
				}) : this.#source.search(this.#kind, this.#model.state.query, {
					signal
				}));
				if (id !== this.#requestId) {
					return;
				}
				if (load) {
					this.#model.applyList(items);
				} else {
					this.#model.applyFound(items);
				}
			} catch (error) {
				if (id === this.#requestId && error?.name !== 'AbortError') {
					this.#model.fail();
				}
			}
		}
		#isLocal() {
			const list = this.#model.list();
			if (!list) {
				return false;
			}
			return this.#kind === 'collection' ? list.length < LOCAL_COLLECTIONS_LIMIT : this.#source.isDynamicSearch?.(this.#kind) === false;
		}
		prefetch() {
			this.#cancel();
			this.#loadStarted = true;
			this.#model.startOver();
			return this.#request(true, this.#requestId);
		}
		setQuery(query) {
			if (query === this.#model.state.query) {
				// The first opening of the menu loads its list; later ones reuse it for the session of the window.
				if (!this.#loadStarted && query.trim() === '') {
					this.prefetch();
				}
				return;
			}
			this.#cancel();
			this.#model.setQuery(query);
			const list = this.#model.list();
			if (!list && query.trim() === '') {
				this.prefetch();
				return;
			}
			if (list && (this.#isLocal() || query.trim() === '')) {
				this.#model.filterList();
				return;
			}
			this.#model.markLoading();
			const id = this.#requestId;
			this.#timer = setTimeout(() => this.#request(false, id), SEARCH_DELAY_MS);
		}
		close() {
			this.#cancel();
			if (!this.#model.list()) {
				this.#loadStarted = false;
			}
		}
	};

	/**
	 * What the search was showing when it was closed, for the life of the page: a reload starts the search anew.
	 */
	function createSearchMemory() {
		let kept = null;
		return {
			save(snapshot) {
				kept = {
					...snapshot
				};
			},
			load() {
				return kept;
			}
		};
	}
	let pageMemory = null;

	/**
	 * One memory per page, for the window and the screen of the phone alike.
	 */
	function getSearchMemory() {
		pageMemory ??= createSearchMemory();
		return pageMemory;
	}

	const STORAGE_KEY = 'note.search-window.preview';
	function readPreviewPreference() {
		try {
			return localStorage.getItem(STORAGE_KEY) !== 'false';
		} catch {
			return true;
		}
	}
	function writePreviewPreference(visible) {
		try {
			localStorage.setItem(STORAGE_KEY, String(visible));
		} catch {
			// The preference is optional when browser storage is unavailable.
		}
	}

	/**
	 * A wait with nothing on screen draws what will come in its place: one-line rows under the heading of a group, or the
	 * preview with its base, icon and title, change line and the opening lines of the text.
	 */
	const LoadingSkeleton = {
		name: 'NoteSearchLoadingSkeleton',
		components: {
			BLine: ui_system_skeleton_vue.BLine
		},
		props: {
			preview: {
				type: Boolean,
				default: false
			},
			recent: {
				type: Boolean,
				default: false
			}
		},
		setup() {
			return {
				widths: [45, 70, 55, 80, 60, 40],
				lines: [100, 92, 100, 70, 100, 85, 60]
			};
		},
		template: `
		<div class="note-search-window__skeleton" :class="{ '--preview': preview }" aria-hidden="true"
			:data-testid="preview ? 'note-search-preview-skeleton' : 'note-search-skeleton'">
			<template v-if="preview">
				<BLine class="note-search-skeleton --place" :height="10"/>
				<div class="note-search-window__preview-heading">
					<BLine class="note-search-skeleton --icon" :height="20"/>
					<BLine class="note-search-skeleton --heading" :height="20" :radius="6"/>
				</div>
				<BLine class="note-search-skeleton --change"/>
				<div class="note-search-window__skeleton-text">
					<BLine v-for="(width, index) in lines" :key="index"
						class="note-search-skeleton" :style="{ width: width + '%' }"/>
				</div>
			</template>
			<template v-else>
				<div v-if="recent" class="note-search-window__group"><BLine class="note-search-skeleton --group"/></div>
				<div v-for="(width, index) in widths" :key="index"
					class="note-search-window__row note-search-window__skeleton-row">
					<div class="note-search-window__row-main">
						<BLine class="note-search-skeleton --icon" :height="20"/>
						<div class="note-search-window__skeleton-title">
							<BLine class="note-search-skeleton" :style="{ width: width + '%' }"/>
							<BLine v-if="!recent" class="note-search-skeleton --path" :height="10"
								:style="{ width: width / 2 + '%' }"/>
						</div>
					</div>
				</div>
			</template>
		</div>
	`
	};

	function formatPath(item, collectionId = null) {
		const segments = (item.path ?? []).filter(segment => !(collectionId && segment.kind === 'collection'));
		const titles = segments.map(segment => segment.title);
		return {
			full: titles.join(' › '),
			short: titles.length > 2 ? `${titles[0]} › … › ${titles[titles.length - 1]}` : titles.join(' › ')
		};
	}

	/**
	 * One line: the icon or emoji of the article and its title. The place of the article is told by the
	 * preview; without the preview it follows the title after a dash, on the same line. A base found by its
	 * name is signed as a base. The row is a link to it, so a new tab and the menu of a link are the browser's.
	 */
	const ResultRow = ui_vue3.defineComponent({
		name: 'NoteSearchWindowResultRow',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			TextSm: ui_system_typography_vue.TextSm,
			TextXs: ui_system_typography_vue.TextXs
		},
		props: {
			item: {
				type: Object,
				required: true
			},
			selected: {
				type: Boolean,
				default: false
			},
			collectionId: {
				type: Number,
				default: null
			},
			showPath: {
				type: Boolean,
				default: false
			},
			href: {
				type: String,
				default: null
			},
			disabled: {
				type: Boolean,
				default: false
			}
		},
		emits: ['select', 'open'],
		computed: {
			icon() {
				return this.item.type === 'collection' ? ui_iconSet_api_vue.Outline.KNOWLEDGE_BASE : ui_iconSet_api_vue.Outline.FILE;
			},
			titleHtml() {
				return this.item.titleHtml ?? main_core.Text.encode(this.item.title ?? '');
			},
			path() {
				return formatPath(this.item, this.collectionId);
			},
			suffix() {
				if (this.item.type === 'collection') {
					return main_core.Loc.getMessage('NOTE_SEARCH_WINDOW_COLLECTION_ROW');
				}
				return this.showPath && this.path.short ? main_core.Loc.getMessage('NOTE_SEARCH_WINDOW_ROW_PATH', {
					'#PATH#': this.path.short
				}) : '';
			},
			// With the path hidden behind the preview, rows of the same title still differ for a screen reader.
			hiddenPath() {
				return !this.showPath && this.item.type !== 'collection' && this.$attrs.id ? this.path.short : '';
			}
		},
		methods: {
			// Only a plain left press is kept from the link: focus stays in the field. The middle button and the
			// context menu stay the browser's.
			press(event) {
				if (event.button === 0) {
					event.preventDefault();
				}
			},
			// A click with a modifier is the browser's (a new tab or window), and the window stays open.
			click(event) {
				if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
					return;
				}
				event.preventDefault();
				this.$emit('open', this.item);
			}
		},
		template: `
		<a class="note-search-window__row" :class="{ '--selected': selected }"
			:data-testid="'note-search-' + item.type + '-' + (item.documentId || item.collectionId)"
			:href="href" role="option" tabindex="-1" :aria-selected="selected" :aria-disabled="disabled ? 'true' : null" draggable="false"
			:aria-describedby="hiddenPath ? $attrs.id + '-path' : null"
			@mousemove="selected || $emit('select')" @mousedown="press" @click="click">
			<div class="note-search-window__row-main">
				<TextSm v-if="item.emoji" class="note-search-window__emoji" aria-hidden="true">
					{{ item.emoji }}
				</TextSm>
				<BIcon v-else :name="icon" :size="20" class="note-search-window__row-icon" aria-hidden="true"/>
				<TextSm class="note-search-window__row-title" v-html="titleHtml"/>
				<TextXs v-if="suffix" class="note-search-window__row-path" :title="path.full">{{ suffix }}</TextXs>
				<span v-if="hiddenPath" :id="$attrs.id + '-path'" class="note-search-window__loading-label">
					{{ hiddenPath }}
				</span>
			</div>
		</a>
	`
	});

	const FILTER_KEYS = ['titleOnly', 'createdBy', 'updatedBy', 'createdWithin', 'updatedWithin'];
	function hasActiveFilters(state) {
		return FILTER_KEYS.some(key => Boolean(state.filter[key]));
	}

	/**
	 * The text of the state of an answer without rows: too short a query, an error or nothing found.
	 */
	function stateMessage(state, hasFilters = hasActiveFilters(state)) {
		if (state.status === 'tooShort') {
			return main_core.Loc.getMessage('NOTE_SEARCH_WINDOW_TOO_SHORT');
		}
		if (state.status === 'error') {
			return main_core.Loc.getMessage('NOTE_SEARCH_WINDOW_ERROR');
		}
		if (state.filter.collectionId) {
			return main_core.Loc.getMessage('NOTE_SEARCH_WINDOW_EMPTY_COLLECTION', {
				'#COLLECTION_TITLE#': state.collectionTitle
			});
		}
		if (state.mode === 'recent' && !hasFilters) {
			return main_core.Loc.getMessage('NOTE_SEARCH_WINDOW_RECENT_EMPTY');
		}
		return main_core.Loc.getMessage('NOTE_SEARCH_WINDOW_EMPTY');
	}
	const SearchState = ui_vue3.defineComponent({
		name: 'NoteSearchWindowSearchState',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			TextSm: ui_system_typography_vue.TextSm,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			state: {
				type: Object,
				required: true
			}
		},
		emits: ['reset-filters', 'reset-collection', 'retry'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				Loc: main_core.Loc,
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		computed: {
			hasFilters() {
				return hasActiveFilters(this.state);
			},
			message() {
				return stateMessage(this.state, this.hasFilters);
			},
			canReset() {
				return ['ready', 'loading', 'slow'].includes(this.state.status);
			},
			// The name of the base is cut on its own, so the words around it stay whole.
			collectionParts() {
				if (this.state.status !== 'ready' || !this.state.filter.collectionId) {
					return null;
				}
				const marker = '#COLLECTION_TITLE#';
				const [before, after = ''] = main_core.Loc.getMessage('NOTE_SEARCH_WINDOW_EMPTY_COLLECTION', {
					[marker]: marker
				}).split(marker);
				return {
					before,
					title: this.state.collectionTitle,
					after
				};
			},
			hint() {
				return this.canReset && this.hasFilters ? main_core.Loc.getMessage('NOTE_SEARCH_WINDOW_EMPTY_FILTERS_HINT') : '';
			}
		},
		template: `
		<div class="note-search-window__state" data-testid="note-search-state">
			<BIcon class="note-search-window__state-icon" :name="Outline.SEARCH" :size="40" aria-hidden="true"/>
			<TextSm v-if="collectionParts" class="note-search-window__state-message --collection"
				data-testid="note-search-state-message">
				<span>{{ collectionParts.before }}</span><span class="note-search-window__state-title"
					>{{ collectionParts.title }}</span><span>{{ collectionParts.after }}</span>
			</TextSm>
			<TextSm v-else class="note-search-window__state-message" data-testid="note-search-state-message">
				{{ message }}
			</TextSm>
			<TextSm v-if="hint" class="note-search-window__state-hint" data-testid="note-search-state-hint">
				{{ hint }}
			</TextSm>
			<div class="note-search-window__state-actions">
				<UiButton v-if="canReset && state.filter.collectionId"
					:text="Loc.getMessage('NOTE_SEARCH_WINDOW_SEARCH_ALL')"
					:style="AirButtonStyle.PLAIN_ACCENT" :size="ButtonSize.SMALL"
					@click="$emit('reset-collection')"/>
				<UiButton v-if="canReset && hasFilters"
					:text="Loc.getMessage('NOTE_SEARCH_WINDOW_RESET_FILTERS')"
					:style="AirButtonStyle.PLAIN_ACCENT" :size="ButtonSize.SMALL"
					@click="$emit('reset-filters')"/>
				<UiButton v-if="state.status === 'error'"
					:text="Loc.getMessage('NOTE_SEARCH_WINDOW_RETRY')"
					:style="AirButtonStyle.PLAIN_ACCENT" :size="ButtonSize.SMALL"
					@click="$emit('retry')"/>
			</div>
		</div>
	`
	});

	const ResultList = ui_vue3.defineComponent({
		name: 'NoteSearchWindowResultList',
		components: {
			ResultRow,
			SearchState,
			TextXs: ui_system_typography_vue.TextXs,
			TextSm: ui_system_typography_vue.TextSm,
			LoadingSkeleton,
			UiButton: ui_vue3_components_button.Button,
			Loader: note_ui_loader.Loader
		},
		props: {
			state: {
				type: Object,
				required: true
			},
			listId: {
				type: String,
				default: 'note-search-window-results'
			},
			showPreview: {
				type: Boolean,
				default: false
			},
			rowComponent: {
				type: Object,
				default: () => ResultRow
			},
			resolveItemUrl: {
				type: Function,
				default: null
			}
		},
		emits: ['select', 'open', 'load-more', 'retry', 'reset-filters', 'reset-collection', 'scroll-top'],
		setup() {
			return {
				Loc: main_core.Loc,
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize
			};
		},
		computed: {
			rows() {
				return [...this.state.collections, ...this.state.items];
			},
			// The place and the address of every row, counted once per change of the rows, not per row on every render.
			rowMeta() {
				return new Map(this.rows.map((item, index) => [item, {
					index,
					href: this.resolveItemUrl ? this.resolveItemUrl(item) : null
				}]));
			},
			// While nothing opens (an error, no search yet) the rows are out of Tab and are told to be disabled.
			openable() {
				return canOpenRows(this.state.status);
			},
			busy() {
				return ['loading', 'slow'].includes(this.state.status);
			},
			loadingMore() {
				return this.state.status === 'ready' && this.state.moreStatus === 'loading';
			},
			skeleton() {
				return this.busy && this.state.overdue && this.rows.length === 0 && !this.state.emptyAnswer;
			},
			stale() {
				return this.busy && this.state.overdue && (this.rows.length > 0 || this.state.emptyAnswer);
			},
			// What the live region tells: kept mounted, so a screen reader hears the end of a search as well as its start.
			liveText() {
				if (this.busy) {
					return main_core.Loc.getMessage('NOTE_SEARCH_WINDOW_LOADING_ARIA');
				}
				if (this.state.moreStatus === 'error') {
					return main_core.Loc.getMessage('NOTE_SEARCH_WINDOW_MORE_ERROR');
				}
				if (this.emptyState || this.quietError || this.state.status === 'tooShort') {
					return stateMessage(this.state);
				}
				return this.state.status === 'ready' ? main_core.Loc.getMessage('NOTE_SEARCH_WINDOW_SHOWN_ARIA', {
					'#COUNT#': this.rows.length
				}) : '';
			},
			// Rows already on screen stay after a failed search: the error is then a quiet line above them.
			emptyState() {
				return !this.skeleton && (!this.busy || this.state.emptyAnswer) && this.state.status !== 'tooShort' && this.rows.length === 0;
			},
			quietError() {
				return this.state.status === 'error' && this.rows.length > 0;
			},
			// Recent documents are grouped by the day they were opened, whatever sort waits for a query.
			groups() {
				if (this.state.mode !== 'recent') {
					return [{
						key: 'all',
						title: '',
						items: this.rows
					}];
				}
				return Object.entries(groupRecent(this.state.items)).map(([key, items]) => ({
					key,
					items,
					title: main_core.Loc.getMessage(`NOTE_SEARCH_WINDOW_RECENT_${key.toUpperCase()}`)
				})).filter(group => group.items.length > 0);
			}
		},
		watch: {
			rows() {
				this.$nextTick(this.observeLast);
			},
			'state.status': function (status, previous) {
				this.$nextTick(() => {
					// A new first page starts at the top: the selected row may be the first one before and after it.
					if (status === 'ready' && previous !== 'ready') {
						this.$el.scrollTop = 0;
					}
					this.observeLast();
				});
			},
			'state.moreStatus': function () {
				this.$nextTick(this.observeLast);
			},
			'state.selectedIndex': function () {
				this.$nextTick(() => {
					this.$el.querySelector('[aria-selected="true"]')?.scrollIntoView({
						block: 'nearest'
					});
				});
			}
		},
		mounted() {
			this.observer = new IntersectionObserver(entries => {
				if (entries.some(entry => entry.isIntersecting) && this.canLoadMore()) {
					this.$emit('load-more');
				}
			}, {
				root: this.$el
			});
			this.observeLast();
			// A search that came back stands where it was left.
			this.$el.scrollTop = this.state.scrollTop ?? 0;
		},
		beforeUnmount() {
			this.observer.disconnect();
		},
		methods: {
			indexOf(item) {
				return this.rowMeta.get(item)?.index ?? -1;
			},
			select(item) {
				const index = this.indexOf(item);
				if (index !== this.state.selectedIndex) {
					this.$emit('select', index);
				}
			},
			canLoadMore() {
				return this.state.status === 'ready' && this.state.moreStatus === 'idle' && this.state.nextCursor;
			},
			observeLast() {
				this.observer.disconnect();
				const options = this.$el.querySelectorAll('[role="option"]');
				if (options.length > 0 && this.canLoadMore()) {
					this.observer.observe(options[options.length - 1]);
				}
			},
			open(item) {
				if (this.openable) {
					this.$emit('open', item);
				}
			}
		},
		template: `
		<div class="note-search-window__list" :class="{ '--loading': busy, '--stale': stale, '--empty': emptyState }"
			@scroll.passive="$emit('scroll-top', $event.target.scrollTop)">
			<div class="note-search-window__loading-label" role="status" aria-live="polite"
				data-testid="note-search-live">{{ liveText }}</div>
			<LoadingSkeleton v-if="skeleton" :recent="state.mode === 'recent'"/>
			<SearchState v-else-if="emptyState" :state="state"
				@reset-filters="$emit('reset-filters')" @reset-collection="$emit('reset-collection')"
				@retry="$emit('retry')"/>
			<div v-if="quietError" class="note-search-window__more --error" data-testid="note-search-error-line">
				<TextSm>{{ Loc.getMessage('NOTE_SEARCH_WINDOW_ERROR') }}</TextSm>
				<UiButton :text="Loc.getMessage('NOTE_SEARCH_WINDOW_RETRY')"
					:style="AirButtonStyle.PLAIN_ACCENT" :size="ButtonSize.SMALL" @click="$emit('retry')"/>
			</div>
			<div :id="listId" role="listbox" :aria-busy="busy || loadingMore"
				:aria-label="Loc.getMessage('NOTE_SEARCH_WINDOW_RESULTS_ARIA_LABEL')">
				<div v-for="group in (skeleton ? [] : groups)" :key="group.key"
					:role="group.title ? 'group' : null" :aria-label="group.title || null"
					class="note-search-window__group-block">
					<TextXs v-if="group.title" class="note-search-window__group" aria-hidden="true"
						data-testid="note-search-recent-group">{{ group.title }}</TextXs>
					<component :is="rowComponent" v-for="item in group.items" :key="item.type === 'collection'
						? 'c' + item.collectionId : 'd' + item.documentId"
						:id="listId + '-' + indexOf(item)" :item="item"
						:selected="indexOf(item) === state.selectedIndex" :collection-id="state.filter.collectionId"
						:show-path="!showPreview" :href="openable ? (rowMeta.get(item)?.href ?? null) : null"
							:disabled="!openable"
						@select="select(item)" @open="open"/>
				</div>
			</div>
			<div v-if="loadingMore" class="note-search-window__more">
				<Loader :label="Loc.getMessage('NOTE_SEARCH_WINDOW_LOADING_ARIA')"/>
			</div>
			<div v-if="state.moreStatus === 'error'" class="note-search-window__more">
				<TextSm>{{ Loc.getMessage('NOTE_SEARCH_WINDOW_MORE_ERROR') }}</TextSm>
				<UiButton :text="Loc.getMessage('NOTE_SEARCH_WINDOW_RETRY')"
					:style="AirButtonStyle.PLAIN_ACCENT" :size="ButtonSize.SMALL" @click="$emit('retry')"/>
			</div>
		</div>
	`
	});

	const CONTEXT_BEFORE_MATCH = 50;

	/**
	 * A fragment of the window may begin up to a whole sentence (220 characters) before its first match, while the
	 * preview shows its first three lines - about 120 characters in a 280px column. A longer lead is cut down to the
	 * last words before the match, so the match is always on the first or the second line.
	 *
	 * The fragment is escaped text with <mark> as its only HTML: the lead holds no tags, and cutting it after a space
	 * never splits an entity.
	 */
	function focusFragment(fragment) {
		const match = fragment.indexOf('<mark>');
		if (match <= 0) {
			return fragment;
		}
		const lead = fragment.slice(0, match);
		if (plainLength(lead) <= CONTEXT_BEFORE_MATCH + 10) {
			return fragment;
		}
		let cut = lead.length;
		while (cut > 0 && plainLength(lead.slice(cut)) < CONTEXT_BEFORE_MATCH) {
			const space = lead.lastIndexOf(' ', cut - 2);
			if (space < 0) {
				break;
			}
			cut = space + 1;
		}
		return cut > 0 && cut < lead.length ? `…${fragment.slice(cut)}` : fragment;
	}
	function plainLength(html) {
		return html.replaceAll(/&[#\w]+;/g, '_').length;
	}

	/**
	 * The article where, what and when: its knowledge base, its icon and title, when it was changed and by whom,
	 * then the found fragments and the beginning of the text for as much as the column holds, without a scroll.
	 * The path above it is "Base › … › Parent", as above an article on the phone: the base and the parent are
	 * buttons that open them, for the mouse: Tab keeps to the controls of the window, and the row of the list is
	 * the link to the article.
	 */
	const PreviewPane = ui_vue3.defineComponent({
		name: 'NoteSearchWindowPreviewPane',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			LastChangeChip: note_ui_documentHistory.LastChangeChip,
			LoadingSkeleton,
			NoteExcerptPage: note_ui_excerpt.NoteExcerptPage
		},
		props: {
			item: {
				type: Object,
				default: null
			},
			loading: {
				type: Boolean,
				default: false
			}
		},
		emits: ['open'],
		setup() {
			return {
				Loc: main_core.Loc,
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		computed: {
			isCollection() {
				return this.item?.type === 'collection';
			},
			fragments() {
				const fragments = Array.isArray(this.item?.fragments) ? this.item.fragments : [];
				return this.isCollection ? [] : fragments.filter(fragment => fragment.includes('<mark>')).slice(0, 3).map(focusFragment);
			},
			collection() {
				return this.item?.path?.find(segment => segment.kind === 'collection') ?? null;
			},
			collectionEmoji() {
				return this.collection?.emoji || '';
			},
			place() {
				return this.isCollection ? main_core.Loc.getMessage('NOTE_SEARCH_WINDOW_COLLECTION') : this.collection?.title ?? '';
			},
			placeOpens() {
				return !this.isCollection && Number(this.collection?.id) > 0;
			},
			levels() {
				return this.isCollection ? [] : (this.item?.path ?? []).filter(segment => segment.kind === 'document');
			},
			parent() {
				return this.levels.at(-1) ?? null;
			},
			parentOpens() {
				return Number(this.parent?.id) > 0;
			},
			placeTitle() {
				return this.item ? formatPath(this.item).full : '';
			},
			lastChange() {
				const {
					lastChange = null,
					updatedAt,
					createdAt
				} = this.item ?? {};
				if (lastChange || !updatedAt || !createdAt || Date.parse(updatedAt) === Date.parse(createdAt)) {
					return lastChange;
				}

				// A text edit without its event is still an edit, only nobody to show by it.
				return {
					time: updatedAt,
					authors: []
				};
			},
			hasChange() {
				return Boolean(this.lastChange?.time || this.item?.createdAt);
			}
		},
		methods: {
			openPlace() {
				if (this.placeOpens) {
					this.$emit('open', {
						type: 'collection',
						collectionId: Number(this.collection.id)
					});
				}
			},
			openParent() {
				if (this.parentOpens) {
					this.$emit('open', {
						type: 'document',
						documentId: Number(this.parent.id)
					});
				}
			}
		},
		template: `
		<aside class="note-search-window__preview" :aria-busy="loading" data-testid="note-search-preview-pane">
			<div v-if="loading || item" class="note-search-window__preview-card">
				<LoadingSkeleton v-if="loading" :preview="true"/>
				<template v-else>
					<div v-if="place || parent" class="note-search-window__preview-path" :title="placeTitle"
						data-testid="note-search-preview-path">
						<component :is="placeOpens ? 'button' : 'span'" v-if="place"
							class="note-search-window__preview-crumb --base"
							:type="placeOpens ? 'button' : null" :tabindex="placeOpens ? -1 : null"
							data-testid="note-search-preview-place" @click="openPlace">
							<span v-if="collectionEmoji && !isCollection" class="note-search-window__place-emoji"
								aria-hidden="true">{{ collectionEmoji }}</span>
							<BIcon v-else-if="!isCollection" :name="Outline.KNOWLEDGE_BASE" :size="16" aria-hidden="true"/>
							<span class="note-search-window__preview-place">{{ place }}</span>
						</component>
						<template v-if="parent">
							<template v-if="levels.length > 1">
								<span v-if="place" class="note-search-window__preview-separator" aria-hidden="true">›</span>
								<span class="note-search-window__preview-gap" data-testid="note-search-preview-gap">…</span>
							</template>
							<span v-if="place || levels.length > 1" class="note-search-window__preview-separator"
								aria-hidden="true">›</span>
							<component :is="parentOpens ? 'button' : 'span'" class="note-search-window__preview-crumb --parent"
								:type="parentOpens ? 'button' : null" :tabindex="parentOpens ? -1 : null"
								data-testid="note-search-preview-parent" @click="openParent">
								<span class="note-search-window__preview-place">
									<span v-if="parent.emoji" aria-hidden="true">{{ parent.emoji }}&nbsp;</span>{{ parent.title }}
								</span>
							</component>
						</template>
					</div>
					<div class="note-search-window__preview-heading">
						<span v-if="item.emoji" class="note-search-window__preview-emoji" aria-hidden="true">
							{{ item.emoji }}
						</span>
						<BIcon v-else-if="isCollection" :name="Outline.KNOWLEDGE_BASE" :size="24"
							class="note-search-window__preview-icon" aria-hidden="true"/>
						<div class="note-search-window__preview-title">{{ item.title }}</div>
					</div>
					<div v-if="hasChange && !isCollection" class="note-search-window__preview-change">
						<LastChangeChip :last-change="lastChange" :created-at="item.createdAt ?? null"
							:interactive="false"/>
					</div>
					<div v-if="!isCollection" class="note-search-window__preview-body">
						<div v-if="fragments.length > 0" class="note-search-window__preview-fragments">
							<p v-for="(fragment, index) in fragments" :key="index"
								class="note-search-window__preview-fragment" v-html="fragment"/>
						</div>
						<NoteExcerptPage v-if="item.excerpt" :key="item.documentId" class="note-search-window__preview-page"
							:excerpt="item.excerpt" :pictures="item.imageUrls ?? []" size="preview" fit/>
					</div>
				</template>
			</div>
		</aside>
	`
	});

	const SearchSpinner = {
		name: 'NoteSearchSpinner',
		mounted() {
			this.loader = new main_loader.Loader({
				target: this.$el,
				size: 18,
				mode: 'inline',
				color: 'var(--ui-color-base-2)'
			});
			void this.loader.show();
		},
		beforeUnmount() {
			this.loader.destroy();
		},
		template: '<span class="note-search-input__spinner" aria-hidden="true"/>'
	};

	/**
	 * A press anywhere in the frame of a field, but on its own controls, puts the caret at the end of the text:
	 * the field is one target, not the input alone.
	 */
	function focusFieldFrom(event, input) {
		if (!input || event.button !== 0 || event.target.closest?.('input, button, [role="button"]')) {
			return;
		}
		event.preventDefault();
		input.focus({
			preventScroll: true
		});
		const end = input.value.length;
		input.setSelectionRange?.(end, end);
	}
	const SearchInput = {
		name: 'NoteSearchInput',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			SearchSpinner
		},
		props: {
			modelValue: {
				type: String,
				default: ''
			},
			loading: {
				type: Boolean,
				default: false
			},
			placeholder: {
				type: String,
				default: ''
			},
			ariaLabel: {
				type: String,
				default: ''
			},
			// The field with a name for its clear button shows the button while it is not empty.
			clearLabel: {
				type: String,
				default: ''
			},
			enterKeyHint: {
				type: String,
				default: ''
			}
		},
		emits: ['update:modelValue'],
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		methods: {
			focus(options = undefined) {
				this.$refs.input.focus(options);
			},
			hasFocus() {
				return Boolean(this.$refs.input) && document.activeElement === this.$refs.input;
			},
			focusFrom(event) {
				focusFieldFrom(event, this.$refs.input);
			},
			select() {
				this.$refs.input.select();
			},
			clear() {
				this.$emit('update:modelValue', '');
				this.focus();
			},
			input(event) {
				if (event.target.value !== this.modelValue) {
					this.$emit('update:modelValue', event.target.value);
				}
			}
		},
		template: `
		<div class="note-search-input">
			<SearchSpinner v-if="loading"/>
			<BIcon v-else :name="Outline.SEARCH" :size="18" aria-hidden="true"/>
			<input ref="input" type="search" autocomplete="off" spellcheck="false" :value="modelValue"
				:placeholder="placeholder" :aria-label="ariaLabel" :enterkeyhint="enterKeyHint || null"
				@input="input" @compositionend="input" @change="input"/>
			<button v-if="clearLabel && modelValue" type="button" class="note-search-input__clear"
				data-testid="note-search-clear" :aria-label="clearLabel" @mousedown.prevent @click.stop="clear">
				<span class="ui-icon-set --o-circle-cross note-search-input__clear-icon" aria-hidden="true"></span>
			</button>
		</div>
	`
	};

	function participant(user) {
		return {
			id: user.id,
			name: user.name || user.title || '',
			avatar: user.photoUrl || user.avatar || '',
			color: user.color || note_ui_avatarStack.avatarFallbackColor(user.id)
		};
	}

	let nextId$2 = 0;
	function filterRowKey(row) {
		return String(row.id ?? row.type);
	}
	const FilterMenu = ui_vue3.defineComponent({
		name: 'NoteSearchWindowFilterMenu',
		components: {
			SearchInput,
			BLine: ui_system_skeleton_vue.BLine,
			TextSm: ui_system_typography_vue.TextSm,
			BIcon: ui_iconSet_api_vue.BIcon,
			NoteAvatarStack: note_ui_avatarStack.NoteAvatarStack
		},
		props: {
			model: {
				type: Object,
				default: null
			},
			options: {
				type: Array,
				default: () => []
			},
			selectedKey: {
				type: [String, Number],
				default: ''
			},
			searchPlaceholder: {
				type: String,
				default: ''
			},
			kind: {
				type: String,
				default: 'collection'
			},
			closeOnOutside: {
				type: Boolean,
				default: true
			}
		},
		emits: ['choose', 'close'],
		setup() {
			return {
				Loc: main_core.Loc,
				Outline: ui_iconSet_api_vue.Outline,
				filterRowKey,
				participant
			};
		},
		data() {
			nextId$2++;
			return {
				listId: `note-search-window-filter-${nextId$2}`,
				optionIndex: 0
			};
		},
		computed: {
			rows() {
				return this.model ? this.model.state.rows : this.options;
			},
			loading() {
				return this.model?.state.status === 'loading';
			},
			// The rows on screen stay dimmed while the next answer is awaited; only an empty list waits on the skeleton.
			skeleton() {
				return this.loading && this.rows.length === 0;
			},
			activeIndex() {
				return this.model ? this.model.state.activeIndex : this.optionIndex;
			},
			activeId() {
				return !this.loading && this.rows[this.activeIndex] ? `${this.listId}-${this.activeIndex}` : null;
			}
		},
		watch: {
			loading(loading) {
				const list = this.$refs.list;
				main_core.Dom.style(list, 'min-height', loading ? `${list.offsetHeight}px` : null);
			},
			activeId() {
				this.syncAria();
				this.$nextTick(() => {
					this.$el.querySelector('.note-search-filter-menu__row.--active')?.scrollIntoView({
						block: 'nearest'
					});
				});
			}
		},
		mounted() {
			this.optionIndex = Math.max(0, this.rows.findIndex(row => filterRowKey(row) === String(this.selectedKey)));
			this.syncAria();
			if (this.model) {
				this.$refs.input.focus();
			} else {
				this.$refs.list.focus();
			}
			this.onOutside = event => {
				if (!this.closeOnOutside) {
					return;
				}
				const path = event.composedPath();
				const bar = this.$el.closest('.note-search-filter-bar');
				const fromMenu = path.some(node => node instanceof Element && main_core.Dom.hasClass(node, 'note-search-filter-menu'));
				if (path.includes(this.$el) || bar && path.includes(bar) && fromMenu) {
					return;
				}
				const button = event.target.closest?.('.note-search-filter-bar__button');
				if (button && this.$el.closest('.note-search-filter-bar')?.contains(button)) {
					return;
				}
				if (!event.composedPath().includes(this.$el)) {
					this.$emit('close');
				}
			};
			main_core.Event.bind(document, 'pointerdown', this.onOutside);
			main_core.Event.bind(document, 'click', this.onOutside);
			this.constrainPosition();
			main_core.Event.bind(window, 'resize', this.constrainPosition);
		},
		beforeUnmount() {
			main_core.Event.unbind(document, 'pointerdown', this.onOutside);
			main_core.Event.unbind(document, 'click', this.onOutside);
			main_core.Event.unbind(window, 'resize', this.constrainPosition);
		},
		methods: {
			constrainPosition() {
				main_core.Dom.style(this.$el, 'transform', '');
				const container = this.$el.closest('.note-search-window')?.getBoundingClientRect();
				if (!container) {
					return;
				}
				const bounds = this.$el.getBoundingClientRect();
				const shift = Math.max(container.left + 8 - bounds.left, Math.min(0, container.right - 8 - bounds.right));
				main_core.Dom.style(this.$el, 'transform', `translateX(${shift}px)`);
			},
			syncAria() {
				const input = this.$el.querySelector('input');
				if (!input) {
					return;
				}
				input.setAttribute('role', 'combobox');
				input.setAttribute('aria-expanded', 'true');
				input.setAttribute('aria-controls', this.listId);
				input.setAttribute('aria-autocomplete', 'list');
				if (this.activeId) {
					input.setAttribute('aria-activedescendant', this.activeId);
				} else {
					input.removeAttribute('aria-activedescendant');
				}
			},
			moveSelection(direction) {
				if (this.model) {
					const {
						move
					} = this.model;
					move(direction);
				} else if (this.rows.length > 0) {
					this.optionIndex = (this.optionIndex + direction + this.rows.length) % this.rows.length;
				}
			},
			handleKeydown(event) {
				if (event.isComposing) {
					return;
				}
				if (event.key === 'Escape') {
					event.preventDefault();
					event.stopPropagation();
					this.$emit('close');
				}
				if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
					event.preventDefault();
					event.stopPropagation();
					this.moveSelection(event.key === 'ArrowDown' ? 1 : -1);
				}
				if (event.key === 'Enter') {
					event.preventDefault();
					event.stopPropagation();
					this.choose(this.rows[this.activeIndex]);
				}
			},
			choose(row) {
				if (row && !this.loading) {
					this.$emit('choose', row);
				}
			}
		},
		template: `
		<div class="note-search-filter-menu" @keydown="handleKeydown">
			<div v-if="model" class="note-search-filter-menu__search" @mousedown="$refs.input.focusFrom($event)">
				<SearchInput ref="input" :model-value="model.state.query"
					:placeholder="searchPlaceholder" :aria-label="searchPlaceholder"
					 @update:modelValue="model.setQuery"/>
			</div>
			<div :id="listId" ref="list" class="note-search-filter-menu__list" role="listbox"
				:class="{ '--stale': loading && !skeleton }"
				:tabindex="model ? -1 : 0" :aria-activedescendant="model ? null : activeId"
				:aria-busy="loading" :aria-label="Loc.getMessage('NOTE_SEARCH_WINDOW_FILTER_LIST_ARIA_LABEL')">
				<div v-if="skeleton" role="status" :aria-label="Loc.getMessage('NOTE_SEARCH_WINDOW_LOADING_ARIA')">
					<div v-for="index in 4" :key="index" class="note-search-filter-menu__skeleton" aria-hidden="true">
						<BLine :width="220" :height="16"/>
					</div>
				</div>
				<template v-else>
					<div v-for="(row, index) in rows" :id="listId + '-' + index" :key="filterRowKey(row)"
						:data-testid="'note-search-filter-option-' + filterRowKey(row)"
						class="note-search-filter-menu__row" :class="{ '--active': index === activeIndex }"
						role="option" :aria-selected="filterRowKey(row) === String(selectedKey)"
						@mousedown.prevent @click="choose(row)">
						<NoteAvatarStack v-if="kind === 'people' && row.id" class="note-search-avatar"
							:participants="[participant(row)]"
							:inline="true" :show-hints="false"/>
						<span v-else-if="kind === 'people' || kind === 'collection' || row.icon"
							class="note-search-filter-menu__icon"
							:class="{ '--anyone': kind === 'people' }" aria-hidden="true">
							<span v-if="row.emoji">{{ row.emoji }}</span>
							<BIcon v-else
								:name="row.icon || (kind === 'people' ? Outline.THREE_PERSONS : Outline.KNOWLEDGE_BASE)"
								:size="20"/>
						</span>
						<TextSm class="note-search-filter-menu__title" :title="row.title">{{ row.title }}</TextSm>
						<BIcon v-if="filterRowKey(row) === String(selectedKey)"
							class="note-search-filter-menu__check" :name="Outline.CHECK_M" :size="16" aria-hidden="true"/>
					</div>
				</template>
			</div>
			<TextSm v-if="!loading && rows.length === 0" class="note-search-filter-menu__empty" role="status">
				{{ Loc.getMessage('NOTE_SEARCH_WINDOW_EMPTY') }}
			</TextSm>
		</div>
	`
	});

	const FILTERS = ['collectionId', 'titleOnly', 'createdBy'];
	const FilterBar = ui_vue3.defineComponent({
		name: 'NoteSearchWindowFilterBar',
		components: {
			FilterMenu,
			TextXs: ui_system_typography_vue.TextXs,
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			state: {
				type: Object,
				required: true
			},
			menus: {
				type: Object,
				required: true
			}
		},
		emits: ['change', 'add-filter', 'drop-filter', 'close', 'menu-toggle', 'collection-title'],
		setup() {
			return {
				Loc: main_core.Loc,
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		data() {
			return {
				opened: null
			};
		},
		computed: {
			buttons() {
				return [...FILTERS, ...(this.state.addedFilters ?? [])].map(key => ({
					key,
					title: this.label(key)
				}));
			},
			missingFilters() {
				return ADDED_FILTERS.filter(key => !(this.state.addedFilters ?? []).includes(key)).map(id => ({
					id,
					title: this.label(id),
					icon: this.icon(id)
				}));
			},
			menuModel() {
				if (this.opened === 'collectionId') {
					return this.menus.collection;
				}
				return ['createdBy', 'updatedBy'].includes(this.opened) ? this.menus.people : null;
			},
			kind() {
				if (this.opened === 'collectionId') {
					return 'collection';
				}
				return ['createdBy', 'updatedBy'].includes(this.opened) ? 'people' : 'settings';
			},
			placeholder() {
				return main_core.Loc.getMessage(this.kind === 'collection' ? 'NOTE_SEARCH_WINDOW_FILTER_COLLECTION_SEARCH_ARIA_LABEL' : 'NOTE_SEARCH_WINDOW_FILTER_PEOPLE_SEARCH_ARIA_LABEL');
			},
			selectedKey() {
				return this.state.filter[this.opened] ?? (this.opened === 'collectionId' ? 'all' : 'anyone');
			},
			periods() {
				return [{
					id: 'anyone',
					type: 'period',
					title: main_core.Loc.getMessage('NOTE_SEARCH_WINDOW_FILTER_WHENEVER')
				}, {
					id: 'week',
					type: 'period',
					title: main_core.Loc.getMessage('NOTE_SEARCH_WINDOW_FILTER_WEEK')
				}, {
					id: 'month',
					type: 'period',
					title: main_core.Loc.getMessage('NOTE_SEARCH_WINDOW_FILTER_MONTH')
				}];
			}
		},
		methods: {
			label(key) {
				const value = this.state.filter[key];
				if (key === 'collectionId') {
					return value ? this.state.collectionTitle : main_core.Loc.getMessage('NOTE_SEARCH_WINDOW_FILTER_ALL');
				}
				const suffix = {
					titleOnly: 'TITLE_ONLY',
					createdBy: 'CREATOR',
					updatedBy: 'EDITOR',
					createdWithin: 'CREATED',
					updatedWithin: 'UPDATED'
				}[key];
				if (['createdBy', 'updatedBy'].includes(key) && value) {
					const isCreator = key === 'createdBy';
					// The row of the current user is titled «Я» in the menu; the button names the person.
					const person = this.menus.people.state.rows.find(row => row.id === value);
					const name = person?.name ?? person?.title ?? this.state.peopleNames?.[value] ?? '';
					return main_core.Loc.getMessage(isCreator ? 'NOTE_SEARCH_WINDOW_FILTER_CREATOR_VALUE' : 'NOTE_SEARCH_WINDOW_FILTER_EDITOR_VALUE', {
						'#USER_NAME#': name
					});
				}
				if (['createdWithin', 'updatedWithin'].includes(key) && value) {
					return main_core.Loc.getMessage(`NOTE_SEARCH_WINDOW_FILTER_${suffix}_${value.toUpperCase()}`);
				}
				return main_core.Loc.getMessage(`NOTE_SEARCH_WINDOW_FILTER_${suffix}`);
			},
			icon(key) {
				return {
					collectionId: ui_iconSet_api_vue.Outline.KNOWLEDGE_BASE,
					titleOnly: ui_iconSet_api_vue.Outline.TEXT,
					createdBy: ui_iconSet_api_vue.Outline.PERSON,
					updatedBy: ui_iconSet_api_vue.Outline.EDIT_M,
					createdWithin: ui_iconSet_api_vue.Outline.CALENDAR,
					updatedWithin: ui_iconSet_api_vue.Outline.CLOCK
				}[key];
			},
			toggle(key) {
				const wasOpened = this.opened === key;
				// Closing an empty added filter takes its button away: the focus goes back to the query, not to the page.
				this.closeMenu(wasOpened && ADDED_FILTERS.includes(key) && !this.state.filter[key]);
				if (key === 'titleOnly') {
					this.$emit('change', {
						titleOnly: !this.state.filter.titleOnly
					});
					this.$emit('close');
					return;
				}
				if (!wasOpened) {
					this.opened = key;
					this.menuModel?.setQuery('');
					this.$emit('menu-toggle', true);
				}
			},
			async add(row) {
				this.closeMenu(false);
				this.$emit('add-filter', row.id);
				await this.$nextTick();
				this.toggle(row.id);
			},
			choose(row) {
				const key = this.opened;
				const value = ['all', 'anyone'].includes(row.type) || row.id === 'anyone' ? null : row.id;
				if (key === 'collectionId') {
					this.$emit('collection-title', value ? row.title : '');
				}
				if (!value && ADDED_FILTERS.includes(key)) {
					this.$emit('drop-filter', key);
				} else {
					const isPerson = ['createdBy', 'updatedBy'].includes(key);
					this.$emit('change', {
						[key]: value
					}, isPerson ? {
						[value]: row.name ?? row.title
					} : null);
				}
				this.closeMenu(true, false);
			},
			closeMenu(focus = true, dropEmpty = true) {
				const key = this.opened;
				this.opened = null;
				if (dropEmpty && ADDED_FILTERS.includes(key) && !this.state.filter[key]) {
					this.$emit('drop-filter', key);
				}
				this.$emit('menu-toggle', false);
				if (focus) {
					this.$emit('close');
				}
			},
			clear(key) {
				this.closeMenu(false, false);
				if (key === 'collectionId') {
					this.$emit('collection-title', '');
				}
				if (ADDED_FILTERS.includes(key)) {
					this.$emit('drop-filter', key);
				} else {
					this.$emit('change', {
						[key]: key === 'titleOnly' ? false : null
					});
				}
				this.$emit('close');
			},
			closeFrom(key) {
				if (this.opened === key) {
					this.closeMenu();
				}
			}
		},
		template: `
		<div class="note-search-filter-bar">
			<div v-for="button in buttons" :key="button.key" class="note-search-filter-bar__filter"
				:class="{ '--clearable': Boolean(state.filter[button.key]) }">
				<button type="button" class="note-search-filter-bar__button" :title="button.title"
					:data-testid="'note-search-filter-' + button.key"
					:class="{ '--enabled': Boolean(state.filter[button.key]) }"
					:aria-pressed="button.key === 'titleOnly' ? Boolean(state.filter.titleOnly) : null"
					:aria-haspopup="button.key === 'titleOnly' ? null : 'listbox'"
					:aria-expanded="button.key === 'titleOnly' ? null : opened === button.key" @click="toggle(button.key)">
					<BIcon :name="icon(button.key)" :size="16" aria-hidden="true"/>
					<TextXs class="note-search-filter-bar__label">{{ button.title }}</TextXs>
				</button>
				<button v-if="state.filter[button.key]" type="button" class="note-search-filter-bar__clear"
					:data-testid="'note-search-filter-clear-' + button.key"
					:aria-label="Loc.getMessage('NOTE_SEARCH_WINDOW_FILTER_CLEAR', { '#FILTER#': button.title })"
					:title="Loc.getMessage('NOTE_SEARCH_WINDOW_FILTER_CLEAR', { '#FILTER#': button.title })"
					@click="clear(button.key)">
					<BIcon :name="Outline.CROSS_S" :size="16" aria-hidden="true"/>
				</button>
				<FilterMenu v-if="opened === button.key" :key="opened" :model="menuModel" :options="periods"
					:selected-key="selectedKey" :kind="kind" :search-placeholder="placeholder"
					@choose="choose" @close="closeFrom(button.key)"/>
			</div>
			<div v-if="missingFilters.length > 0" class="note-search-filter-bar__filter">
				<button type="button" class="note-search-filter-bar__button" data-testid="note-search-add-filter"
					aria-haspopup="listbox" :aria-expanded="opened === 'add'" @click="toggle('add')">
					<BIcon :name="Outline.PLUS_L" :size="16" aria-hidden="true"/>
					<TextXs>{{ Loc.getMessage('NOTE_SEARCH_WINDOW_ADD_FILTER') }}</TextXs>
				</button>
				<FilterMenu v-if="opened === 'add'" key="add" :options="missingFilters" kind="settings"
					@choose="add" @close="closeFrom('add')"/>
			</div>
		</div>
	`
	});

	// The order of the found articles. The button stops its own presses: the menu closes on a press outside
	// it, and the same press on the button would open it again.
	const SortMenu = ui_vue3.defineComponent({
		name: 'NoteSearchWindowSortMenu',
		components: {
			FilterMenu,
			TextXs: ui_system_typography_vue.TextXs,
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			state: {
				type: Object,
				required: true
			}
		},
		emits: ['sort', 'close', 'menu-toggle'],
		setup() {
			return {
				Loc: main_core.Loc,
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		data() {
			return {
				opened: false
			};
		},
		computed: {
			options() {
				return SEARCH_SORTS.map(id => ({
					id,
					title: main_core.Loc.getMessage(`NOTE_SEARCH_WINDOW_SORT_${id.toUpperCase()}`)
				}));
			},
			title() {
				return this.options.find(row => row.id === (this.state.sort ?? 'best')).title;
			}
		},
		methods: {
			toggle() {
				this.opened = !this.opened;
				this.$emit('menu-toggle', this.opened);
			},
			choose(row) {
				this.$emit('sort', row.id);
				this.closeMenu();
			},
			closeMenu(focus = true) {
				const wasOpened = this.opened;
				this.opened = false;
				if (wasOpened) {
					this.$emit('menu-toggle', false);
				}
				if (focus) {
					this.$emit('close');
				}
			}
		},
		template: `
		<div class="note-search-filter-bar__filter note-search-filter-bar__sort">
			<button type="button" class="note-search-filter-bar__button" data-testid="note-search-sort"
				:class="{ '--enabled': state.sort && state.sort !== 'best' }" :title="title"
				:aria-label="Loc.getMessage('NOTE_SEARCH_WINDOW_SORT_ARIA_LABEL')" :aria-description="title"
				aria-haspopup="listbox" :aria-expanded="opened" @pointerdown.stop @click.stop="toggle">
				<TextXs class="note-search-filter-bar__label">{{ title }}</TextXs>
				<BIcon :name="Outline.CHEVRON_DOWN_L" :size="16" aria-hidden="true"/>
			</button>
			<FilterMenu v-if="opened" :options="options" kind="settings" :selected-key="state.sort ?? 'best'"
				@choose="choose" @close="closeMenu()"/>
		</div>
	`
	});

	let nextId$1 = 0;

	// A bit longer than the slide of the filters row (search-window.css .note-search-window__filters-slide).
	const FILTERS_SLIDE_FALLBACK = 200;
	const SearchWindowRoot = ui_vue3.defineComponent({
		name: 'NoteSearchWindowRoot',
		components: {
			SearchInput,
			ResultList,
			PreviewPane,
			FilterBar,
			SortMenu,
			BIcon: ui_iconSet_api_vue.BIcon,
			TextXs: ui_system_typography_vue.TextXs
		},
		props: {
			model: {
				type: Object,
				required: true
			},
			menus: {
				type: Object,
				default: null
			},
			resolveItemUrl: {
				type: Function,
				default: null
			}
		},
		emits: ['open', 'close'],
		setup() {
			return {
				Loc: main_core.Loc,
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		data() {
			nextId$1++;
			return {
				listId: `note-search-window-results-${nextId$1}`,
				wide: window.matchMedia('(min-width: 1100px)').matches,
				previewEnabled: readPreviewPreference(),
				filtersSettled: Boolean(this.model.state.filtersRowOpen)
			};
		},
		computed: {
			state() {
				return this.model.state;
			},
			loadingSkeleton() {
				return this.state.overdue && ['loading', 'slow'].includes(this.state.status) && this.state.items.length + this.state.collections.length === 0 && !this.state.emptyAnswer;
			},
			showPreview() {
				return this.wide && this.previewEnabled;
			},
			filtersId() {
				return `${this.listId}-filters`;
			},
			settingsCount() {
				return this.state.filtersRowOpen ? 0 : this.model.activeSettingsCount({
					withSort: false
				});
			},
			filtersLabel() {
				return this.settingsCount > 0 ? main_core.Loc.getMessage('NOTE_SEARCH_WINDOW_FILTERS_COUNT_ARIA', {
					'#COUNT#': this.settingsCount
				}) : main_core.Loc.getMessage('NOTE_SEARCH_WINDOW_FILTERS');
			},
			placeholder() {
				return this.state.filter.collectionId ? main_core.Loc.getMessage('NOTE_SEARCH_WINDOW_PLACEHOLDER_COLLECTION', {
					'#COLLECTION_TITLE#': this.state.collectionTitle
				}) : main_core.Loc.getMessage('NOTE_SEARCH_WINDOW_PLACEHOLDER_ALL');
			},
			selectedItem() {
				return this.model.selected();
			},
			activeId() {
				return this.model.canOpen() ? `${this.listId}-${this.state.selectedIndex}` : null;
			},
			tooShort() {
				return this.state.status === 'tooShort';
			},
			// The heading and the sort belong to the rows on screen and change with them, when the answer comes.
			searchShown() {
				return this.state.mode === 'search';
			},
			// Nothing to show and nothing awaited: the message stands in the middle of the whole window, without the
			// heading, the sort and the preview.
			centered() {
				const empty = this.state.items.length + this.state.collections.length === 0;
				return empty && (['ready', 'error'].includes(this.state.status) || this.state.emptyAnswer && ['loading', 'slow'].includes(this.state.status));
			},
			// The field tells the list is open only while it has options to choose by the arrows.
			expanded() {
				return this.state.status !== 'error' && this.state.items.length + this.state.collections.length > 0;
			}
		},
		watch: {
			showPreview() {
				this.syncPreviewWidth();
			},
			activeId() {
				this.syncInputAria();
			},
			expanded() {
				this.syncInputAria();
			}
		},
		mounted() {
			this.media = window.matchMedia('(min-width: 1100px)');
			this.onMediaChange = event => {
				this.wide = event.matches;
			};
			main_core.Event.bind(this.media, 'change', this.onMediaChange);
			this.syncInputAria();
			this.syncPreviewWidth();
			this.focusInput();
			// A search that came back is replaced by what is typed next.
			this.$refs.input.select();
		},
		beforeUnmount() {
			main_core.Event.unbind(this.media, 'change', this.onMediaChange);
			clearTimeout(this.settleTimer);
			this.menus?.collection.close();
			this.menus?.people.close();
		},
		methods: {
			syncPreviewWidth() {
				const container = this.$el.closest('.note-search-window-popup');
				if (!container) {
					return;
				}
				if (this.showPreview) {
					main_core.Dom.addClass(container, '--with-preview');
				} else {
					main_core.Dom.removeClass(container, '--with-preview');
				}
			},
			toggleFilters() {
				this.$refs.filters?.closeMenu(false);
				this.filtersSettled = false;
				this.model.toggleFiltersRow();
				clearTimeout(this.settleTimer);
				// Without motion there is no transitionend to wait for.
				this.settleTimer = setTimeout(this.settleFilters, FILTERS_SLIDE_FALLBACK);
			},
			// The menus of the filters drop below the row, so the row clips only while it slides.
			settleFilters() {
				clearTimeout(this.settleTimer);
				this.filtersSettled = this.state.filtersRowOpen;
			},
			togglePreview() {
				this.previewEnabled = !this.previewEnabled;
				writePreviewPreference(this.previewEnabled);
			},
			isFilterMenuOpen() {
				return Boolean(this.$refs.filters?.opened || this.$refs.sort?.opened);
			},
			closeFilterMenu() {
				if (this.$refs.sort?.opened) {
					this.$refs.sort.closeMenu();
				}
				if (this.$refs.filters?.opened) {
					this.$refs.filters.closeMenu();
				}
			},
			focusInput() {
				this.$refs.input.focus();
			},
			// The button pressed is removed by its own action: the focus goes to the field first, not to the body.
			focusInputAnd(action) {
				this.focusInput();
				action();
			},
			syncInputAria() {
				const input = this.$el.querySelector('input');
				input.setAttribute('role', 'combobox');
				input.setAttribute('aria-autocomplete', 'list');
				input.setAttribute('aria-expanded', String(this.expanded));
				input.setAttribute('aria-controls', this.listId);
				if (this.activeId) {
					input.setAttribute('aria-activedescendant', this.activeId);
				} else {
					input.removeAttribute('aria-activedescendant');
				}
			},
			handleKeydown(event) {
				if (event.defaultPrevented || event.isComposing) {
					return;
				}
				if (event.key === 'Tab') {
					this.cycleFocus(event);
				}
				if (event.target !== this.$el.querySelector('input')) {
					return;
				}
				if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
					event.preventDefault();
					this.model.moveSelection(event.key === 'ArrowDown' ? 1 : -1);
				}
				if (event.key === 'Backspace' && this.state.query === '' && this.state.filter.collectionId) {
					event.preventDefault();
					this.model.resetCollection();
				}
				if (event.key === 'Enter' && this.model.canOpen()) {
					event.preventDefault();
					this.openSelected(event.ctrlKey || event.metaKey);
				}
			},
			cycleFocus(event) {
				const elements = [...this.$el.querySelectorAll('input, button, a[href], [tabindex="0"]')].filter(element => !element.disabled && element.tabIndex >= 0 && element.getClientRects().length > 0 && !element.closest('[inert]')
				// The folded filters row keeps its boxes and is hidden by visibility.
				&& getComputedStyle(element).visibility === 'visible');
				const index = elements.indexOf(document.activeElement);
				const next = (index + (event.shiftKey ? -1 : 1) + elements.length) % elements.length;
				event.preventDefault();
				elements[next]?.focus();
			},
			// Ctrl/Cmd+Enter opens the row in a new tab as Ctrl/Cmd+click does, and the window stays.
			openSelected(inNewTab) {
				if (!inNewTab) {
					this.$emit('open', this.selectedItem);
					return;
				}
				const url = this.selectedItem && this.resolveItemUrl ? this.resolveItemUrl(this.selectedItem) : '';
				if (url) {
					window.open(url, '_blank', 'noopener');
				}
			}
		},
		template: `
		<div class="note-search-window" :class="{ '--with-preview': showPreview }" @keydown="handleKeydown">
			<div class="note-search-window__search">
				<div class="note-search-window__field" @mousedown="$refs.input.focusFrom($event)">
					<SearchInput :loading="state.status === 'slow'" ref="input" :model-value="state.query" :placeholder="placeholder"
						:aria-label="placeholder" :clear-label="Loc.getMessage('NOTE_SEARCH_WINDOW_CLEAR')"
						@update:modelValue="model.setQuery"/>
				</div>
				<div class="note-search-window__tools">
					<button type="button" class="note-search-window__tool" data-testid="note-search-filters"
						:aria-label="filtersLabel" :title="Loc.getMessage('NOTE_SEARCH_WINDOW_FILTERS')"
						:aria-pressed="state.filtersRowOpen" :aria-controls="filtersId" @click="toggleFilters">
						<BIcon :name="Outline.FILTER" :size="20" aria-hidden="true"/>
						<span v-if="settingsCount > 0" class="note-search-window__settings-count">{{ settingsCount }}</span>
					</button>
					<button v-if="wide" type="button" class="note-search-window__tool"
						data-testid="note-search-preview" :aria-label="Loc.getMessage('NOTE_SEARCH_WINDOW_PREVIEW')"
						:title="Loc.getMessage('NOTE_SEARCH_WINDOW_PREVIEW')" :aria-pressed="previewEnabled"
						@click="togglePreview">
						<BIcon :name="Outline.COLUMNS" :size="20" aria-hidden="true"/>
					</button>
				</div>
			</div>
			<div v-if="$slots.filters || menus" class="note-search-window__filters-slide"
				:class="{ '--open': state.filtersRowOpen, '--settled': filtersSettled }"
				:inert="state.filtersRowOpen ? null : ''"
				@transitionend.self="settleFilters">
				<div :id="filtersId" class="note-search-window__filters" data-testid="note-search-filters-row">
					<slot name="filters" :state="state" :focus-input="focusInput">
						<FilterBar ref="filters" :state="state" :menus="menus"
							@change="model.setFilter" @add-filter="model.addFilter"
							@drop-filter="model.dropFilter" @close="focusInput"
							@collection-title="model.setCollectionTitle"
							@menu-toggle="$event && $refs.sort?.closeMenu(false)"/>
					</slot>
				</div>
			</div>
			<div class="note-search-window__body" :class="{ '--centered': centered }">
				<div class="note-search-window__results" :class="{ '--with-heading': !centered && (tooShort || searchShown) }">
					<div v-if="tooShort" class="note-search-window__results-heading">
						<TextXs class="note-search-window__group" data-testid="note-search-too-short">
							{{ Loc.getMessage('NOTE_SEARCH_WINDOW_TOO_SHORT') }}
						</TextXs>
					</div>
					<div v-else-if="searchShown && !centered" class="note-search-window__results-heading"
						data-testid="note-search-results-heading">
						<TextXs class="note-search-window__group">{{ Loc.getMessage('NOTE_SEARCH_WINDOW_RESULTS_TITLE') }}</TextXs>
						<SortMenu ref="sort" :state="state" @sort="model.setSort" @close="focusInput"
							@menu-toggle="$event && $refs.filters?.closeMenu(false)"/>
					</div>
					<ResultList :state="state" :list-id="listId" :show-preview="showPreview" :resolve-item-url="resolveItemUrl"
						@select="model.select" @scroll-top="model.setScrollTop" @open="$emit('open', $event)"
						@load-more="model.loadMore"
						@retry="focusInputAnd(() => model.retry())" @reset-filters="focusInputAnd(() => model.resetFilters())"
						@reset-collection="focusInputAnd(() => model.resetCollection())"/>
				</div>
				<PreviewPane v-if="showPreview && !centered" :item="selectedItem" :loading="loadingSkeleton"
					@open="$emit('open', $event)"/>
			</div>
		</div>
	`
	});

	class SearchWindow extends main_core_events.EventEmitter {
		static #instance = null;
		#search;
		#dialog = null;
		#app = null;
		#root = null;
		#opened = false;
		#returnFocus = null;
		#backPending = false;
		#pendingOpen = null;
		#pendingNavigation = null;
		#filterSource;
		#openedAt = 0;
		#ignoreOutsideClick = false;
		constructor({
			service = new SearchWindowService(),
			filterSource = new FilterSourceService(),
			memory = null
		} = {}) {
			super();
			this.setEventNamespace('BX.Note.SearchWindow');
			this.#search = createSearch({
				service,
				memory
			});
			this.#filterSource = filterSource;
		}
		static getInstance() {
			SearchWindow.#instance ??= new SearchWindow({
				memory: getSearchMemory()
			});
			return SearchWindow.#instance;
		}
		open(options = {}) {
			if (this.#backPending) {
				this.#pendingOpen = options;
				return;
			}
			this.#search.open(options);
			if (this.#opened) {
				this.#root.focusInput();
				return;
			}
			this.#opened = true;
			this.#openedAt = performance.now();
			this.#returnFocus = options.returnFocus ?? document.activeElement;
			const content = document.createElement('div');
			this.#app = ui_vue3.BitrixVue.createApp(SearchWindowRoot, {
				model: this.#search,
				resolveItemUrl: options.resolveItemUrl ?? null,
				menus: this.#createMenus(options),
				onOpen: item => this.#openItem(item)
			});
			this.#dialog = new ui_system_dialog.Dialog({
				content,
				hasCloseButton: false,
				hasHorizontalPadding: false,
				hasVerticalPadding: false,
				hasOverlay: true,
				disableScrolling: true,
				closeByEsc: false,
				closeByClickOutside: false,
				events: {
					onShow: () => this.#nameDialog(content),
					onHide: () => this.#finishClose(true),
					onAfterHide: () => {
						if (!this.#opened && this.#returnFocus?.isConnected) {
							this.#returnFocus.focus({
								preventScroll: true
							});
						}
					}
				}
			});
			note_ui_themeContext.NoteThemeContext.themeDialog(this.#dialog, content, {
				extraClass: 'note-search-window-popup'
			});
			history.pushState({
				...history.state,
				noteSearchWindow: true
			}, '');
			main_core.Event.bind(window, 'popstate', this.#onPopstate);
			main_core.Event.bind(document, 'keydown', this.#onKeydown);
			main_core.Event.bind(document, 'focusin', this.#onFocus);
			main_core.Event.bind(document, 'click', this.#onClick);
			main_core.Event.bind(document, 'pointerdown', this.#onPointerDown, true);
			this.#dialog.show();
			this.#root = this.#app.mount(content);
		}
		#createMenus(options) {
			const common = {
				source: this.#filterSource,
				currentUserId: Number(main_core.Loc.getMessage('USER_ID')) || 0
			};
			return {
				collection: createFilterMenu({
					...common,
					kind: 'collection',
					pageCollection: options.collectionId ? {
						id: options.collectionId,
						title: options.collectionTitle
					} : null
				}),
				people: createFilterMenu({
					...common,
					kind: 'people'
				})
			};
		}
		close() {
			this.#pendingOpen = null;
			this.#pendingNavigation = null;
			this.#finishClose(true);
		}
		isOpen() {
			return this.#opened;
		}
		#nameDialog(content) {
			const container = content.closest('.popup-window');
			main_core.Dom.attr(container, {
				role: 'dialog',
				'aria-modal': 'true',
				'aria-label': main_core.Loc.getMessage('NOTE_SEARCH_WINDOW_DIALOG_ARIA_LABEL')
			});
		}
		#openItem(item) {
			if (!this.#search.canOpen()) {
				return;
			}
			this.close();
			if (this.#backPending) {
				this.#pendingNavigation = item;
			} else {
				this.#emitOpen(item);
			}
		}
		#emitOpen(item) {
			this.emit(item.type === 'collection' ? 'open-collection' : 'open-document', {
				item
			});
		}
		#finishClose(goBack) {
			if (!this.#opened) {
				return;
			}
			this.#opened = false;
			this.#search.close();
			main_core.Event.unbind(document, 'keydown', this.#onKeydown);
			main_core.Event.unbind(document, 'focusin', this.#onFocus);
			main_core.Event.unbind(document, 'click', this.#onClick);
			main_core.Event.unbind(document, 'pointerdown', this.#onPointerDown, true);
			this.#app.unmount();
			this.#app = null;
			this.#root = null;
			this.#dialog.hide();
			this.#dialog = null;
			if (goBack && history.state?.noteSearchWindow) {
				this.#backPending = true;
				history.back();
			} else {
				main_core.Event.unbind(window, 'popstate', this.#onPopstate);
			}
		}
		#onPopstate = () => {
			main_core.Event.unbind(window, 'popstate', this.#onPopstate);
			if (this.#backPending) {
				this.#backPending = false;
				const options = this.#pendingOpen;
				const item = this.#pendingNavigation;
				this.#pendingOpen = null;
				this.#pendingNavigation = null;
				if (item) {
					this.#emitOpen(item);
				}
				if (options) {
					this.open(options);
				}
			} else {
				this.#finishClose(false);
			}
		};
		#onKeydown = event => {
			if (event.defaultPrevented || event.isComposing) {
				return;
			}
			if (event.key === 'Escape' || (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
				event.preventDefault();
				if (event.key === 'Escape' && this.#root?.isFilterMenuOpen()) {
					this.#root.closeFilterMenu();
				} else {
					this.close();
				}
			}
		};
		#onClick = event => {
			if (this.#ignoreOutsideClick) {
				this.#ignoreOutsideClick = false;
				return;
			}
			if (!this.#root || event.composedPath().includes(this.#root.$el) || event.timeStamp <= this.#openedAt) {
				return;
			}
			if (this.#root.isFilterMenuOpen()) {
				this.#root.closeFilterMenu();
			} else {
				this.close();
			}
		};
		#onPointerDown = event => {
			this.#ignoreOutsideClick = Boolean(this.#root?.isFilterMenuOpen() && !this.#root.$el.contains(event.target));
		};

		// A press on the text of the window focuses its container: the focus stays there, or a selection is lost.
		#onFocus = event => {
			if (this.#root && !event.target.closest?.('.note-search-window-popup')) {
				this.#root.focusInput();
			}
		};
	}

	let search = null;
	const searchScreenStore = {
		// The memory of the search, kept apart for the tests of the screen.
		memory: () => getSearchMemory(),
		// The search of the screen: its state and its actions, the name of the chosen author among them.
		model() {
			search ??= createSearch({
				service: new SearchWindowService(),
				memory: this.memory()
			});
			return search;
		},
		isActive() {
			return search !== null && search.state.status !== 'idle';
		},
		reset() {
			search?.close();
			search = null;
		}
	};

	const PhoneResultRow = {
		name: 'NoteSearchPhoneResultRow',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			item: {
				type: Object,
				required: true
			},
			selected: {
				type: Boolean,
				default: false
			},
			href: {
				type: String,
				default: null
			},
			disabled: {
				type: Boolean,
				default: false
			}
		},
		emits: ['select', 'open'],
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		computed: {
			path() {
				return formatPath(this.item).short;
			},
			titleHtml() {
				return this.item.titleHtml ?? main_core.Text.encode(this.item.title ?? '');
			}
		},
		methods: {
			// The row is a link: a tap and Enter open it in the app, a click with a modifier and the middle button
			// stay the browser's.
			click(event) {
				if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
					return;
				}
				event.preventDefault();
				this.$emit('open', this.item);
			}
		},
		template: `
		<a class="note-search-phone-row" role="option" :aria-selected="selected" :href="href" draggable="false"
			:tabindex="disabled ? -1 : null" :aria-disabled="disabled ? 'true' : null"
			:data-testid="'note-search-' + item.type + '-' + (item.documentId || item.collectionId)"
			@click="click">
			<span v-if="item.emoji" class="note-search-phone-row__icon" aria-hidden="true">{{ item.emoji }}</span>
			<BIcon v-else :name="item.type === 'collection' ? Outline.KNOWLEDGE_BASE : Outline.FILE"
				:size="24" aria-hidden="true"/>
			<div class="note-search-phone-row__text">
				<div class="note-search-phone-row__title" v-html="titleHtml"/>
				<div v-if="item.type !== 'collection'" class="note-search-phone-row__path">
					{{ path }}
				</div>
			</div>
		</a>
	`
	};

	let nextId = 0;
	const FilterSheet = {
		name: 'NoteSearchFilterSheet',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			FilterMenu
		},
		inject: {
			navigation: {
				from: 'noteNavigationState',
				default: null
			}
		},
		props: {
			model: {
				type: Object,
				required: true
			},
			people: {
				type: Object,
				required: true
			},
			returnFocus: {
				type: null,
				default: null
			},
			// The picker of the app when the shell has one; the list of the sheet stays for the browser.
			nativePeople: {
				type: Object,
				default: () => note_ui_mobileBridge.NoteNativePeoplePicker
			},
			// The sheet goes down before it is gone; without motion it is gone at once.
			leaveMs: {
				type: Number,
				default: () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 300
			}
		},
		emits: ['close'],
		setup() {
			return {
				Loc: main_core.Loc,
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		data() {
			return {
				page: 'main',
				theme: note_ui_themeContext.NoteThemeContext.getDesignSystemContext(),
				touchY: null,
				layerId: `note-search-filters-${++nextId}`,
				viewport: null,
				nativeAvailable: this.nativePeople.isAvailable(),
				leaving: false
			};
		},
		computed: {
			options() {
				return SEARCH_SORTS.map(id => ({
					id,
					title: main_core.Loc.getMessage(`NOTE_SEARCH_WINDOW_SORT_${id.toUpperCase()}`)
				}));
			},
			sortTitle() {
				return this.options.find(row => row.id === this.model.state.sort).title;
			},
			title() {
				return main_core.Loc.getMessage({
					main: 'NOTE_SEARCH_SCREEN_SHEET_TITLE',
					sort: 'NOTE_SEARCH_SCREEN_SORT',
					creator: 'NOTE_SEARCH_WINDOW_FILTER_CREATOR'
				}[this.page]);
			},
			// With the keyboard up, iOS leaves the layout viewport behind it: the sheet stands in the part seen.
			overlayStyle() {
				return this.viewport ? {
					top: `${this.viewport.top}px`,
					height: `${this.viewport.height}px`
				} : null;
			},
			canReset() {
				return this.model.activeSettingsCount() > 0;
			},
			canClearCreator() {
				return this.nativeAvailable && Boolean(this.model.state.filter.createdBy);
			},
			creatorTitle() {
				const id = this.model.state.filter.createdBy;
				const person = id ? this.people.state.rows.find(row => row.id === id) : null;
				return id ? person?.name ?? person?.title ?? this.model.creatorName() : '';
			}
		},
		mounted() {
			this.focusBack = this.returnFocus ?? document.activeElement;
			this.unsubscribeTheme = note_ui_themeContext.NoteThemeContext.subscribe(() => {
				this.theme = note_ui_themeContext.NoteThemeContext.getDesignSystemContext();
			});
			this.navigation?.openLayer(this.layerId, this.close);
			history.pushState({
				...history.state,
				noteSearchSheet: this.layerId
			}, '');
			this.onPopstate = () => {
				if (history.state?.noteSearchSheet !== this.layerId) {
					this.close();
				}
			};
			main_core.Event.bind(window, 'popstate', this.onPopstate);
			this.onViewport = () => this.followViewport();
			if (window.visualViewport) {
				main_core.Event.bind(window.visualViewport, 'resize', this.onViewport);
				main_core.Event.bind(window.visualViewport, 'scroll', this.onViewport);
			}
			this.$refs.panel.querySelector('button').focus();
		},
		beforeUnmount() {
			clearTimeout(this.leaveTimer);
			this.unsubscribeTheme();
			this.navigation?.closeLayer(this.layerId);
			main_core.Event.unbind(window, 'popstate', this.onPopstate);
			if (window.visualViewport) {
				main_core.Event.unbind(window.visualViewport, 'resize', this.onViewport);
				main_core.Event.unbind(window.visualViewport, 'scroll', this.onViewport);
			}
			if (history.state?.noteSearchSheet === this.layerId) {
				history.back();
			}
			this.focusBack?.focus({
				preventScroll: true
			});
		},
		methods: {
			close() {
				if (this.leaving) {
					return;
				}
				if (this.leaveMs <= 0) {
					this.$emit('close');
					return;
				}
				this.leaving = true;
				this.leaveTimer = setTimeout(() => this.$emit('close'), this.leaveMs);
			},
			followViewport() {
				const viewport = window.visualViewport;
				const layoutHeight = document.documentElement.clientHeight;
				const covered = viewport && Math.round(layoutHeight - viewport.height) > 0;
				this.viewport = covered ? {
					top: Math.max(0, Math.round(viewport.offsetTop)),
					height: Math.round(viewport.height)
				} : null;
			},
			async showPage(page) {
				this.page = page;
				if (page === 'creator') {
					this.people.setQuery('');
				}
				await this.$nextTick();
				if (page === 'main') {
					this.$refs.panel.querySelector('button').focus();
				}
			},
			async toggleTitleOnly() {
				const focused = document.activeElement === this.$refs.titleOnly;
				await this.model.setFilter({
					titleOnly: !this.model.state.filter.titleOnly
				});
				await this.$nextTick();
				if (focused) {
					this.$refs.titleOnly?.focus();
				}
			},
			chooseSort(row) {
				this.model.setSort(row.id);
				this.showPage('main');
			},
			chooseCreator(row) {
				this.applyCreator(row);
				this.showPage('main');
			},
			applyCreator(row) {
				this.model.chooseCreator(row.id === 'anyone' ? null : {
					id: row.id,
					name: row.name ?? row.title
				});
			},
			openCreator() {
				this.nativeAvailable = this.nativePeople.isAvailable();
				const onPick = async person => {
					this.applyCreator(person);
					await this.$nextTick();
					this.$refs.creator?.focus({
						preventScroll: true
					});
				};
				const selectedId = this.model.state.filter.createdBy ?? 0;
				const asked = this.nativeAvailable && this.nativePeople.pick(selectedId, onPick);
				if (!asked) {
					this.showPage('creator');
				}
			},
			resetAll() {
				this.model.resetSettings();
				this.close();
			},
			async clearCreator() {
				this.applyCreator({
					id: 'anyone'
				});
				await this.$nextTick();
				this.$refs.creator?.focus({
					preventScroll: true
				});
			},
			peopleInput(event) {
				if (event.target instanceof HTMLInputElement && event.target.value !== this.people.state.query) {
					this.people.setQuery(event.target.value);
				}
			},
			touchStart(event) {
				const list = event.target.closest('.note-search-filter-menu__list, .note-search-sheet__content');
				this.touchY = list?.scrollTop > 0 ? null : event.touches[0]?.clientY ?? null;
			},
			touchEnd(event) {
				if (this.touchY !== null && (event.changedTouches[0]?.clientY ?? this.touchY) - this.touchY > 60) {
					this.close();
				}
				this.touchY = null;
			},
			onKeydown(event) {
				if (event.key === 'Escape') {
					event.preventDefault();
					if (this.page === 'main') {
						this.close();
					} else {
						this.showPage('main');
					}
				}
				if (event.key === 'Tab') {
					const controls = [...this.$refs.panel.querySelectorAll('button, input, [tabindex="0"]')];
					const index = controls.indexOf(document.activeElement);
					event.preventDefault();
					controls[(index + (event.shiftKey ? -1 : 1) + controls.length) % controls.length]?.focus();
				}
			}
		},
		template: `
		<Teleport to="body">
			<div class="note-search-sheet-overlay" :class="[theme, { '--leaving': leaving }]" :style="overlayStyle"
				@click.self="close"
				@keydown="onKeydown">
				<section ref="panel" class="note-search-sheet" :class="{ '--full': page === 'creator' }" role="dialog"
					aria-modal="true" @touchstart.passive="touchStart" @touchend="touchEnd"
					:aria-label="Loc.getMessage('NOTE_SEARCH_SCREEN_SHEET_TITLE')">
					<div class="note-search-sheet__handle" aria-hidden="true"/>
					<div class="note-search-sheet__header">
						<button v-if="page !== 'main'" type="button" class="note-search-sheet__back"
							:aria-label="Loc.getMessage('NOTE_SEARCH_SCREEN_SHEET_BACK_ARIA')"
							@click="showPage('main')"><BIcon :name="Outline.CHEVRON_LEFT_L" :size="24"/></button>
						<span class="note-search-sheet__title" data-testid="note-search-sheet-title">{{ title }}</span>
					</div>
					<div v-if="page === 'main'" class="note-search-sheet__content">
						<div class="note-search-sheet__main note-search-sheet__group">
							<button type="button" class="note-search-sheet__row" data-testid="note-search-sheet-sort"
								@click="showPage('sort')">
								<BIcon class="note-search-sheet__icon" :name="Outline.A_LETTER_SORT_DOWN" :size="24" aria-hidden="true"/>
								<span class="note-search-sheet__label">{{ Loc.getMessage('NOTE_SEARCH_SCREEN_SORT') }}</span>
								<span class="note-search-sheet__value">{{ sortTitle }}</span>
								<BIcon class="note-search-sheet__chevron" :name="Outline.CHEVRON_RIGHT_L" :size="20"
									aria-hidden="true"/>
							</button>
							<button ref="titleOnly" type="button" class="note-search-sheet__row" role="switch"
								:aria-checked="Boolean(model.state.filter.titleOnly)" @click="toggleTitleOnly">
								<BIcon class="note-search-sheet__icon" :name="Outline.TEXT" :size="24" aria-hidden="true"/>
								<span class="note-search-sheet__label">
									{{ Loc.getMessage('NOTE_SEARCH_WINDOW_FILTER_TITLE_ONLY') }}
								</span>
								<span class="note-search-sheet__switch" aria-hidden="true"/>
							</button>
							<div class="note-search-sheet__row --split">
								<button ref="creator" type="button" class="note-search-sheet__row-main"
									data-testid="note-search-sheet-creator" @click="openCreator">
									<BIcon class="note-search-sheet__icon" :name="Outline.PERSON" :size="24"
										aria-hidden="true"/>
									<span class="note-search-sheet__label">
										{{ Loc.getMessage('NOTE_SEARCH_WINDOW_FILTER_CREATOR') }}
									</span>
									<span class="note-search-sheet__value">{{ creatorTitle }}</span>
									<BIcon v-if="!canClearCreator" class="note-search-sheet__chevron"
										:name="Outline.CHEVRON_RIGHT_L" :size="20" aria-hidden="true"/>
								</button>
								<button v-if="canClearCreator" type="button" class="note-search-sheet__clear"
									data-testid="note-search-sheet-creator-clear" @click="clearCreator"
									:aria-label="Loc.getMessage('NOTE_SEARCH_WINDOW_FILTER_CREATOR_CLEAR')">
									<BIcon :name="Outline.CROSS_M" :size="24" aria-hidden="true"/>
								</button>
							</div>
						</div>
						<div v-if="canReset" class="note-search-sheet__group --actions">
							<button type="button" class="note-search-sheet__row note-search-sheet__reset"
								data-testid="note-search-sheet-reset" @click="resetAll">
								<span class="note-search-sheet__label">{{ Loc.getMessage('NOTE_SEARCH_WINDOW_RESET_FILTERS') }}</span>
							</button>
						</div>
					</div>
					<div v-else-if="page === 'sort'" class="note-search-sheet__content">
						<FilterMenu key="sort" :options="options" kind="settings"
							:close-on-outside="false" :selected-key="model.state.sort"
							@choose="chooseSort" @close="showPage('main')"/>
					</div>
					<div v-else class="note-search-sheet__page" @input.capture="peopleInput"
						@compositionend="peopleInput">
						<FilterMenu key="creator" :model="people" kind="people"
							:close-on-outside="false" :selected-key="model.state.filter.createdBy ?? null"
							:search-placeholder="Loc.getMessage('NOTE_SEARCH_WINDOW_FILTER_PEOPLE_SEARCH_ARIA_LABEL')"
							@choose="chooseCreator" @close="showPage('main')"/>
					</div>
				</section>
			</div>
		</Teleport>
	`
	};

	const sortTitle = id => main_core.Loc.getMessage(`NOTE_SEARCH_WINDOW_SORT_${id.toUpperCase()}`);
	function filtersSheet(model) {
		const {
			state
		} = model;
		const creatorName = model.creatorName();
		const sections = [{
			id: 'filters',
			items: [{
				id: 'sort',
				title: main_core.Loc.getMessage('NOTE_SEARCH_SCREEN_SORT'),
				icon: 'sort',
				subtitle: sortTitle(state.sort),
				arrow: true
			}, {
				id: 'titleOnly',
				title: main_core.Loc.getMessage('NOTE_SEARCH_WINDOW_FILTER_TITLE_ONLY'),
				icon: 'text',
				selected: Boolean(state.filter.titleOnly)
			}, {
				id: 'creator',
				title: main_core.Loc.getMessage('NOTE_SEARCH_WINDOW_FILTER_CREATOR'),
				icon: 'person',
				subtitle: creatorName || main_core.Loc.getMessage('NOTE_SEARCH_WINDOW_FILTER_ANYONE'),
				arrow: true
			}]
		}];
		if (model.activeSettingsCount() > 0) {
			sections.push({
				id: 'reset',
				items: [{
					id: 'reset',
					title: main_core.Loc.getMessage('NOTE_SEARCH_WINDOW_RESET_FILTERS')
				}]
			});
		}
		return {
			kind: 'menu',
			title: main_core.Loc.getMessage('NOTE_SEARCH_SCREEN_SHEET_TITLE'),
			sections
		};
	}

	/**
	 * The sheet of the filters drawn by the app: the sort, the titles only and the author, every choice applied at once.
	 * A choice brings the sheet back with the new values; only a swipe, a tap outside and the reset close it.
	 * Without the values of the items in the menus of the app or without its picker of people (an older shell)
	 * the sheet of the page stays: its author is chosen in the list of the page.
	 */
	function createNativeFilters({
		sheet = note_ui_mobileBridge.NoteNativeSheet,
		people = note_ui_mobileBridge.NoteNativePeoplePicker,
		getFeatures = () => note_ui_mobileBridge.NoteShellFeatures.get()
	} = {}) {
		async function chooseSort(model) {
			const answer = await sheet.open({
				kind: 'menu',
				title: main_core.Loc.getMessage('NOTE_SEARCH_SCREEN_SORT'),
				sections: [{
					id: 'sort',
					items: SEARCH_SORTS.map(id => ({
						id,
						title: sortTitle(id),
						selected: id === model.state.sort
					}))
				}]
			});
			if (SEARCH_SORTS.includes(answer?.itemId)) {
				model.setSort(answer.itemId);
			}
		}
		function chooseCreator(model) {
			return new Promise(resolve => {
				const asked = people.pick(model.state.filter.createdBy ?? 0, person => {
					model.chooseCreator({
						id: person.id,
						name: person.name
					});
				}, resolve);
				if (!asked) {
					resolve();
				}
			});
		}
		const filters = {
			isAvailable() {
				const features = getFeatures();
				return sheet.isAvailable('menu') && features.menuDetails === true && features.peoplePicker === true;
			},
			async open(model) {
				const answer = await sheet.open(filtersSheet(model));
				switch (answer?.itemId) {
					case 'sort':
						await chooseSort(model);
						break;
					case 'titleOnly':
						model.setFilter({
							titleOnly: !model.state.filter.titleOnly
						});
						break;
					case 'creator':
						await chooseCreator(model);
						break;
					case 'reset':
						model.resetSettings();
						return;
					default:
						return;
				}
				await filters.open(model);
			}
		};
		return filters;
	}
	const NoteNativeFilters = createNativeFilters();

	const NoteSearchScreen = {
		name: 'NoteSearchScreen',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			SearchInput,
			ResultList,
			FilterSheet
		},
		props: {
			query: {
				type: String,
				default: ''
			},
			resolveItemUrl: {
				type: Function,
				default: null
			},
			// The sheet of the filters drawn by the app when the shell can; the sheet of the page otherwise.
			nativeFilters: {
				type: Object,
				default: () => NoteNativeFilters
			}
		},
		emits: ['open-document', 'open-collection'],
		setup() {
			return {
				Loc: main_core.Loc,
				Outline: ui_iconSet_api_vue.Outline,
				PhoneResultRow
			};
		},
		data() {
			return {
				model: searchScreenStore.model(),
				sheetOpen: false,
				needsFocus: true,
				keyboardInset: 0,
				people: createFilterMenu({
					kind: 'people',
					source: new FilterSourceService(),
					currentUserId: Number(main_core.Loc.getMessage('USER_ID')) || 0,
					withAnyone: false
				})
			};
		},
		computed: {
			state() {
				return this.model.state;
			},
			count() {
				return this.model.activeSettingsCount();
			},
			filtersLabel() {
				return this.count > 0 ? main_core.Loc.getMessage('NOTE_SEARCH_SCREEN_FILTERS_COUNT_ARIA', {
					'#COUNT#': this.count
				}) : main_core.Loc.getMessage('NOTE_SEARCH_SCREEN_FILTERS_ARIA');
			}
		},
		watch: {
			query(value) {
				if (value !== this.state.query) {
					this.model.setQuery(value);
				}
			}
		},
		mounted() {
			if (this.state.status === 'idle') {
				this.model.open({
					query: this.query
				});
			}
			this.focusInput();
			this.$refs.search.select();
			this.onViewport = () => this.followViewport();
			if (window.visualViewport) {
				main_core.Event.bind(window.visualViewport, 'resize', this.onViewport);
				main_core.Event.bind(window.visualViewport, 'scroll', this.onViewport);
				this.followViewport();
			}
		},
		beforeUnmount() {
			this.people.close();
			if (window.visualViewport) {
				main_core.Event.unbind(window.visualViewport, 'resize', this.onViewport);
				main_core.Event.unbind(window.visualViewport, 'scroll', this.onViewport);
			}
		},
		methods: {
			// What the keyboard covers of the bottom of the screen, so that a message stands in the middle of the rest.
			followViewport() {
				const viewport = window.visualViewport;
				const layoutHeight = document.documentElement.clientHeight;
				this.keyboardInset = viewport ? Math.max(0, Math.round(layoutHeight - viewport.offsetTop - viewport.height)) : 0;
			},
			focusInput() {
				this.$refs.search?.focus({
					preventScroll: true
				});
				this.needsFocus = !this.$refs.search?.hasFocus();
			},
			firstTouch() {
				if (this.needsFocus) {
					this.focusInput();
				}
			},
			onQuery(query) {
				if (query !== this.state.query) {
					this.model.setQuery(query);
				}
			},
			onScroll(event) {
				// The scroll hides the keyboard of the field; a row reached by Tab scrolls the list itself and keeps
				// its focus.
				if (this.$refs.search?.hasFocus()) {
					this.blurInput();
				}
			},
			onKeydown(event) {
				// The keydown comes up from the whole field: the clear button keeps its own Enter.
				if (event.key === 'Enter' && !event.isComposing && event.target.tagName === 'INPUT') {
					event.preventDefault();
					this.blurInput();
				}
			},
			blurInput() {
				this.needsFocus = false;
				this.$el.focus({
					preventScroll: true
				});
			},
			open(item) {
				if (canOpenRows(this.state.status)) {
					this.model.remember();
					this.blurInput();
					this.$emit(item.type === 'collection' ? 'open-collection' : 'open-document', item);
				}
			},
			openFilters() {
				this.blurInput();
				if (this.nativeFilters.isAvailable()) {
					this.nativeFilters.open(this.model);
					return;
				}
				this.sheetOpen = true;
			},
			// The button pressed is removed by its own action: the focus stays on the screen, not on the body, and
			// the keyboard does not rise by itself.
			blurAnd(action) {
				this.blurInput();
				action();
			}
		},
		template: `
		<section class="note-search-screen" data-testid="note-search-screen" tabindex="-1" @touchstart="firstTouch">
			<div class="note-search-screen__header">
				<div class="note-search-screen__field" @mousedown="$refs.search.focusFrom($event)">
					<SearchInput ref="search" :model-value="state.query" :loading="state.status === 'slow'"
						:placeholder="Loc.getMessage('NOTE_SEARCH_WINDOW_PLACEHOLDER_ALL')"
						:aria-label="Loc.getMessage('NOTE_SEARCH_WINDOW_PLACEHOLDER_ALL')"
						:clear-label="Loc.getMessage('NOTE_SEARCH_WINDOW_CLEAR')" enter-key-hint="search"
						@update:modelValue="onQuery" @keydown="onKeydown"/>
					<button ref="filtersButton" type="button" data-testid="note-search-screen-filters"
						:aria-label="filtersLabel"
						:aria-expanded="sheetOpen" aria-haspopup="dialog" @click="openFilters">
						<BIcon :name="Outline.FILTER" :size="24" aria-hidden="true"/>
						<span v-if="count > 0" class="note-search-screen__badge">{{ count }}</span>
					</button>
				</div>
			</div>
			<div v-if="state.status === 'tooShort'" class="note-search-screen__hint" data-testid="note-search-too-short">
				{{ Loc.getMessage('NOTE_SEARCH_WINDOW_TOO_SHORT') }}
			</div>
			<ResultList ref="results" :state="state"
				:style="keyboardInset > 0 ? { '--note-search-screen-keyboard': keyboardInset + 'px' } : null"
				:row-component="PhoneResultRow" :resolve-item-url="resolveItemUrl"
				@scroll="onScroll" @scroll-top="model.setScrollTop" @open="open" @load-more="model.loadMore"
				@retry="blurAnd(() => model.retry())"
				@reset-filters="blurAnd(() => model.resetFilters())"/>
			<FilterSheet v-if="sheetOpen" :model="model" :people="people" :return-focus="$refs.filtersButton"
				@close="sheetOpen = false"/>
		</section>
	`
	};

	exports.NoteSearchScreen = NoteSearchScreen;
	exports.SearchWindow = SearchWindow;
	exports.SearchWindowService = SearchWindowService;
	exports.createSearch = createSearch;
	exports.createSearchWindowModel = createSearch;
	exports.groupRecent = groupRecent;
	exports.searchScreenStore = searchScreenStore;

})(this.BX.Note = this.BX.Note || {}, BX.Main, BX.UI.System, window, BX.Note, BX.Note.Ui, BX, BX.Note, BX.Vue3, BX.Event, BX.UI.IconSet, BX.UI.System.Typography.Vue, BX.Vue3.Components, BX.Note.Ui, BX.UI.System.Skeleton.Vue, window, BX.Note.Ui, BX.Note.Ui, BX.Note.Ui, BX, BX.Note.Ui);
//# sourceMappingURL=search-window.bundle.js.map
