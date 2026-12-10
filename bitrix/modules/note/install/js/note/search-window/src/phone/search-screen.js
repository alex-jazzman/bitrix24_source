import { Event, Loc } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';

import { SearchInput } from '../components/search-input';

import { ResultList } from '../components/result-list';
import { FilterSourceService } from '../services/filter-source-service';
import { createFilterMenu } from '../feature/filter-menu/filter-menu';
import { canOpenRows } from '../model/search-window-model';
import { searchScreenStore } from './search-screen-store';
import { PhoneResultRow } from './phone-result-row';
import { FilterSheet } from './filter-sheet';
import { NoteNativeFilters } from './native-filters';
import '../styles/search-screen.css';

export const NoteSearchScreen = {
	name: 'NoteSearchScreen',
	components: { BIcon, SearchInput, ResultList, FilterSheet },
	props: {
		query: { type: String, default: '' },
		resolveItemUrl: { type: Function, default: null },
		// The sheet of the filters drawn by the app when the shell can; the sheet of the page otherwise.
		nativeFilters: { type: Object, default: () => NoteNativeFilters },
	},
	emits: ['open-document', 'open-collection'],
	setup()
	{
		return { Loc, Outline, PhoneResultRow };
	},
	data()
	{
		return {
			model: searchScreenStore.model(),
			sheetOpen: false,
			needsFocus: true,
			keyboardInset: 0,
			people: createFilterMenu({
				kind: 'people',
				source: new FilterSourceService(),
				currentUserId: Number(Loc.getMessage('USER_ID')) || 0,
				withAnyone: false,
			}),
		};
	},
	computed: {
		state()
		{
			return this.model.state;
		},
		count()
		{
			return this.model.activeSettingsCount();
		},
		filtersLabel()
		{
			return this.count > 0
				? Loc.getMessage('NOTE_SEARCH_SCREEN_FILTERS_COUNT_ARIA', { '#COUNT#': this.count })
				: Loc.getMessage('NOTE_SEARCH_SCREEN_FILTERS_ARIA');
		},
	},
	watch: {
		query(value)
		{
			if (value !== this.state.query)
			{
				this.model.setQuery(value);
			}
		},
	},
	mounted()
	{
		if (this.state.status === 'idle')
		{
			this.model.open({ query: this.query });
		}
		this.focusInput();
		this.$refs.search.select();
		this.onViewport = () => this.followViewport();
		if (window.visualViewport)
		{
			Event.bind(window.visualViewport, 'resize', this.onViewport);
			Event.bind(window.visualViewport, 'scroll', this.onViewport);
			this.followViewport();
		}
	},
	beforeUnmount()
	{
		this.people.close();
		if (window.visualViewport)
		{
			Event.unbind(window.visualViewport, 'resize', this.onViewport);
			Event.unbind(window.visualViewport, 'scroll', this.onViewport);
		}
	},
	methods: {
		// What the keyboard covers of the bottom of the screen, so that a message stands in the middle of the rest.
		followViewport()
		{
			const viewport = window.visualViewport;
			const layoutHeight = document.documentElement.clientHeight;
			this.keyboardInset = viewport
				? Math.max(0, Math.round(layoutHeight - viewport.offsetTop - viewport.height))
				: 0;
		},
		focusInput()
		{
			this.$refs.search?.focus({ preventScroll: true });
			this.needsFocus = !this.$refs.search?.hasFocus();
		},
		firstTouch()
		{
			if (this.needsFocus)
			{
				this.focusInput();
			}
		},
		onQuery(query)
		{
			if (query !== this.state.query)
			{
				this.model.setQuery(query);
			}
		},
		onScroll(event)
		{
			// The scroll hides the keyboard of the field; a row reached by Tab scrolls the list itself and keeps
			// its focus.
			if (this.$refs.search?.hasFocus())
			{
				this.blurInput();
			}
		},
		onKeydown(event)
		{
			// The keydown comes up from the whole field: the clear button keeps its own Enter.
			if (event.key === 'Enter' && !event.isComposing && event.target.tagName === 'INPUT')
			{
				event.preventDefault();
				this.blurInput();
			}
		},
		blurInput()
		{
			this.needsFocus = false;
			this.$el.focus({ preventScroll: true });
		},
		open(item)
		{
			if (canOpenRows(this.state.status))
			{
				this.model.remember();
				this.blurInput();
				this.$emit(item.type === 'collection' ? 'open-collection' : 'open-document', item);
			}
		},
		openFilters()
		{
			this.blurInput();
			if (this.nativeFilters.isAvailable())
			{
				this.nativeFilters.open(this.model);

				return;
			}

			this.sheetOpen = true;
		},
		// The button pressed is removed by its own action: the focus stays on the screen, not on the body, and
		// the keyboard does not rise by itself.
		blurAnd(action)
		{
			this.blurInput();
			action();
		},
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
	`,
};
