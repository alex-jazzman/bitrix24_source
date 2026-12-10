import { Event, Extension, Loc, Text, Type } from 'main.core';
import { markRaw } from 'ui.vue3';

import { EventType } from 'im.v2.const';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { EmojiSearchService } from 'im.v2.lib.emoji-search';
import { SmileManager } from 'im.v2.lib.smile-manager';

import { GridFocusZone } from '../../helpers/grid-focus';
import { emoji } from './const/emoji';
import { EmojiSearchInput } from './components/emoji-search-input';
import { EmojiSearchResults } from './components/emoji-search-results';
import { normalizeRecentEmoji } from './helpers/helpers';

import './css/tab-emoji.css';

import type { JsonObject } from 'main.core';
import type { EventEmitter } from 'main.core.events';

const CELL_SELECTOR = '.bx-im-emoji-content__box_category-emoji';
const SECTION_SELECTOR = '.bx-im-emoji-content__box_category';
// The popup lays its button panel over the bottom of the grid instead of shrinking it, so the visible
// area of the scrollport is shorter than its box. The grid engine is shared with surfaces that have no
// such panel, so the pair is handed to it rather than known by it.
const BOTTOM_OVERLAY = {
	within: '.bx-im-emote-popup__container',
	selector: '.bx-im-emote-popup__buttons-container',
};
// Fixed grid width: exactly eight cells per row, whatever the popup width (analogous to the four of
// the sticker grid). The cells of the frequently-used block and of every category are chunked into
// real role="row" rows of this size, the last row of each section as short as its remainder.
const COLUMNS = 8;
// States the index never leaves on its own: the asset failed, and this panel gets no search input.
// `retryable` is one of them here - the retry happens on the next `ensureReady`, that is on the next
// opening of the panel, not within this one.
const SEARCH_UNAVAILABLE_STATES = new Set(['retryable', 'degraded']);
// A one letter query matches hundreds of names - "с" alone matches 550 of 1188 emoji. Rendering all
// of them is a thousand nodes with ids and aria attributes, rebuilt on every keystroke, and no one
// scrolls that far: the ranking already puts exact and prefix matches first. The rest stay reachable
// by typing one more letter, and the counter says how many were found in total.
const MAX_VISIBLE_RESULTS = 100;

