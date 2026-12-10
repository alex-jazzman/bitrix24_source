import { Event, Loc, Text } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';

import { EmojiCatalog } from '../catalog/emoji-catalog';
import { EmojiSearchAdapter } from '../search/emoji-search-adapter';

const DESKTOP_COLUMNS = 8;
// Six cells across the narrow layout keep every cell at least 44px wide on a 320px screen.
const MOBILE_COLUMNS = 6;
// A one letter query matches hundreds of names; the ranking already puts the close matches first.
const MAX_VISIBLE_RESULTS = 100;
const CELL_SELECTOR = '[data-emoji-index]';
const SECTION_SELECTOR = '[data-emoji-category]';

type CatalogSection = {
	code: string,
	title: string,
	icon: string,
	rows: Array<Array<{ symbol: string, index: number }>>,
};

// @vue/component
export const EmojiPickerPanel = {
	name: 'NoteEmojiPickerPanel',
	components: { BIcon, UiButton },
	props: {
		// Decided once before the window is shown: the field never appears or disappears afterwards.
		searchAvailable: {
			type: Boolean,
			default: false,
		},
		current: {
			type: String,
			default: null,
		},
		mobile: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['select', 'remove'],
	data(): Object
	{
		return {
			query: '',
			// Bumped when the dictionary arrives: the adapter is not reactive, the answer to the same query changes.
			searchRevision: 0,
			activeCellIndex: 0,
			activeResultIndex: -1,
			activeCategory: '',
		};
	},
	computed: {
		Outline: () => Outline,
		ButtonSize: () => ButtonSize,
		AirButtonStyle: () => AirButtonStyle,
		columns(): number
		{
			return this.mobile ? MOBILE_COLUMNS : DESKTOP_COLUMNS;
		},
		sections(): Array<CatalogSection>
		{
			let index = 0;

			// Hidden categories stay out of the window exactly as in the chat picker.
			return EmojiCatalog
				.filter((category) => category.showForWindows ?? true)
				.map((category) => {
					const cells = category.emoji.map((item) => ({ symbol: item.symbol, index: index++ }));
					const rows = [];
					for (let offset = 0; offset < cells.length; offset += this.columns)
					{
						rows.push(cells.slice(offset, offset + this.columns));
					}

					return {
						code: category.code,
						title: Loc.getMessage(`NOTE_EMOJI_PICKER_CATEGORY_${category.code}`) ?? '',
						icon: category.emoji[0]?.symbol ?? '',
						rows,
					};
				})
			;
		},
		gridRows(): Array<Array<number>>
		{
			return this.sections.flatMap((section) => section.rows.map((row) => row.map((cell) => cell.index)));
		},
		symbols(): Array<string>
		{
			return this.sections.flatMap((section) => section.rows.flat().map((cell) => cell.symbol));
		},
		searchResponse(): { effective: boolean, results: Array<Object> }
		{
			// eslint-disable-next-line no-unused-expressions
			this.searchRevision;
			if (!this.searchAvailable)
			{
				return { effective: false, results: [] };
			}

			return EmojiSearchAdapter.search(this.query);
		},
		isSearchMode(): boolean
		{
			return this.searchResponse.effective === true;
		},
		searchResults(): Array<Object>
		{
			return (this.searchResponse.results ?? []).slice(0, MAX_VISIBLE_RESULTS);
		},
		activeDescendant(): string
		{
			return this.isSearchMode && this.searchResults[this.activeResultIndex]
				? `${this.idPrefix}-result-${this.activeResultIndex}`
				: ''
			;
		},
		announcement(): string
		{
			return this.isSearchMode && this.searchResults.length === 0 ? this.loc('NOTE_EMOJI_PICKER_SEARCH_EMPTY') : '';
		},
	},
	watch: {
		isSearchMode(searching: boolean): void
		{
			if (!searching)
			{
				this.activeResultIndex = -1;
			}
		},
	},
	created()
	{
		this.idPrefix = `note-emoji-picker-${Text.getRandom(8).toLowerCase()}`;
		this.pendingEscapeKeyup = null;
		const currentIndex = this.current ? this.symbols.indexOf(this.current) : -1;
		this.activeCellIndex = Math.max(currentIndex, 0);
		this.activeCategory = this.sections[0]?.code ?? '';
	},
	mounted()
	{
		this.unsubscribeFromSearch = this.searchAvailable
			? EmojiSearchAdapter.onReady(() => {
				this.searchRevision++;
			})
			: null
		;
	},
	beforeUnmount()
	{
		this.unsubscribeFromSearch?.();
		this.releaseEscapeKeyup();
	},
	methods: {
		loc(code: string): string
		{
			return Loc.getMessage(code) ?? '';
		},
		// Called by the window once it is on screen: the panel is mounted before the popup is shown.
		focusInitial(): void
		{
			if (this.searchAvailable && !this.mobile)
			{
				this.$refs.searchInput?.focus();

				return;
			}

			this.focusCell(this.activeCellIndex, { scroll: true });
		},
		revealCurrent(): void
		{
			if (this.current && this.symbols.includes(this.current))
			{
				this.getCell(this.activeCellIndex)?.scrollIntoView({ block: 'center' });
				this.syncActiveCategory();
			}
		},
		getCell(index: number): ?HTMLElement
		{
			return this.$refs.grid?.querySelector(`[data-emoji-index="${index}"]`) ?? null;
		},
		focusCell(index: number, { scroll = false } = {}): void
		{
			this.activeCellIndex = index;
			void this.$nextTick(() => {
				const cell = this.getCell(index);
				cell?.focus({ preventScroll: !scroll });
				if (!scroll)
				{
					cell?.scrollIntoView({ block: 'nearest' });
				}
			});
		},
		select(symbol: string): void
		{
			this.$emit('select', symbol);
		},
		remove(): void
		{
			if (this.current)
			{
				this.$emit('remove');
			}
		},
		onQueryInput(event: InputEvent): void
		{
			this.query = event.target.value;
			this.activeResultIndex = this.searchResults.length > 0 ? 0 : -1;
		},
		clearSearch(): void
		{
			this.query = '';
			void this.$nextTick(() => this.$refs.searchInput?.focus());
		},
		onSearchKeydown(event: KeyboardEvent): void
		{
			if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey)
			{
				return;
			}

			if (event.key === 'Escape')
			{
				if (this.query === '')
				{
					return;
				}

				event.preventDefault();
				event.stopPropagation();
				this.clearSearch();
				this.consumeEscapeKeyup();

				return;
			}

			if (!this.isSearchMode)
			{
				if (event.key === 'ArrowDown')
				{
					event.preventDefault();
					this.focusCell(this.activeCellIndex);
				}

				return;
			}

			const lastIndex = this.searchResults.length - 1;
			const handlers = {
				ArrowDown: () => {
					this.activeResultIndex = Math.min(this.activeResultIndex + 1, lastIndex);
				},
				ArrowUp: () => {
					this.activeResultIndex = Math.max(this.activeResultIndex - 1, 0);
				},
				Enter: () => {
					const result = this.searchResults[this.activeResultIndex];
					if (result)
					{
						this.select(result.symbol);
					}
				},
			};
			if (!handlers[event.key])
			{
				return;
			}

			event.preventDefault();
			handlers[event.key]();
			void this.$nextTick(() => {
				document.getElementById(this.activeDescendant)?.scrollIntoView({ block: 'nearest' });
			});
		},
		// main.popup closes on the keyup of Escape; the one that has just cleared the query must not reach it.
		consumeEscapeKeyup(): void
		{
			if (this.pendingEscapeKeyup)
			{
				return;
			}

			this.pendingEscapeKeyup = (event: KeyboardEvent) => {
				if (event.key !== 'Escape')
				{
					return;
				}

				event.stopPropagation();
				this.releaseEscapeKeyup();
			};
			Event.bind(window, 'keyup', this.pendingEscapeKeyup, true);
			Event.bind(window, 'blur', this.releaseEscapeKeyup);
		},
		releaseEscapeKeyup(): void
		{
			if (!this.pendingEscapeKeyup)
			{
				return;
			}

			Event.unbind(window, 'keyup', this.pendingEscapeKeyup, true);
			Event.unbind(window, 'blur', this.releaseEscapeKeyup);
			this.pendingEscapeKeyup = null;
		},
		onGridClick(event: MouseEvent): void
		{
			const cell = event.target.closest?.(CELL_SELECTOR);
			if (!cell)
			{
				return;
			}

			this.activeCellIndex = Number(cell.dataset.emojiIndex);
			this.select(this.symbols[this.activeCellIndex]);
		},
		onGridKeydown(event: KeyboardEvent): void
		{
			const cell = event.target.closest?.(CELL_SELECTOR);
			if (!cell || event.altKey || event.ctrlKey || event.metaKey)
			{
				return;
			}

			const index = Number(cell.dataset.emojiIndex);
			if (event.key === 'Enter' || event.key === ' ')
			{
				event.preventDefault();
				this.select(this.symbols[index]);

				return;
			}

			const next = this.getNeighbourIndex(index, event.key);
			if (next === null)
			{
				return;
			}

			event.preventDefault();
			this.focusCell(next);
		},
		getNeighbourIndex(index: number, key: string): ?number
		{
			const lastIndex = this.symbols.length - 1;
			const rowIndex = this.gridRows.findIndex((row) => row.includes(index));
			const column = this.gridRows[rowIndex]?.indexOf(index) ?? 0;
			const columnIn = (row: ?Array<number>): ?number => (row ? row[Math.min(column, row.length - 1)] : null);

			switch (key)
			{
				case 'ArrowRight':
					return Math.min(index + 1, lastIndex);
				case 'ArrowLeft':
					return Math.max(index - 1, 0);
				case 'ArrowDown':
					return columnIn(this.gridRows[rowIndex + 1]) ?? index;
				case 'ArrowUp':
					return columnIn(this.gridRows[rowIndex - 1]) ?? index;
				case 'Home':
					return 0;
				case 'End':
					return lastIndex;
				default:
					return null;
			}
		},
		onResultsClick(event: MouseEvent): void
		{
			const option = event.target.closest?.('[data-result-index]');
			const result = option ? this.searchResults[Number(option.dataset.resultIndex)] : null;
			if (result)
			{
				this.select(result.symbol);
			}
		},
		showCategory(code: string): void
		{
			this.activeCategory = code;
			if (this.query !== '')
			{
				this.query = '';
			}

			void this.$nextTick(() => {
				const grid = this.$refs.grid;
				const section = grid?.querySelector(`[data-emoji-category="${code}"]`);
				if (!grid || !section)
				{
					return;
				}

				grid.scrollTop = section.offsetTop;
			});
		},
		syncActiveCategory(): void
		{
			const grid = this.$refs.grid;
			if (!grid)
			{
				return;
			}

			const top = grid.scrollTop + 1;
			let active = this.sections[0]?.code ?? '';
			grid.querySelectorAll(SECTION_SELECTOR).forEach((section: HTMLElement) => {
				if (section.offsetTop <= top)
				{
					active = section.dataset.emojiCategory;
				}
			});
			this.activeCategory = active;
		},
		isCategoryActive(code: string): boolean
		{
			return !this.isSearchMode && this.activeCategory === code;
		},
		resultKey(result: Object, index: number): string
		{
			return String(result.key ?? `${result.symbol}-${index}`);
		},
	},
	template: `
		<div
			class="note-emoji-picker"
			:class="{ '--mobile': mobile }"
			:style="{ '--note-emoji-picker-columns': columns }"
		>
			<div class="note-emoji-picker__header">
				<div v-if="searchAvailable" class="note-emoji-picker__search">
					<input
						ref="searchInput"
						type="search"
						role="combobox"
						class="note-emoji-picker__search-field"
						autocomplete="off"
						:value="query"
						:placeholder="loc('NOTE_EMOJI_PICKER_SEARCH_PLACEHOLDER')"
						:aria-label="loc('NOTE_EMOJI_PICKER_SEARCH_ARIA')"
						:aria-controls="isSearchMode ? idPrefix + '-results' : null"
						:aria-expanded="isSearchMode && searchResults.length > 0 ? 'true' : 'false'"
						:aria-activedescendant="activeDescendant || null"
						aria-autocomplete="list"
						@input="onQueryInput"
						@keydown="onSearchKeydown"
					>
					<button
						v-if="query"
						type="button"
						class="note-emoji-picker__search-clear"
						:aria-label="loc('NOTE_EMOJI_PICKER_SEARCH_CLEAR_ARIA')"
						@click="clearSearch"
					>
						<BIcon :name="Outline.CROSS_M" :size="20" aria-hidden="true" />
					</button>
				</div>
				<UiButton
					v-if="current"
					class="note-emoji-picker__remove"
					:text="loc('NOTE_EMOJI_PICKER_REMOVE')"
					:size="mobile ? ButtonSize.LARGE : ButtonSize.MEDIUM"
					:style="AirButtonStyle.PLAIN_NO_ACCENT"
					no-caps
					@click="remove"
				/>
			</div>
			<div class="note-emoji-picker__categories">
				<button
					v-for="section in sections"
					:key="section.code"
					type="button"
					class="note-emoji-picker__category"
					:class="{ '--active': isCategoryActive(section.code) }"
					:title="section.title"
					:aria-label="section.title"
					:aria-current="isCategoryActive(section.code) ? 'true' : null"
					:data-category-tab="section.code"
					@click="showCategory(section.code)"
				>
					<span class="note-emoji-picker__category-icon" aria-hidden="true">{{ section.icon }}</span>
				</button>
			</div>
			<div class="note-emoji-picker__body">
				<div
					v-if="isSearchMode"
					:id="idPrefix + '-results'"
					class="note-emoji-picker__results"
					:role="searchResults.length > 0 ? 'listbox' : null"
					:aria-label="searchResults.length > 0 ? loc('NOTE_EMOJI_PICKER_LIST_ARIA') : null"
					@mousedown.prevent
					@click="onResultsClick"
				>
					<button
						v-for="(result, index) in searchResults"
						:id="idPrefix + '-result-' + index"
						:key="resultKey(result, index)"
						type="button"
						role="option"
						tabindex="-1"
						class="note-emoji-picker__cell note-emoji-picker__result"
						:class="{ '--active': index === activeResultIndex, '--current': result.symbol === current }"
						:aria-label="result.accessibleName || null"
						:aria-selected="index === activeResultIndex ? 'true' : 'false'"
						:data-result-index="index"
						@mouseenter="activeResultIndex = index"
					>
						<span aria-hidden="true">{{ result.symbol }}</span>
					</button>
					<div
						v-if="searchResults.length === 0"
						class="note-emoji-picker__empty"
						aria-hidden="true"
					>{{ loc('NOTE_EMOJI_PICKER_SEARCH_EMPTY') }}</div>
				</div>
				<div
					v-else
					ref="grid"
					class="note-emoji-picker__grid"
					role="grid"
					:aria-label="loc('NOTE_EMOJI_PICKER_LIST_ARIA')"
					@click="onGridClick"
					@keydown="onGridKeydown"
					@scroll.passive="syncActiveCategory"
				>
					<div
						v-for="section in sections"
						:key="section.code"
						class="note-emoji-picker__section"
						role="rowgroup"
						:aria-labelledby="idPrefix + '-' + section.code"
						:data-emoji-category="section.code"
					>
						<div class="note-emoji-picker__section-header" role="row">
							<p
								:id="idPrefix + '-' + section.code"
								class="note-emoji-picker__section-title"
								role="rowheader"
							>{{ section.title }}</p>
						</div>
						<div
							v-for="(row, rowIndex) in section.rows"
							:key="rowIndex"
							class="note-emoji-picker__row"
							role="row"
						>
							<span
								v-for="cell in row"
								:key="cell.symbol"
								class="note-emoji-picker__cell"
								:class="{ '--current': cell.symbol === current }"
								role="gridcell"
								:tabindex="cell.index === activeCellIndex ? 0 : -1"
								:aria-selected="cell.symbol === current ? 'true' : null"
								:data-emoji-index="cell.index"
							>{{ cell.symbol }}</span>
						</div>
					</div>
				</div>
			</div>
			<div class="note-emoji-picker__sr-only" role="status" aria-live="polite" aria-atomic="true">{{ announcement }}</div>
		</div>
	`,
};
