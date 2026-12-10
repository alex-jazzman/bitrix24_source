/* global $Values */
import { EventEmitter } from 'main.core.events';
import { LiveAnnouncer } from 'ui.a11y';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { TextSm, TextXs } from 'ui.system.typography.vue';

import { EventType } from 'im.v2.const';
import { EscEventAction } from 'im.v2.lib.esc-manager';
import { Parser } from 'im.v2.lib.parser';

import { type PinEntry } from '../../../helpers/pin-sequence';
import { PinnedMessage } from '../pinned-message';
import { PinFilter, matchesFilter } from './filter';

import './css/list.css';

import type { JsonObject } from 'main.core';
import type { ImModelMessage } from 'im.v2.model';

// The button of the reset is rendered by vanilla code after mount, so attributes put on the
// component never reach it - the dataset prop is the way in.
const RESET_BUTTON_DATASET = { testid: 'im-pinned-search-reset' };
const SEARCH_ANNOUNCE_DELAY = 700;

// The length of the move of the cells in list.css. The move is held by the clock and not by
// `transitionend`: under a reduced motion there is no transition, so the event never comes.
const MOVE_TRANSITION_DURATION = 260;

// The list draws a window of the sequence and adds to it as the body is scrolled. A chat that
// collected its pins before the server ceiling may hold thousands of them, and a cell carries an
// avatar and a parsed text: mounting the whole collection on opening costs far more than the screen
// ever shows. The window is counted in records and not in pixels, so a cell of any height is served.
const RENDER_WINDOW_SIZE = 60;
// How close to the end of the drawn part the scroll has to come for the next window to be added.
const RENDER_AHEAD_PX = 600;
// Records that appear or leave in one update above this count are drawn without the folding
// animation: each folding cell changes the geometry of the list on every frame of its 260ms, the
// cells beyond the viewport are laid out again with them, and a query typed at speed swaps hundreds
// of records at once.
const BULK_CHANGE_THRESHOLD = 20;

const SCROLL_ENTER_THRESHOLD = 24;
// How much shorter the header gets once folded. The header is not folded if the room left to scroll
// after that would be no more than the threshold - the fold and the unfold would chase each other.
const HEADER_COMPACT_GAIN = 32;