// @vue/component
export const TabEmoji = {
	name: 'TabEmoji',
	components: { EmojiSearchInput, EmojiSearchResults },
	props: {
		dialogId: {
			type: String,
			required: true,
		},
		autofocusSearch: {
			type: Boolean,
			default: false,
		},
		opener: {
			type: Object,
			default: null,
		},
	},
	emits: ['searchFocusOwner', 'ownFocusMove'],
	data(): JsonObject
	{
		return {
			excludedEmoji: new Set(),
			recentEmoji: new Set(),
			recentEmojiNeedsResave: false,
			searchEnabled: false,
			searchState: 'idle',
			query: '',
			activeResultIndex: -1,
			didAutofocusSearch: false,
		};
	},
	computed: {
		Loc: () => Loc,
		listAriaLabel(): string
		{
			return Loc.getMessage('IM_TEXTAREA_EMOJI_LIST_ARIA');
		},
		categoryTitles(): {[key: string]: string}
		{
			const categoryTitles = emoji.reduce((acc, category) => {
				const prefix = 'IM_TEXTAREA_EMOJI_CATEGORY_';
				const title = Loc.getMessage(`${prefix}${category.code}`);

				return { ...acc, [category.code]: title };
			}, {});
			categoryTitles[this.frequentlyUsedLoc] = Loc.getMessage(this.frequentlyUsedLoc);

			return categoryTitles;
		},
		visibleEmoji(): Array<JsonObject>
		{
			return this.emoji.map((category) => {
				return {
					...category,
					emoji: category.emoji.filter((element) => !this.excludedEmoji.has(element.symbol)),
				};
			});
		},
		visibleRecentEmoji(): Array<string>
		{
			const visibleEmoji = [...this.recentEmoji]
				.filter((symbol) => !this.excludedEmoji.has(symbol))
			;

			return visibleEmoji.slice(0, this.maxRecentEmoji);
		},
		// Real rows of the grid: the cells of the frequently-used block chunked into role="row" rows of
		// eight, the last one as short as the remainder. The engine reads these rows; the column count
		// only sizes the chunk, the navigation itself is column-agnostic.
		recentRows(): Array<Array<string>>
		{
			const rows = [];
			for (let index = 0; index < this.visibleRecentEmoji.length; index += COLUMNS)
			{
				rows.push(this.visibleRecentEmoji.slice(index, index + COLUMNS));
			}

			return rows;
		},
		// The catalog carrying, per category, its cells chunked into rows of eight. A hidden category
		// keeps its place in the list but stays out of the grid: the template gives it neither a rowgroup
		// nor any row (an empty group with a dangling label is worse for a screen reader than none).
		catalogRows(): Array<JsonObject>
		{
			return this.visibleEmoji.map((category) => {
				const rows = [];
				for (let index = 0; index < category.emoji.length; index += COLUMNS)
				{
					rows.push(category.emoji.slice(index, index + COLUMNS));
				}

				return { ...category, rows };
			});
		},
		// Excluded categories must match SEARCH_EXCLUDED_CATEGORIES in im/dev/emoji-search/lib.mjs:
		// the generator counts the same positions into catalogDigest, and a mismatch makes the
		// client reject the whole dataset. The CI job emoji-search-catalog-digest guards the pair.
		searchCatalog(): Array<JsonObject>
		{
			return this.visibleEmoji
				.filter((category) => category.code !== 'FLAGS' && (category.showForWindows ?? true))
				.flatMap((category) => category.emoji)
			;
		},
		searchResponse(): { effective: boolean, results: Array<JsonObject> }
		{
			if (this.searchState !== 'ready')
			{
				return { effective: false, results: [] };
			}

			return this.getSearchService().search(this.query);
		},
		searchResults(): Array<JsonObject>
		{
			return this.searchResponse.results.slice(0, MAX_VISIBLE_RESULTS);
		},
		totalResultCount(): number
		{
			return this.searchResponse.results.length;
		},
		isSearchMode(): boolean
		{
			return this.searchResponse.effective;
		},
		// The field is on screen from the mounting of the panel, index or no index: it is the one place
		// the initial focus of a keyboard open belongs in, and a field that appears only on `ready` would
		// leave the popup with nowhere to put that focus for as long as the asset takes to arrive.
		isSearchInputVisible(): boolean
		{
			return this.searchEnabled && !SEARCH_UNAVAILABLE_STATES.has(this.searchState);
		},
		// `readonly` and not `disabled`: a disabled field takes no focus, which is the very gap this
		// exists to close. Typing is impossible until the index arrives, focus is not.
		isSearchLoading(): boolean
		{
			return this.searchState !== 'ready';
		},
		searchEmptyText(): string
		{
			return Loc.getMessage('IM_TEXTAREA_EMOJI_SEARCH_EMPTY');
		},
		resultsId(): string
		{
			return `bx-im-emoji-search-results-${this.dialogId.replaceAll(/[^a-z0-9_-]/giu, '-')}`;
		},
		activeDescendant(): string
		{
			return this.activeResultIndex >= 0 && this.searchResults[this.activeResultIndex]
				? `${this.resultsId}-option-${this.activeResultIndex}`
				: ''
			;
		},
		resultCountText(): string
		{
			if (!this.isSearchMode)
			{
				return '';
			}

			if (this.totalResultCount > this.searchResults.length)
			{
				return Loc.getMessage('IM_TEXTAREA_EMOJI_SEARCH_RESULT_COUNT_LIMITED', {
					'#TOTAL#': this.totalResultCount,
					'#COUNT#': this.searchResults.length,
				});
			}

			return Loc.getMessage('IM_TEXTAREA_EMOJI_SEARCH_RESULT_COUNT', {
				'#COUNT#': this.searchResults.length,
			});
		},
		/**
		 * One announcement per search, from a region that is in the document before its text changes.
		 * The region lives here and not with the results: a live region inserted with its text ready is
		 * not read by every screen reader, and the results themselves come and go with every search
		 * session - entering search mounts them, clearing the query takes them away again.
		 *
		 * The visible empty state keeps its place on screen but stays out of the accessibility tree
		 * (`aria-hidden`) - this region has already said the same thing.
		 */
		announcement(): string
		{
			if (!this.isSearchMode)
			{
				return '';
			}

			return this.searchResults.length > 0 ? this.resultCountText : this.searchEmptyText;
		},
	},
	watch: {
		// The grid is the `v-else` of the results, so every crossing of the search boundary swaps the
		// container: leaving search mounts a brand new one, and the zone built in `mounted` still holds
		// the old node - no roving cell, no arrows, and nothing for the popup entry to find. Entering
		// search detaches that node while the zone is still bound to it.
		isSearchMode(searching: boolean): void
		{
			this.destroyGridFocusZone();
			if (searching)
			{
				return;
			}

			// The new container exists only after the re-render; the roving cell then lands on the first
			// cell, the default of the primitive.
			void this.$nextTick(() => {
				this.initGridFocusZone();
			});
		},
	},
	created()
	{
		this.gridFocusZone = null;
		this.categoryTitleIdPrefix = `bx-im-emoji-category-${Text.getRandom(8)}`;
		this.pendingEscapeKeyupHandler = null;
		this.searchFocusClaimed = false;
		this.searchFocusHandedOver = false;

		const settings = Extension.getSettings('im.v2.component.textarea');
		const excludedEmoji = settings.get('emojiPickerExcluded');
		if (Type.isArray(excludedEmoji) && excludedEmoji.every((symbol) => Type.isString(symbol)))
		{
			this.excludedEmoji = new Set(excludedEmoji);
		}

		const smileManager = SmileManager.getInstance();
		if (!smileManager.recentEmoji)
		{
			return;
		}

		this.emojiSetTitle = 'emoji';
		this.emoji = emoji;
		const { recentEmoji, changed } = normalizeRecentEmoji(smileManager.recentEmoji);
		this.recentEmoji = recentEmoji;
		this.recentEmojiNeedsResave = changed;
		this.maxRecentEmoji = 18;
		this.frequentlyUsedLoc = 'IM_TEXTAREA_EMOJI_CATEGORY_FREQUENTLY';
	},
	mounted()
	{
		this.initGridFocusZone();

		this.searchEnabled = FeatureManager.isFeatureAvailable(Feature.isEmojiSearchAvailable);
		if (!this.searchEnabled)
		{
			return;
		}

		this.claimSearchFocus();
		this.unsubscribeFromSearch = this.getSearchService().subscribe(({ state }) => {
			this.searchState = state;
			if (SEARCH_UNAVAILABLE_STATES.has(state))
			{
				this.releaseSearchFocus();
			}
		});
		void this.getSearchService().ensureReady(this.searchCatalog);
		// The field the focus goes to is rendered by this very mounting, so the move waits for the next
		// tick and not for the index: a panel opened from the keyboard holds focus from its first frame,
		// whatever state the asset is in.
		this.focusSearchAfterKeyboardOpen();
	},
	beforeUnmount()
	{
		this.releasePendingEscapeKeyup();
		this.unsubscribeFromSearch?.();
		this.query = '';
		this.destroyGridFocusZone();

		const smileManager = SmileManager.getInstance();
		const hasNewEmoji = this.recentEmoji.size > smileManager.recentEmoji.size;

		if (this.recentEmojiNeedsResave || hasNewEmoji)
		{
			smileManager.updateRecentEmoji(new Set(this.recentEmoji));
		}
	},
	methods: {
		initGridFocusZone(): void
		{
			const container = this.$refs.grid;
			// A second zone over a live container would double every arrow move; the ref is null while the
			// results are shown and after unmount, so a deferred call finds nothing to bind to.
			if (!container || this.gridFocusZone !== null)
			{
				return;
			}

			// The zone object holds DOM nodes and must stay out of reactive state.
			this.gridFocusZone = markRaw(new GridFocusZone(container, CELL_SELECTOR, {
				sectionSelector: SECTION_SELECTOR,
				bottomOverlay: BOTTOM_OVERLAY,
			}));
			this.gridFocusZone.activate();
		},
		destroyGridFocusZone(): void
		{
			this.gridFocusZone?.deactivate();
			this.gridFocusZone = null;
		},
		isCategoryVisible(category: JsonObject): boolean
		{
			return category.showForWindows ?? true;
		},
		getCategoryTitleId(categoryCode: string): string
		{
			return `${this.categoryTitleIdPrefix}-${categoryCode}`;
		},
		getSearchService(): EmojiSearchService
		{
			return EmojiSearchService.getInstance();
		},
		clearSearch(): void
		{
			this.query = '';
			this.activeResultIndex = -1;
			this.$nextTick(() => this.$refs.searchInput?.focus());
		},
		// The initial focus of a keyboard open belongs to the search input, so the selector is told to
		// stand down before it starts waiting for a grid cell. Told once and up front, the outcome no
		// longer depends on whether the index arrives before or after that wait.
		claimSearchFocus(): void
		{
			if (!this.autofocusSearch || this.searchFocusClaimed)
			{
				return;
			}

			this.searchFocusClaimed = true;
			this.$emit('searchFocusOwner', true);
		},
		// The asset is not coming, so there will be no input to focus: the grid entry of the selector
		// takes the initial focus back, and this panel never claims it again.
		releaseSearchFocus(): void
		{
			if (!this.searchFocusClaimed)
			{
				return;
			}

			this.searchFocusClaimed = false;
			this.searchFocusHandedOver = true;
			this.$emit('searchFocusOwner', false);
		},
		focusSearchAfterKeyboardOpen(): void
		{
			if (!this.autofocusSearch || this.didAutofocusSearch || this.searchFocusHandedOver)
			{
				return;
			}

			this.$nextTick(() => {
				if (!this.autofocusSearch || this.didAutofocusSearch || this.searchFocusHandedOver)
				{
					return;
				}

				const activeElement = document.activeElement;
				// `opener` is the container the popup is bound to, not the trigger inside it: after a
				// keyboard open focus stands on that button, so the context is a subtree and not one node.
				const focusStayedInOpeningContext = this.opener?.contains(activeElement) === true
					|| this.$refs.container?.contains(activeElement)
				;
				if (!focusStayedInOpeningContext)
				{
					return;
				}

				this.didAutofocusSearch = true;
				// Our own move, not the user going elsewhere: without the mark the popup would read the
				// focusin it raises as a reason to cancel the very autofocus it belongs to.
				this.$emit('ownFocusMove');
				this.$refs.searchInput?.focus();
			});
		},
		onQueryUpdate(query: string): void
		{
			const activeKey = this.searchResults[this.activeResultIndex]?.key;
			this.query = query;
			const previousIndex = this.searchResults.findIndex((result) => result.key === activeKey);
			this.activeResultIndex = previousIndex >= 0 ? previousIndex : (this.searchResults.length > 0 ? 0 : -1);
		},
		onSearchResultSelect(result: JsonObject): void
		{
			this.onEmojiClick(result.symbol);
			this.returnFocusToSearch();
		},
		// The insert hands focus to the message field (im.v2.lib.textarea does it inside the handler of
		// the event, synchronously), so the query the next keystroke belongs to would end up in the
		// draft. The field takes focus back after that move, not before it.
		returnFocusToSearch(): void
		{
			void this.$nextTick(() => {
				// Our own move: without the mark the popup reads the focusin it raises as the user
				// leaving and cancels the autofocus of the panel.
				this.$emit('ownFocusMove');
				this.$refs.searchInput?.focus();
			});
		},
		onSearchKeydown(event: KeyboardEvent): void
		{
			if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey)
			{
				return;
			}
			if (event.key === 'Escape')
			{
				if (!this.query)
				{
					return;
				}

				event.preventDefault();
				event.stopPropagation();
				this.clearSearch();
				this.consumeNextEscapeKeyup();

				return;
			}

			const lastIndex = this.searchResults.length - 1;
			const handlers = {
				ArrowDown: () => {
					this.activeResultIndex = Math.min(this.activeResultIndex + 1, lastIndex);
				},
				ArrowUp: () => {
					this.activeResultIndex = this.activeResultIndex < 0
						? lastIndex
						: Math.max(this.activeResultIndex - 1, 0)
					;
				},
				Enter: () => {
					const result = this.searchResults[this.activeResultIndex];
					if (result)
					{
						this.onSearchResultSelect(result);
					}
				},
			};
			if (!handlers[event.key])
			{
				return;
			}

			event.preventDefault();
			handlers[event.key]();
			this.$nextTick(() => {
				document.getElementById(this.activeDescendant)?.scrollIntoView({ block: 'nearest' });
			});
		},
		consumeNextEscapeKeyup(): void
		{
			if (this.pendingEscapeKeyupHandler)
			{
				return;
			}

			// MessengerPopup closes on the document keyup, so the keyup of the Escape the search
			// has just consumed is stopped at window capture: without it, clearing the query
			// would close the panel as well.
			this.pendingEscapeKeyupHandler = (event: KeyboardEvent) => {
				if (event.key !== 'Escape')
				{
					return;
				}

				event.stopPropagation();
				this.releasePendingEscapeKeyup();
			};
			Event.bind(window, 'keyup', this.pendingEscapeKeyupHandler, true);
			Event.bind(window, 'blur', this.releasePendingEscapeKeyup);
		},
		releasePendingEscapeKeyup(): void
		{
			if (!this.pendingEscapeKeyupHandler)
			{
				return;
			}

			Event.unbind(window, 'keyup', this.pendingEscapeKeyupHandler, true);
			Event.unbind(window, 'blur', this.releasePendingEscapeKeyup);
			this.pendingEscapeKeyupHandler = null;
		},
		insertInTextarea(emojiText: string)
		{
			this.getEmitter().emit(EventType.textarea.insertText, {
				text: emojiText,
				dialogId: this.dialogId,
			});
		},
		onRecentEmojiClick(emojiText: string)
		{
			this.insertInTextarea(emojiText);
		},
		onEmojiClick(emojiText: string)
		{
			this.insertInTextarea(emojiText);
			this.addEmojiToRecent(emojiText);
		},
		onRecentEmojiKeydown(event: KeyboardEvent, emojiText: string)
		{
			this.onRecentEmojiClick(emojiText);
			this.keepFocusOnCell(event.currentTarget);
		},
		onEmojiKeydown(event: KeyboardEvent, emojiText: string)
		{
			this.onEmojiClick(emojiText);
			this.keepFocusOnCell(event.currentTarget);
		},
		keepFocusOnCell(cell: HTMLElement)
		{
			// The insert focuses the field itself (im.v2.lib.textarea), which would drop focus out of
			// the grid on the very first Enter. Mouse insertion keeps its old behavior.
			cell.focus({ preventScroll: true });
		},
		addEmojiToRecent(symbol: string)
		{
			if (this.recentEmoji.size >= this.maxRecentEmoji)
			{
				return;
			}

			this.recentEmoji.add(symbol);
		},
		getEmitter(): EventEmitter
		{
			return this.$Bitrix.eventEmitter;
		},
	},
	template: `
		<div ref="container" class="bx-im-emoji-content__scope">
			<EmojiSearchInput
				v-if="isSearchInputVisible"
				ref="searchInput"
				:modelValue="query"
				:resultsId="resultsId"
				:resultsRendered="isSearchMode"
				:activeDescendant="activeDescendant"
				:expanded="isSearchMode && searchResults.length > 0"
				:loading="isSearchLoading"
				:placeholder="Loc.getMessage('IM_TEXTAREA_EMOJI_SEARCH_PLACEHOLDER')"
				:clearLabel="Loc.getMessage('IM_TEXTAREA_EMOJI_SEARCH_CLEAR')"
				@update:modelValue="onQueryUpdate"
				@clear="clearSearch"
				@keydown="onSearchKeydown"
			/>
			<div
				class="bx-im-textarea__sr-only"
				role="status"
				aria-live="polite"
				aria-atomic="true"
			>{{announcement}}</div>
			<EmojiSearchResults
				v-if="searchState === 'ready' && isSearchMode"
				:results="searchResults"
				:resultsId="resultsId"
				:activeIndex="activeResultIndex"
				:emptyText="searchEmptyText"
				@activate="activeResultIndex = $event"
				@select="onSearchResultSelect"
			/>
			<div
				v-else
				ref="grid"
				class="bx-im-emoji-content__box"
				role="grid"
				:aria-label="listAriaLabel"
				data-testid="im-textarea-emoji-grid"
			>
				<div
					v-if="visibleRecentEmoji.length > 0"
					class="bx-im-emoji-content__box_category"
					role="rowgroup"
					:aria-labelledby="getCategoryTitleId(frequentlyUsedLoc)"
					key="frequently-used"
				>
					<div class="bx-im-emoji-content__box_category-header" role="row">
						<p
							class="bx-im-emoji-content__box_category-title"
							role="rowheader"
							:id="getCategoryTitleId(frequentlyUsedLoc)"
						>
							{{categoryTitles[frequentlyUsedLoc]}}
						</p>
					</div>
					<div
						v-for="(row, rowIndex) in recentRows"
						:key="rowIndex"
						class="bx-im-emoji-content__box_category-row"
						role="row"
					>
						<span
							v-for="symbol in row"
							class="bx-im-emoji-content__box_category-emoji --focus-visible"
							role="gridcell"
							tabindex="-1"
							:key="'recent-'+ symbol"
							@click="onRecentEmojiClick(symbol)"
							@keydown.enter.prevent="onRecentEmojiKeydown($event, symbol)"
							@keydown.space.prevent="onRecentEmojiKeydown($event, symbol)"
						>
							{{symbol}}
						</span>
					</div>
				</div>
				<div
					v-for="category in catalogRows"
					:key="category.id"
					class="bx-im-emoji-content__box_category"
					:role="isCategoryVisible(category) ? 'rowgroup' : null"
					:aria-labelledby="isCategoryVisible(category) ? getCategoryTitleId(category.code) : null"
				>
					<template v-if="isCategoryVisible(category)">
						<div class="bx-im-emoji-content__box_category-header" role="row">
							<p
								class="bx-im-emoji-content__box_category-title"
								role="rowheader"
								:id="getCategoryTitleId(category.code)"
							>
								{{categoryTitles[category.code]}}
							</p>
						</div>
						<div
							v-for="(row, rowIndex) in category.rows"
							:key="rowIndex"
							class="bx-im-emoji-content__box_category-row"
							role="row"
						>
							<span
								v-for="element in row"
								:key="element.symbol"
								class="bx-im-emoji-content__box_category-emoji --focus-visible"
								role="gridcell"
								tabindex="-1"
								@click="onEmojiClick(element.symbol)"
								@keydown.enter.prevent="onEmojiKeydown($event, element.symbol)"
								@keydown.space.prevent="onEmojiKeydown($event, element.symbol)"
							>
								{{element.symbol}}
							</span>
						</div>
					</template>
				</div>
			</div>
		</div>
	`,
};
