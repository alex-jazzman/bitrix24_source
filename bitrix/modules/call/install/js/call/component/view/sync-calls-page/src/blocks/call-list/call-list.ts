import {
	type ComponentPublicInstance,
	type ComputedRef,
	defineComponent,
	inject,
	type Ref,
	ref,
	useId,
} from 'ui.vue3';

import { type LocFunction } from 'call.plugin.loc';

import { CallRow } from '../../components/call-row/call-row';
import { EmptyState } from '../../components/empty-state/empty-state';
import { ListSkeleton } from '../../components/list-skeleton/list-skeleton';
import { type AnnounceOutbox, createAnnounceOutbox } from '../../lib/announce-outbox/announce-outbox';
import { type CallHistoryQuerySnapshot, isNarrowedQuery } from '../../store/call-history-query';
import { useCallHistoryStore } from '../../store/call-history-store';
import { type CallListRow } from '../../types/call-list-row';
import { type ScreenReaderAnnouncer, ScreenReaderAnnouncerKey } from '../../types/screen-reader-announcer';
import { isNextPageThresholdReached } from './scroll-threshold';
import { useVirtualWindow, type VirtualWindowRows } from './use-virtual-window';

import '../../css/call-list.css';

type CallListSetup = {
	callHistoryStore: ReturnType<typeof useCallHistoryStore>;
	// the scrolling area, bound by the template
	area: Ref<HTMLElement | null>;
	// A history of thousands of calls would put thousands of rows into the document: only the window
	// of the rows in sight is drawn.
	virtualWindow: ComputedRef<VirtualWindowRows<CallListRow>>;
	measureWindow: () => void;
	// Both retry buttons say the same word, and what failed is written beside them, tied to the
	// button as its description. The ids come from useId(): a literal would be duplicated the moment
	// a second column is mounted on the page.
	errorMessageId: string;
	nextPageErrorMessageId: string;
	reloadErrorMessageId: string;
	// Everything the column says leaves through here. A page assembled without a voice gets none: the
	// column then says nothing, and no beat runs for a voice that will never come.
	announceOutbox: AnnounceOutbox | null;
};

type CallListState = {
	// how many rows stood in the list when a page was asked for
	rowsBeforeNextPage: number;
	// the query the list stood on when a page was asked for
	queryOfNextPage: CallHistoryQuerySnapshot | null;
};

// What the list loads in place of its rows. The two end in different words: a first page by the
// phrases of master, a list asked for again under another query by the number of its rows.
const ListLoad = {
	FirstPage: 'first-page',
	Reload: 'reload',
} as const;

type ListLoadType = typeof ListLoad[keyof typeof ListLoad];

// An empty answer to a narrowed query and an empty journal are two states to the reader: own wording,
// own mark. The empty journal keeps the defaults of EmptyState.
const NOTHING_FOUND_TEST_ID = 'call-sync-calls-nothing-found';

// A rerender that tears the focused node out of the document leaves the focus on the body, and
// nothing else puts it there: a reader leaving on purpose lands on the node they chose.
function isFocusLost(): boolean
{
	return document.activeElement === document.body;
}