// @vue/component
export const PinnedList = {
	name: 'PinnedList',
	components:
	{
		PinnedMessage,
		TextSm,
		TextXs,
		UiButton,
	},
	props:
	{
		// Comes ready from the owner of the panel: the list never merges the two sets on its own.
		sequence: {
			type: Array,
			required: true,
		},
		commonPins: {
			type: Array,
			required: true,
		},
		personalPins: {
			type: Array,
			required: true,
		},
		showCommonUnpinIcon: {
			type: Boolean,
			required: true,
		},
		showPersonalUnpinIcon: {
			type: Boolean,
			required: true,
		},
		listId: {
			type: String,
			required: true,
		},
		searchQuery: {
			type: String,
			required: true,
		},
		filter: {
			type: String,
			required: true,
		},
		isSearchOpened: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['entryClick', 'entryUnpin', 'close', 'update:searchQuery', 'update:isScrolled'],
	data(): JsonObject
	{
		return {
			isEdgeOn: false,
			// Kept here so the owner is told about a change and not about every pixel of the scroll.
			isCompact: false,
			// How many records of the visible sequence are drawn right now.
			renderLimit: RENDER_WINDOW_SIZE,
		};
	},
	computed:
	{
		AirButtonStyle: () => AirButtonStyle,
		ButtonSize: () => ButtonSize,
		RESET_BUTTON_DATASET: () => RESET_BUTTON_DATASET,
		preparedQuery(): string
		{
			return this.searchQuery.trim().toLowerCase();
		},
		// Looked up once per set of marks and not once per render.
		messageById(): Map<number, ImModelMessage>
		{
			const index = new Map();

			[...this.commonPins, ...this.personalPins].forEach((message: ImModelMessage) => {
				index.set(message.id, message);
			});

			return index;
		},
		// While the search is open the chips are off the screen, so the slice is 'All': an invisible
		// choice must not cut the results. The chosen chip is kept and comes back with the row.
		effectiveFilter(): string
		{
			return this.isSearchOpened ? PinFilter.all : this.filter;
		},
		filteredSequence(): PinEntry[]
		{
			return this.sequence.filter((entry: PinEntry) => matchesFilter(entry, this.effectiveFilter));
		},
		// A query is answered from the whole chronology and not from the slice (see `effectiveFilter`).
		visibleSequence(): PinEntry[]
		{
			if (this.preparedQuery.length === 0)
			{
				return this.filteredSequence;
			}

			return this.sequence.filter((entry: PinEntry) => {
				return (this.searchIndex.get(entry.messageId) ?? '').includes(this.preparedQuery);
			});
		},
		isEmptyFilterResult(): boolean
		{
			return this.preparedQuery.length === 0
				&& this.visibleSequence.length === 0
				&& this.effectiveFilter !== PinFilter.all;
		},
		emptyFilterText(): string
		{
			return this.loc(
				this.effectiveFilter === PinFilter.personal
					? 'IM_DIALOG_CHAT_PINNED_LIST_EMPTY_PERSONAL'
					: 'IM_DIALOG_CHAT_PINNED_LIST_EMPTY_SHARED',
			);
		},
		// A new filter remounts the body; a query deliberately does not, so its records fold one by one.
		swapKey(): string
		{
			return this.effectiveFilter;
		},
		// The part of the sequence that is drawn. Everything the panel says about the set - the
		// counters, the announcement of the search, the empty states - is counted over the whole of
		// it: what the list reports must not depend on how far it has been scrolled.
		renderedSequence(): PinEntry[]
		{
			return this.visibleSequence.slice(0, this.renderLimit);
		},
		hasMoreToRender(): boolean
		{
			return this.visibleSequence.length > this.renderLimit;
		},
		// Names the records on screen and their order: two updates with the same name moved nothing.
		entryKeys(): string[]
		{
			return this.renderedSequence.map((entry: PinEntry) => this.entryKey(entry));
		},
		entriesKey(): string
		{
			return this.entryKeys.join(' ');
		},
		// The panel lowercased every text once for the index, so the record is told where its match
		// starts instead of lowercasing the same text again on every keystroke.
		matchOffsets(): Map<number, number>
		{
			const offsets = new Map();

			if (this.preparedQuery.length === 0)
			{
				return offsets;
			}

			this.renderedSequence.forEach((entry: PinEntry) => {
				const text = this.searchIndex.get(entry.messageId) ?? '';
				offsets.set(entry.messageId, text.indexOf(this.preparedQuery));
			});

			return offsets;
		},
		// Parsing is not cheap, so the text is parsed once per set of marks and not once per keystroke.
		searchIndex(): Map<number, string>
		{
			const index = new Map();

			[...this.commonPins, ...this.personalPins].forEach((message: ImModelMessage) => {
				index.set(message.id, Parser.purifyMessage(message).toLowerCase());
			});

			return index;
		},
		isEmptySearchResult(): boolean
		{
			return this.preparedQuery.length > 0 && this.visibleSequence.length === 0;
		},
		hasVisibleEntries(): boolean
		{
			return this.visibleSequence.length > 0;
		},
		showTopEdge(): boolean
		{
			return this.isEdgeOn && this.hasVisibleEntries;
		},
		searchResultAnnouncement(): string
		{
			if (this.preparedQuery.length === 0)
			{
				return '';
			}

			if (this.isEmptySearchResult)
			{
				return this.loc('IM_DIALOG_CHAT_PINNED_LIST_SEARCH_NOT_FOUND');
			}

			const found = this.visibleSequence.length;

			return this.loc('IM_DIALOG_CHAT_PINNED_LIST_SEARCH_FOUND', { '#COUNT#': String(found) });
		},
	},
	watch:
	{
		// A shorter list falls back to the top without a scroll event, and the header has to follow it.
		effectiveFilter(): void
		{
			this.resetRenderWindow();
			this.$nextTick(this.updateScrollState);
			this.announceEmptyFilterResult();
		},
		preparedQuery(): void
		{
			this.resetRenderWindow();
			this.$nextTick(this.updateScrollState);
		},
		hasVisibleEntries(): void
		{
			this.$nextTick(this.updateScrollState);
		},
		// Only the outcome the typing settled on is spoken, or a word typed at speed leaves a queue of
		// announcements trailing behind the field.
		searchResultAnnouncement(announcement: string): void
		{
			this.cancelSearchAnnouncement();

			if (announcement.length === 0)
			{
				return;
			}

			// read at the moment it fires: the blocks can change under a query that stands still
			this.announceTimeoutId = setTimeout(() => {
				this.announceTimeoutId = null;
				LiveAnnouncer.announce(this.searchResultAnnouncement, 'polite');
			}, SEARCH_ANNOUNCE_DELAY);
		},
	},
	created()
	{
		// the timer of the announcement is kept out of the reactive state: nothing on screen depends on it
		this.announceTimeoutId = null;
		// both are out of the reactive state as well: they decide nothing that is drawn, they only keep
		// the panel from measuring and laying itself out again for nothing
		this.renderedEntriesKey = null;
		// the records of the draw before this one, to tell a change of a few records from a change
		// that swaps the list whole
		this.renderedEntryKeys = null;
		this.scrollFrameId = null;
		// the live move is read while drawing, but it never has to ask for a draw of its own: it is
		// read on the updates the typing brings anyway
		this.moveTimeoutId = null;

		// EscManager asks the global bus, where the panel of this feature already lives.
		EventEmitter.subscribe(EventType.key.onBeforeEscape, this.onBeforeEscape);
	},
	updated()
	{
		// A move begins on the update that changed the records, and an update that lands while it runs
		// makes Vue pick that move up where it got to and run it over. Either way a shift outlives the
		// draw, so the hold is armed from here instead of lasting to the next draw of the same records.
		if (this.haveEntriesMoved())
		{
			this.holdMove();
		}

		this.renderedEntriesKey = this.entriesKey;
		this.renderedEntryKeys = new Set(this.entryKeys);

		// A window that did not fill the body leaves no room to scroll, and without a scroll nothing
		// would ever ask for the rest: a very tall panel, or a slice that draws short cells.
		this.fillViewport();
	},
	beforeUnmount()
	{
		this.cancelSearchAnnouncement();
		this.cancelScrollFrame();
		this.cancelMoveHold();
		EventEmitter.unsubscribe(EventType.key.onBeforeEscape, this.onBeforeEscape);
	},
	methods:
	{
		// An Escape that got this far belongs to the panel: a query is cleared first, and only an empty
		// field closes the panel. Taking the key here keeps EscManager from falling through.
		onBeforeEscape(): $Values<typeof EscEventAction>
		{
			if (this.searchQuery.length > 0)
			{
				this.resetSearch();

				return EscEventAction.handled;
			}

			this.$emit('close');

			return EscEventAction.handled;
		},
		// Methods and never arrows written in the template: an arrow is a new function on every render,
		// so a keystroke in the search would reach a block whose visible set did not change.
		onEntryClick(entry: PinEntry): void
		{
			this.$emit('entryClick', entry);
		},
		onEntryUnpin(entry: PinEntry): void
		{
			this.$emit('entryUnpin', entry);
		},
		entryKey(entry: PinEntry): string
		{
			return `${entry.messageId}${entry.isPersonal ? '-personal' : '-common'}`;
		},
		matchFrom(entry: PinEntry): number
		{
			return this.matchOffsets.get(entry.messageId) ?? -1;
		},
		// The records of this update against the ones the draw before it left on screen. The first
		// draw has nothing to compare with: the records came in, and coming in is not a move.
		haveEntriesChanged(): boolean
		{
			return this.renderedEntriesKey !== null && this.entriesKey !== this.renderedEntriesKey;
		},
		// While the move of the cells is live Vue measures every rendered one of them over again on
		// each update. An update that left the same cells in the same order moved none of them, so
		// that update does not pay for the move - unless a move begun earlier is still running: with
		// the rule gone Vue ends that move where it got to and the cells jump the rest of the way.
		haveEntriesMoved(): boolean
		{
			return this.haveEntriesChanged() || this.moveTimeoutId !== null;
		},
		// How many records this update brings in or takes away against the draw before it. A window
		// added to the list counts here too: its records arrive at once, and arriving folded one by
		// one is exactly what the scroll must not pay for.
		isBulkUpdate(): boolean
		{
			if (this.renderedEntryKeys === null)
			{
				return false;
			}

			const added = this.entryKeys.filter((key: string) => !this.renderedEntryKeys.has(key)).length;
			const removed = this.renderedEntryKeys.size - (this.entryKeys.length - added);

			return added + removed >= BULK_CHANGE_THRESHOLD;
		},
		resetRenderWindow(): void
		{
			this.renderLimit = RENDER_WINDOW_SIZE;
		},
		growRenderWindow(): void
		{
			if (!this.hasMoreToRender)
			{
				return;
			}

			this.renderLimit += RENDER_WINDOW_SIZE;
		},
		fillViewport(): void
		{
			const body = this.$refs.body;

			// A body of no height is a panel nobody is looking at yet: its window is filled by the
			// draw that gives it a height, not by this one.
			if (!body || !this.hasMoreToRender || body.clientHeight === 0)
			{
				return;
			}

			if (body.scrollHeight > body.clientHeight)
			{
				return;
			}

			this.growRenderWindow();
		},
		holdMove(): void
		{
			this.cancelMoveHold();

			this.moveTimeoutId = setTimeout(() => {
				this.moveTimeoutId = null;
			}, MOVE_TRANSITION_DURATION);
		},
		cancelMoveHold(): void
		{
			if (this.moveTimeoutId === null)
			{
				return;
			}

			clearTimeout(this.moveTimeoutId);
			this.moveTimeoutId = null;
		},
		// The reads of the scroll are collected into a frame: the handler fires on every pixel of the
		// scroll, and a read of the layout at that rate makes the browser lay the panel out again.
		onBodyScroll(): void
		{
			if (this.scrollFrameId !== null)
			{
				return;
			}

			this.scrollFrameId = requestAnimationFrame(() => {
				this.scrollFrameId = null;
				this.updateScrollState();
			});
		},
		cancelScrollFrame(): void
		{
			if (this.scrollFrameId === null)
			{
				return;
			}

			cancelAnimationFrame(this.scrollFrameId);
			this.scrollFrameId = null;
		},
		/**
		 * One threshold and a hard return at the very top, and not two thresholds: folding the header
		 * moves the panel up, and a return distance would be crossed by that very move.
		 */
		updateScrollState(): void
		{
			const body = this.$refs.body;

			if (!body)
			{
				return;
			}

			const top = body.scrollTop;
			this.isEdgeOn = top > 0;

			if (body.scrollHeight - top - body.clientHeight <= RENDER_AHEAD_PX)
			{
				this.growRenderWindow();
			}

			// With a query the top comes back on its own, so the header is left as it stands.
			if (this.preparedQuery.length > 0)
			{
				return;
			}

			if (top <= 0)
			{
				this.setCompact(false);

				return;
			}

			if (top <= SCROLL_ENTER_THRESHOLD)
			{
				return;
			}

			const room = body.scrollHeight - body.clientHeight;

			if (room - HEADER_COMPACT_GAIN > SCROLL_ENTER_THRESHOLD)
			{
				this.setCompact(true);
			}
		},
		setCompact(value: boolean): void
		{
			if (this.isCompact === value)
			{
				return;
			}

			this.isCompact = value;
			this.$emit('update:isScrolled', value);
		},
		resetSearch(): void
		{
			this.$emit('update:searchQuery', '');
		},
		cancelSearchAnnouncement(): void
		{
			if (this.announceTimeoutId === null)
			{
				return;
			}

			clearTimeout(this.announceTimeoutId);
			this.announceTimeoutId = null;
		},
		// The chip reports its own pressed state, but a slice that came out empty leaves nothing on the
		// screen to notice. One press settles the outcome, so there is nothing here to wait out.
		announceEmptyFilterResult(): void
		{
			if (!this.isEmptyFilterResult)
			{
				return;
			}

			LiveAnnouncer.announce(this.emptyFilterText, 'polite');
		},
		loc(phraseCode: string, replacements: {[p: string]: string} = {}): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
		},
	},
	template: `
		<div
			class="bx-im-dialog-chat__pinned_list"
			:class="{ '--compact': isCompact }"
			data-testid="im-pinned-list"
			:id="listId"
			role="group"
			:aria-label="loc('IM_DIALOG_CHAT_PINNED_LIST_TITLE')"
			tabindex="-1"
		>
			<!-- the root is focusable: the panel takes the focus on it as it opens, so its name is read out -->
			<div class="bx-im-dialog-chat__pinned_list_area">
				<div
					class="bx-im-dialog-chat__pinned_list_edge --top"
					:class="{ '--on': showTopEdge }"
					aria-hidden="true"
				></div>
				<div v-if="showTopEdge" class="bx-im-dialog-chat__pinned_list_edge --blur" aria-hidden="true"></div>
				<div ref="body" class="bx-im-dialog-chat__pinned_list_body" @scroll="onBodyScroll">
				<div :key="swapKey" class="bx-im-dialog-chat__pinned_list_swap">
				<!-- role="list" stays: Safari drops the list semantics of a ul that carries no markers -->
				<TransitionGroup
					v-if="visibleSequence.length > 0"
					tag="ul"
					name="pin-cell"
					class="bx-im-dialog-chat__pinned_items"
					:class="{ '--move-on': haveEntriesMoved(), '--bulk': isBulkUpdate() }"
					role="list"
				>
					<PinnedMessage
						v-for="entry in renderedSequence"
						:key="entryKey(entry)"
						:message="messageById.get(entry.messageId)"
						:isPersonal="entry.isPersonal"
						:query="preparedQuery"
						:matchFrom="matchFrom(entry)"
						:showUnpinIcon="entry.isPersonal ? showPersonalUnpinIcon : showCommonUnpinIcon"
						@messageClick="onEntryClick({ messageId: entry.messageId, isPersonal: entry.isPersonal })"
						@messageUnpin="onEntryUnpin({ messageId: entry.messageId, isPersonal: entry.isPersonal })"
					/>
				</TransitionGroup>
				<div
					v-if="isEmptySearchResult"
					class="bx-im-dialog-chat__pinned_list_empty"
					data-testid="im-pinned-search-empty"
				>
					<div class="bx-im-dialog-chat__pinned_list_empty_image" aria-hidden="true"></div>
					<TextSm accent>
						{{ loc('IM_DIALOG_CHAT_PINNED_LIST_SEARCH_NOT_FOUND') }}
					</TextSm>
					<TextXs class="bx-im-dialog-chat__pinned_list_empty_text">
						{{ loc('IM_DIALOG_CHAT_PINNED_LIST_SEARCH_NOT_FOUND_DESCRIPTION') }}
					</TextXs>
					<UiButton
						:text="loc('IM_DIALOG_CHAT_PINNED_LIST_SEARCH_RESET')"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.PLAIN_ACCENT"
						:dataset="RESET_BUTTON_DATASET"
						@click="resetSearch"
					/>
				</div>
				<div
					v-if="isEmptyFilterResult"
					class="bx-im-dialog-chat__pinned_list_empty-filter"
					data-testid="im-pinned-filter-empty"
				>
					{{ emptyFilterText }}
				</div>
				</div>
				</div>
				<div v-if="hasVisibleEntries" class="bx-im-dialog-chat__pinned_list_edge --bottom" aria-hidden="true"></div>
			</div>
		</div>
	`,
};
