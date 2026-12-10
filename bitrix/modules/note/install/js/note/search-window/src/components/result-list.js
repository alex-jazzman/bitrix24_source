import { Loc } from 'main.core';
import { TextXs, TextSm } from 'ui.system.typography.vue';
import { defineComponent } from 'ui.vue3';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';

import { Loader } from 'note.ui.loader';

import { groupRecent } from '../model/recent-groups';
import { canOpenRows } from '../model/search-window-model';
import { LoadingSkeleton } from './loading-skeleton';
import { ResultRow } from './result-row';
import { SearchState, stateMessage } from './search-state';

export const ResultList = defineComponent({
	name: 'NoteSearchWindowResultList',
	components: { ResultRow, SearchState, TextXs, TextSm, LoadingSkeleton, UiButton, Loader },
	props: {
		state: { type: Object, required: true },
		listId: { type: String, default: 'note-search-window-results' },
		showPreview: { type: Boolean, default: false },
		rowComponent: { type: Object, default: () => ResultRow },
		resolveItemUrl: { type: Function, default: null },
	},
	emits: ['select', 'open', 'load-more', 'retry', 'reset-filters', 'reset-collection', 'scroll-top'],
	setup()
	{
		return { Loc, AirButtonStyle, ButtonSize };
	},
	computed: {
		rows()
		{
			return [...this.state.collections, ...this.state.items];
		},
		// The place and the address of every row, counted once per change of the rows, not per row on every render.
		rowMeta()
		{
			return new Map(this.rows.map((item, index) => [
				item, { index, href: this.resolveItemUrl ? this.resolveItemUrl(item) : null },
			]));
		},
		// While nothing opens (an error, no search yet) the rows are out of Tab and are told to be disabled.
		openable()
		{
			return canOpenRows(this.state.status);
		},
		busy()
		{
			return ['loading', 'slow'].includes(this.state.status);
		},
		loadingMore()
		{
			return this.state.status === 'ready' && this.state.moreStatus === 'loading';
		},
		skeleton()
		{
			return this.busy && this.state.overdue && this.rows.length === 0 && !this.state.emptyAnswer;
		},
		stale()
		{
			return this.busy && this.state.overdue && (this.rows.length > 0 || this.state.emptyAnswer);
		},
		// What the live region tells: kept mounted, so a screen reader hears the end of a search as well as its start.
		liveText()
		{
			if (this.busy)
			{
				return Loc.getMessage('NOTE_SEARCH_WINDOW_LOADING_ARIA');
			}

			if (this.state.moreStatus === 'error')
			{
				return Loc.getMessage('NOTE_SEARCH_WINDOW_MORE_ERROR');
			}

			if (this.emptyState || this.quietError || this.state.status === 'tooShort')
			{
				return stateMessage(this.state);
			}

			return this.state.status === 'ready'
				? Loc.getMessage('NOTE_SEARCH_WINDOW_SHOWN_ARIA', { '#COUNT#': this.rows.length })
				: ''
			;
		},
		// Rows already on screen stay after a failed search: the error is then a quiet line above them.
		emptyState()
		{
			return !this.skeleton && (!this.busy || this.state.emptyAnswer) && this.state.status !== 'tooShort'
				&& this.rows.length === 0;
		},
		quietError()
		{
			return this.state.status === 'error' && this.rows.length > 0;
		},
		// Recent documents are grouped by the day they were opened, whatever sort waits for a query.
		groups()
		{
			if (this.state.mode !== 'recent')
			{
				return [{ key: 'all', title: '', items: this.rows }];
			}

			return Object.entries(groupRecent(this.state.items)).map(([key, items]) => ({
				key, items, title: Loc.getMessage(`NOTE_SEARCH_WINDOW_RECENT_${key.toUpperCase()}`),
			})).filter((group) => group.items.length > 0);
		},
	},
	watch: {
		rows()
		{
			this.$nextTick(this.observeLast);
		},
		'state.status': function(status, previous) {
			this.$nextTick(() => {
				// A new first page starts at the top: the selected row may be the first one before and after it.
				if (status === 'ready' && previous !== 'ready')
				{
					this.$el.scrollTop = 0;
				}
				this.observeLast();
			});
		},
		'state.moreStatus': function() {
			this.$nextTick(this.observeLast);
		},
		'state.selectedIndex': function() {
			this.$nextTick(() => {
				this.$el.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
			});
		},
	},
	mounted()
	{
		this.observer = new IntersectionObserver((entries) => {
			if (entries.some((entry) => entry.isIntersecting) && this.canLoadMore())
			{
				this.$emit('load-more');
			}
		}, { root: this.$el });
		this.observeLast();
		// A search that came back stands where it was left.
		this.$el.scrollTop = this.state.scrollTop ?? 0;
	},
	beforeUnmount()
	{
		this.observer.disconnect();
	},
	methods: {
		indexOf(item)
		{
			return this.rowMeta.get(item)?.index ?? -1;
		},
		select(item)
		{
			const index = this.indexOf(item);
			if (index !== this.state.selectedIndex)
			{
				this.$emit('select', index);
			}
		},
		canLoadMore()
		{
			return this.state.status === 'ready' && this.state.moreStatus === 'idle' && this.state.nextCursor;
		},
		observeLast()
		{
			this.observer.disconnect();
			const options = this.$el.querySelectorAll('[role="option"]');
			if (options.length > 0 && this.canLoadMore())
			{
				this.observer.observe(options[options.length - 1]);
			}
		},
		open(item)
		{
			if (this.openable)
			{
				this.$emit('open', item);
			}
		},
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
	`,
});