export const CallList = defineComponent({
	name: 'CallSyncCallsList',
	components: { CallRow, EmptyState, ListSkeleton },
	inject: {
		loc: {
			default:
				(): LocFunction => (key: string): string => key,
		},
	},
	setup(): CallListSetup
	{
		// The voice is read here and not by the inject option: the first phrase is written by a watcher
		// standing immediately, before any hook of the options runs, and the outbox has to exist by then.
		const announcer = inject<ScreenReaderAnnouncer | null>(ScreenReaderAnnouncerKey, null);
		const callHistoryStore = useCallHistoryStore();
		const area = ref<HTMLElement | null>(null);
		const { virtualWindow, measureWindow } = useVirtualWindow(area, (): CallListRow[] => callHistoryStore.rows);

		return {
			callHistoryStore,
			area,
			virtualWindow,
			measureWindow,
			errorMessageId: useId(),
			nextPageErrorMessageId: useId(),
			reloadErrorMessageId: useId(),
			announceOutbox: announcer === null ? null : createAnnounceOutbox({
				speak: (phrase: string): void => {
					announcer.announce(phrase);
				},
			}),
		};
	},
	data(): CallListState
	{
		return {
			rowsBeforeNextPage: 0,
			queryOfNextPage: null,
		};
	},
	computed: {
		rows(): CallListRow[]
		{
			return this.callHistoryStore.rows;
		},
		// Read for its identity alone: the store writes a new snapshot down for every load, so a snapshot
		// that is no longer this one is a list that was replaced.
		appliedQuery(): CallHistoryQuerySnapshot | null
		{
			return this.callHistoryStore.appliedQuery;
		},
		// A reload draws the skeleton in place of the rows of the previous query. A first page is loaded
		// while the journal has neither answered nor refused: the flag of the loading does not answer this,
		// and a column mounted before its adapter would be left blank with no sign of what it waits for.
		listLoad(): ListLoadType | null
		{
			if (this.callHistoryStore.isReloading)
			{
				return ListLoad.Reload;
			}

			const isWaitingForFirstAnswer = this.rows.length === 0
				&& !this.callHistoryStore.hasError
				&& !this.callHistoryStore.hasAnswered
			;

			return isWaitingForFirstAnswer ? ListLoad.FirstPage : null;
		},
		showsSkeleton(): boolean
		{
			return this.listLoad !== null;
		},
		// The store empties the rows on a refusal, so the block takes the place of the whole list.
		showsError(): boolean
		{
			return this.callHistoryStore.hasError;
		},
		showsEmptyState(): boolean
		{
			return this.callHistoryStore.isEmpty;
		},
		// Read off the query the rows came back for, never off the header or the applied query: both
		// move ahead of the answer, and the wording would change before the list it speaks of arrives.
		showsNothingFound(): boolean
		{
			const query = this.callHistoryStore.loadedQuery;

			return this.showsEmptyState && query !== null && isNarrowedQuery(query);
		},
		emptyStateProps(): Record<string, string>
		{
			if (!this.showsNothingFound)
			{
				return {};
			}

			return {
				title: this.getMessage('CALL_SYNC_CALLS_NOTHING_FOUND_TITLE'),
				description: this.getMessage('CALL_SYNC_CALLS_NOTHING_FOUND_DESCRIPTION'),
				testId: NOTHING_FOUND_TEST_ID,
			};
		},
		// the title of the empty state on the screen, by its code
		emptyStateTitleId(): string
		{
			return this.showsNothingFound ? 'CALL_SYNC_CALLS_NOTHING_FOUND_TITLE' : 'CALL_SYNC_CALLS_EMPTY_STATE_TITLE';
		},
		// The rows of the previous query stay under the refusal of a reload, and the strip stands above them.
		showsReloadError(): boolean
		{
			return this.callHistoryStore.hasReloadError;
		},
		// A page being appended is drawn beside the rows it belongs to and never in their place.
		isLoadingNextPage(): boolean
		{
			return this.callHistoryStore.isLoadingNextPage;
		},
		// A page still on its way when the list is asked for again belongs to the rows the skeleton replaced.
		showsNextPageSkeleton(): boolean
		{
			return this.isLoadingNextPage && !this.showsSkeleton;
		},
		showsNextPageError(): boolean
		{
			return this.callHistoryStore.hasNextPageError;
		},
		canLoadNextPage(): boolean
		{
			return this.callHistoryStore.canLoadNextPage;
		},
		// The busy mark of the area and the word of the start are bound to this one getter: two copies
		// of one question drift apart in silence.
		isWorking(): boolean
		{
			return this.showsSkeleton || this.isLoadingNextPage;
		},
	},
	// A load is said as a pair: the start the moment it starts, the mount included -- the skeleton is
	// hidden from the reader -- and the end by what came back. The refusals of a first page and of a
	// next page are left out: their blocks carry role="alert" and are heard by themselves.
	watch: {
		// The reader replaced the list: a phrase still waiting its turn speaks of the list before this
		// one. The start of the load replacing it is written after this runs.
		appliedQuery(): void
		{
			this.announceOutbox?.dropHeldPhrases();
		},
		isWorking: {
			handler(isWorking: boolean): void
			{
				if (isWorking)
				{
					this.say('CALL_SYNC_CALLS_LIST_LOADING');
				}
			},
			immediate: true,
		},
		// The one watcher of the end of a load, whichever way the rows went: the end of a reload is told
		// by its own words, so a list filled again after nothing was found is not told as a first page.
		// The start of a reload is met here as well, to put the area back to the top.
		listLoad(load: ListLoadType | null, previousLoad: ListLoadType | null): void
		{
			if (load === ListLoad.Reload)
			{
				this.scrollAreaToTop();

				return;
			}

			if (load !== null)
			{
				return;
			}

			if (previousLoad === ListLoad.Reload)
			{
				this.sayReloadEnd();

				return;
			}

			this.sayFirstPageEnd();
		},
		// The count of the page is taken off the list itself: the store keeps no number of its own.
		isLoadingNextPage(isLoading: boolean): void
		{
			if (isLoading)
			{
				this.rowsBeforeNextPage = this.rows.length;
				this.queryOfNextPage = this.appliedQuery;

				return;
			}

			// A page of a list the reader has replaced is never appended: the end of the reload speaks.
			if (this.showsNextPageError || this.appliedQuery !== this.queryOfNextPage)
			{
				return;
			}

			const appended = this.rows.length - this.rowsBeforeNextPage;

			if (appended > 0)
			{
				this.say('CALL_SYNC_CALLS_LIST_NEXT_PAGE_LOADED', { '#VALUE#': String(appended) });

				return;
			}

			this.say('CALL_SYNC_CALLS_LIST_LOADED');
		},
		// The scroll is the other place the threshold is measured, and a column an answer did not make
		// overflow raises none: the list would stop with rows left in the journal. Every answer that
		// opens the way to a page comes through here -- the first one, an appended one and a retry.
		canLoadNextPage(isOpen: boolean): void
		{
			if (!isOpen)
			{
				return;
			}

			// The rows of the answer are laid out a tick later, and a column measured before that is the
			// column of the answer before it.
			void this.$nextTick((): void => {
				this.loadNextPageIfThresholdReached();
			});
		},
	},
	// The component asks for its own data: the composition root hands the adapter to the store before
	// mounting. A refusal is kept by the store as a state of the journal, so nothing escapes unhandled.
	mounted(): void
	{
		void this.callHistoryStore.loadFirstPage();
	},
	// A phrase still waiting its turn would be said on behalf of a column that has left the page.
	beforeUnmount(): void
	{
		this.announceOutbox?.destroy();
	},
	methods: {
		getMessage(messageId: string, replacements?: Record<string, string>): string
		{
			return (this.loc as LocFunction)(messageId, replacements);
		},
		say(messageId: string, replacements?: Record<string, string>): void
		{
			this.announceOutbox?.write(this.getMessage(messageId, replacements));
		},
		sayFirstPageEnd(): void
		{
			if (this.showsError)
			{
				return;
			}

			// A journal that came back with nothing has not loaded a list, and the block of the empty
			// state is no live region: standing up on the page, it announces itself to nobody.
			this.say(this.showsEmptyState ? this.emptyStateTitleId : 'CALL_SYNC_CALLS_LIST_LOADED');
		},
		sayReloadEnd(): void
		{
			// The strip turns up together with its text, and a region born with its content announces
			// nothing: the refusal is said by the voice of the page, the way the start of the reload was.
			if (this.showsReloadError)
			{
				this.say('CALL_SYNC_CALLS_LIST_RELOAD_ERROR');

				return;
			}

			if (this.showsEmptyState)
			{
				this.say(this.emptyStateTitleId);

				return;
			}

			this.say('CALL_SYNC_CALLS_LIST_RELOADED', { '#VALUE#': String(this.rows.length) });
		},
		// A list asked for again starts at its top. The skeleton cuts the scroll short with no scroll
		// event promised, and the window would keep the place it had in the list before -- the rows a
		// refused reload keeps would be drawn far below the top of the area.
		scrollAreaToTop(): void
		{
			const area = this.$refs.area as HTMLElement | undefined;

			if (area === undefined)
			{
				return;
			}

			area.scrollTop = 0;
			this.measureWindow();
		},
		// No delay or throttle stands around the threshold: a page asked for twice is turned away by the
		// store, while a threshold answering late is one the reader has already scrolled past.
		loadNextPageIfThresholdReached(): void
		{
			// The state is asked before the area is measured: the threshold stays true across the last
			// two screens, and reading scrollHeight is a measurement of the layout, not a free property.
			if (!this.callHistoryStore.canLoadNextPage)
			{
				return;
			}

			const area = this.$refs.area as HTMLElement | undefined;

			if (area === undefined || !isNextPageThresholdReached(area.scrollTop, area.scrollHeight, area.clientHeight))
			{
				return;
			}

			void this.callHistoryStore.loadNextPage();
		},
		// The block of a refused first page leaves the document on the first tick of the load, together with
		// the button that held the focus. The area takes the focus before that, the way it does for the strip
		// of a refused reload: a page with ui.a11y restoreLostFocus on would put a focus dropped on the body
		// back onto the node focused before the retry, and the answer would find the reader there.
		async handleRetry(): Promise<void>
		{
			const heldFocus = document.activeElement === this.$refs.retry;

			if (heldFocus)
			{
				this.focusArea();
			}

			await this.callHistoryStore.retryFirstPage();
			await this.$nextTick();

			if (!heldFocus || !this.isFocusLeftToList())
			{
				return;
			}

			// A second refusal builds the block anew, so the focus goes to the button standing in the
			// place of the one it was taken from.
			if (this.showsError)
			{
				(this.$refs.retry as HTMLElement | undefined)?.focus();

				return;
			}

			this.focusAnswer();
		},
		// The strip of a refused reload leaves the document while the reload runs, together with the
		// button that held the focus. The area takes the focus before that: a focus dropped on the body
		// is put back by a page with ui.a11y restoreLostFocus on, onto the field of the search above
		// the strip, and the answer would find the reader there.
		async handleReloadRetry(): Promise<void>
		{
			const heldFocus = document.activeElement === this.$refs.reloadRetry;

			if (heldFocus)
			{
				this.focusArea();
			}

			await this.callHistoryStore.reloadList();
			await this.$nextTick();

			if (!heldFocus || !this.isFocusLeftToList())
			{
				return;
			}

			if (this.showsReloadError)
			{
				(this.$refs.reloadRetry as HTMLElement | undefined)?.focus();

				return;
			}

			this.focusAnswer();
		},
		async handleNextPageRetry(): Promise<void>
		{
			const heldFocus = document.activeElement === this.$refs.nextPageRetry;

			await this.callHistoryStore.retryNextPage();
			await this.$nextTick();

			if (!heldFocus || !isFocusLost())
			{
				return;
			}

			if (this.showsNextPageError)
			{
				(this.$refs.nextPageRetry as HTMLElement | undefined)?.focus();

				return;
			}

			this.focusArea();
		},
		// The answer of the journal takes the focus: an empty one is the block of the empty state.
		focusAnswer(): void
		{
			if (this.showsEmptyState)
			{
				const emptyState = this.$refs.emptyState as ComponentPublicInstance | undefined;

				(emptyState?.$el as HTMLElement | undefined)?.focus();

				return;
			}

			this.focusArea();
		},
		// The rows act on nothing, so the area holding them is the one stop of the list.
		focusArea(): void
		{
			(this.$refs.area as HTMLElement | undefined)?.focus();
		},
		// A reader still on the area the list put them on, or dropped on the body, is led on by the answer;
		// one who walked away meanwhile is left where they went.
		isFocusLeftToList(): boolean
		{
			return isFocusLost() || document.activeElement === this.$refs.area;
		},
	},
	// The area is the stop of the Tab walk: without it the list could not be scrolled from the
	// keyboard, and the next page would be out of reach without a mouse. role="list" is spelled out
	// because list-style: none takes the semantics of the list away in Safari.
	//
	// The offsets of the window are the padding of the list: a list holds nothing but items, and a spacer
	// item would be read out as a row. Each row of the window tells its place in the whole list, so the
	// reader hears the size of the list and not the size of the window.
	//
	// The refusal of a reload stands outside the area and above it: the rows under it belong to the
	// previous query, and a message scrolling away with them would never be seen. It carries no role:
	// its phrase goes to the voice of the page.
	template: /* HTML */ `
		<div
			v-if="showsReloadError"
			class="call-sync-calls-reload-error"
			data-testid="call-sync-calls-reload-error"
		>
			<span :id="reloadErrorMessageId">{{ getMessage('CALL_SYNC_CALLS_LIST_RELOAD_ERROR') }}</span>
			<button
				ref="reloadRetry"
				type="button"
				class="call-sync-calls-reload-error__retry"
				data-testid="call-sync-calls-reload-retry"
				:aria-describedby="reloadErrorMessageId"
				@click="handleReloadRetry"
			>{{ getMessage('CALL_SYNC_CALLS_LIST_RETRY') }}</button>
		</div>
		<div
			ref="area"
			class="call-sync-calls-list"
			data-testid="call-sync-calls-list"
			tabindex="0"
			:aria-busy="isWorking ? 'true' : null"
			@scroll="measureWindow(); loadNextPageIfThresholdReached()"
		>
			<ListSkeleton
				v-if="showsSkeleton"
				class="call-sync-calls-list__skeleton"
				test-id="call-sync-calls-list-skeleton"
			/>
			<ul
				v-else-if="rows.length > 0"
				class="call-sync-calls-list__items"
				data-testid="call-sync-calls-list-items"
				role="list"
				:aria-label="getMessage('CALL_SYNC_CALLS_LIST_LABEL')"
				:style="{
					paddingTop: virtualWindow.offsetTop + 'px',
					paddingBottom: virtualWindow.offsetBottom + 'px',
				}"
			>
				<CallRow
					v-for="(row, index) in virtualWindow.rows"
					:key="row.id"
					:row="row"
					:aria-setsize="rows.length"
					:aria-posinset="virtualWindow.start + index + 1"
				/>
			</ul>
			<div
				v-else-if="showsError"
				class="call-sync-calls-list__error"
				data-testid="call-sync-calls-list-error"
				role="alert"
			>
				<span :id="errorMessageId">{{ getMessage('CALL_SYNC_CALLS_LIST_ERROR') }}</span>
				<button
					ref="retry"
					type="button"
					class="call-sync-calls-list__retry"
					data-testid="call-sync-calls-list-retry"
					:aria-describedby="errorMessageId"
					@click="handleRetry"
				>{{ getMessage('CALL_SYNC_CALLS_LIST_RETRY') }}</button>
			</div>
			<EmptyState v-else-if="showsEmptyState" ref="emptyState" v-bind="emptyStateProps"/>
			<ListSkeleton
				v-if="showsNextPageSkeleton"
				class="call-sync-calls-list__next-page-skeleton"
				test-id="call-sync-calls-list-next-page-skeleton"
			/>
			<div
				v-if="showsNextPageError"
				class="call-sync-calls-list__next-page-error"
				data-testid="call-sync-calls-list-next-page-error"
				role="alert"
			>
				<span :id="nextPageErrorMessageId">{{ getMessage('CALL_SYNC_CALLS_LIST_NEXT_PAGE_ERROR') }}</span>
				<button
					ref="nextPageRetry"
					type="button"
					class="call-sync-calls-list__retry"
					data-testid="call-sync-calls-list-next-page-retry"
					:aria-describedby="nextPageErrorMessageId"
					@click="handleNextPageRetry"
				>{{ getMessage('CALL_SYNC_CALLS_LIST_RETRY') }}</button>
			</div>
		</div>
	`,
});
