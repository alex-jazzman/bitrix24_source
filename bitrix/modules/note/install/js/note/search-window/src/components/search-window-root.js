import { Dom, Event, Loc } from 'main.core';
import { defineComponent } from 'ui.vue3';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { TextXs } from 'ui.system.typography.vue';

import { readPreviewPreference, writePreviewPreference } from '../utils/preview-preference';

import { ResultList } from './result-list';
import { PreviewPane } from './preview-pane';
import { FilterBar } from './filter-bar';
import { SortMenu } from './sort-menu';
import { SearchInput } from './search-input';

let nextId = 0;

// A bit longer than the slide of the filters row (search-window.css .note-search-window__filters-slide).
const FILTERS_SLIDE_FALLBACK = 200;

export const SearchWindowRoot = defineComponent({
	name: 'NoteSearchWindowRoot',
	components: { SearchInput, ResultList, PreviewPane, FilterBar, SortMenu, BIcon, TextXs },
	props: {
		model: { type: Object, required: true },
		menus: { type: Object, default: null },
		resolveItemUrl: { type: Function, default: null },
	},
	emits: ['open', 'close'],
	setup()
	{
		return { Loc, Outline };
	},
	data()
	{
		nextId++;

		return {
			listId: `note-search-window-results-${nextId}`,
			wide: window.matchMedia('(min-width: 1100px)').matches,
			previewEnabled: readPreviewPreference(),
			filtersSettled: Boolean(this.model.state.filtersRowOpen),
		};
	},
	computed: {
		state()
		{
			return this.model.state;
		},
		loadingSkeleton()
		{
			return this.state.overdue && ['loading', 'slow'].includes(this.state.status)
				&& this.state.items.length + this.state.collections.length === 0 && !this.state.emptyAnswer;
		},
		showPreview()
		{
			return this.wide && this.previewEnabled;
		},
		filtersId()
		{
			return `${this.listId}-filters`;
		},
		settingsCount()
		{
			return this.state.filtersRowOpen ? 0 : this.model.activeSettingsCount({ withSort: false });
		},
		filtersLabel()
		{
			return this.settingsCount > 0
				? Loc.getMessage('NOTE_SEARCH_WINDOW_FILTERS_COUNT_ARIA', { '#COUNT#': this.settingsCount })
				: Loc.getMessage('NOTE_SEARCH_WINDOW_FILTERS');
		},
		placeholder()
		{
			return this.state.filter.collectionId
				? Loc.getMessage('NOTE_SEARCH_WINDOW_PLACEHOLDER_COLLECTION', {
					'#COLLECTION_TITLE#': this.state.collectionTitle,
				})
				: Loc.getMessage('NOTE_SEARCH_WINDOW_PLACEHOLDER_ALL');
		},
		selectedItem()
		{
			return this.model.selected();
		},
		activeId()
		{
			return this.model.canOpen() ? `${this.listId}-${this.state.selectedIndex}` : null;
		},
		tooShort()
		{
			return this.state.status === 'tooShort';
		},
		// The heading and the sort belong to the rows on screen and change with them, when the answer comes.
		searchShown()
		{
			return this.state.mode === 'search';
		},
		// Nothing to show and nothing awaited: the message stands in the middle of the whole window, without the
		// heading, the sort and the preview.
		centered()
		{
			const empty = this.state.items.length + this.state.collections.length === 0;

			return empty && (['ready', 'error'].includes(this.state.status)
				|| (this.state.emptyAnswer && ['loading', 'slow'].includes(this.state.status)));
		},
		// The field tells the list is open only while it has options to choose by the arrows.
		expanded()
		{
			return this.state.status !== 'error' && this.state.items.length + this.state.collections.length > 0;
		},
	},
	watch: {
		showPreview()
		{
			this.syncPreviewWidth();
		},
		activeId()
		{
			this.syncInputAria();
		},
		expanded()
		{
			this.syncInputAria();
		},
	},
	mounted()
	{
		this.media = window.matchMedia('(min-width: 1100px)');
		this.onMediaChange = (event) => {
			this.wide = event.matches;
		};
		Event.bind(this.media, 'change', this.onMediaChange);
		this.syncInputAria();
		this.syncPreviewWidth();
		this.focusInput();
		// A search that came back is replaced by what is typed next.
		this.$refs.input.select();
	},
	beforeUnmount()
	{
		Event.unbind(this.media, 'change', this.onMediaChange);
		clearTimeout(this.settleTimer);
		this.menus?.collection.close();
		this.menus?.people.close();
	},
	methods: {
		syncPreviewWidth()
		{
			const container = this.$el.closest('.note-search-window-popup');
			if (!container)
			{
				return;
			}

			if (this.showPreview)
			{
				Dom.addClass(container, '--with-preview');
			}
			else
			{
				Dom.removeClass(container, '--with-preview');
			}
		},
		toggleFilters()
		{
			this.$refs.filters?.closeMenu(false);
			this.filtersSettled = false;
			this.model.toggleFiltersRow();
			clearTimeout(this.settleTimer);
			// Without motion there is no transitionend to wait for.
			this.settleTimer = setTimeout(this.settleFilters, FILTERS_SLIDE_FALLBACK);
		},
		// The menus of the filters drop below the row, so the row clips only while it slides.
		settleFilters()
		{
			clearTimeout(this.settleTimer);
			this.filtersSettled = this.state.filtersRowOpen;
		},
		togglePreview()
		{
			this.previewEnabled = !this.previewEnabled;
			writePreviewPreference(this.previewEnabled);
		},
		isFilterMenuOpen()
		{
			return Boolean(this.$refs.filters?.opened || this.$refs.sort?.opened);
		},
		closeFilterMenu()
		{
			if (this.$refs.sort?.opened)
			{
				this.$refs.sort.closeMenu();
			}

			if (this.$refs.filters?.opened)
			{
				this.$refs.filters.closeMenu();
			}
		},
		focusInput()
		{
			this.$refs.input.focus();
		},
		// The button pressed is removed by its own action: the focus goes to the field first, not to the body.
		focusInputAnd(action)
		{
			this.focusInput();
			action();
		},
		syncInputAria()
		{
			const input = this.$el.querySelector('input');
			input.setAttribute('role', 'combobox');
			input.setAttribute('aria-autocomplete', 'list');
			input.setAttribute('aria-expanded', String(this.expanded));
			input.setAttribute('aria-controls', this.listId);
			if (this.activeId)
			{
				input.setAttribute('aria-activedescendant', this.activeId);
			}
			else
			{
				input.removeAttribute('aria-activedescendant');
			}
		},
		handleKeydown(event)
		{
			if (event.defaultPrevented || event.isComposing)
			{
				return;
			}

			if (event.key === 'Tab')
			{
				this.cycleFocus(event);
			}

			if (event.target !== this.$el.querySelector('input'))
			{
				return;
			}

			if (event.key === 'ArrowDown' || event.key === 'ArrowUp')
			{
				event.preventDefault();
				this.model.moveSelection(event.key === 'ArrowDown' ? 1 : -1);
			}

			if (event.key === 'Backspace' && this.state.query === '' && this.state.filter.collectionId)
			{
				event.preventDefault();
				this.model.resetCollection();
			}

			if (event.key === 'Enter' && this.model.canOpen())
			{
				event.preventDefault();
				this.openSelected(event.ctrlKey || event.metaKey);
			}
		},
		cycleFocus(event)
		{
			const elements = [...this.$el.querySelectorAll('input, button, a[href], [tabindex="0"]')]
				.filter((element) => !element.disabled && element.tabIndex >= 0 && element.getClientRects().length > 0
					&& !element.closest('[inert]')
					// The folded filters row keeps its boxes and is hidden by visibility.
					&& getComputedStyle(element).visibility === 'visible');
			const index = elements.indexOf(document.activeElement);
			const next = (index + (event.shiftKey ? -1 : 1) + elements.length) % elements.length;
			event.preventDefault();
			elements[next]?.focus();
		},
		// Ctrl/Cmd+Enter opens the row in a new tab as Ctrl/Cmd+click does, and the window stays.
		openSelected(inNewTab)
		{
			if (!inNewTab)
			{
				this.$emit('open', this.selectedItem);

				return;
			}

			const url = this.selectedItem && this.resolveItemUrl ? this.resolveItemUrl(this.selectedItem) : '';
			if (url)
			{
				window.open(url, '_blank', 'noopener');
			}
		},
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
	`,
});
