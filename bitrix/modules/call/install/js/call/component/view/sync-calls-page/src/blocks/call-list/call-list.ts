import {
	type ComponentPublicInstance,
	type ComputedRef,
	defineComponent,
	type DirectiveBinding,
	inject,
	markRaw,
	provide,
	type Ref,
	ref,
	useId,
} from 'ui.vue3';

import { type LocFunction } from 'call.plugin.loc';

import { CallRow, hasParticipantsStack } from '../../components/call-row/call-row';
import { EmptyState } from '../../components/empty-state/empty-state';
import { ListSkeleton } from '../../components/list-skeleton/list-skeleton';
import {
	type AnnounceOutbox,
	AnnounceOutboxKey,
	createAnnounceOutbox,
	SHARED_VOICE_BEAT_MS,
} from '../../lib/announce-outbox/announce-outbox';
import { rowButtonOf } from '../../lib/row-node/row-node';
import { createSeenMarker, type SeenMarker } from '../../lib/seen-marker/seen-marker';
import { type CallHistoryQuerySnapshot, isNarrowedQuery } from '../../store/call-history-query';
import { useCallHistoryStore } from '../../store/call-history-store';
import { useSyncCallsPageStore } from '../../store/sync-calls-page-store';
import { CallKind, type CallListRow } from '../../types/call-list-row';
import { type PhoneCallStarter, PhoneCallStarterKey } from '../../types/phone-call-starter';
import { type ScreenReaderAnnouncer, ScreenReaderAnnouncerKey } from '../../types/screen-reader-announcer';
import { isNextPageThresholdReached } from './scroll-threshold';
import { useVirtualWindow, type VirtualWindowRows } from './use-virtual-window';
import { ROW_HEIGHT, ROW_HEIGHT_TALL } from './virtual-window';

import '../../css/call-list.css';

type CallListSetup = {
	callHistoryStore: ReturnType<typeof useCallHistoryStore>;
	syncCallsPageStore: ReturnType<typeof useSyncCallsPageStore>;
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
	// Everything the column says leaves through here, the layer of participants of a row included. A page
	// assembled without a voice gets none: the column then says nothing, and no beat runs for a voice that
	// will never come.
	announceOutbox: AnnounceOutbox | null;
};

type CallListState = {
	// how many rows stood in the list when a page was asked for
	rowsBeforeNextPage: number;
	// the query the list stood on when a page was asked for
	queryOfNextPage: CallHistoryQuerySnapshot | null;
	// The row the focus entered last, the one the Tab walk comes back to; none while it is out of the window.
	activeRowId: number | null;
	// Takes the circle off a row that stood in sight long enough; built in created(), taken down in beforeUnmount().
	seenMarker: SeenMarker | null;
	// How many rows the feed brought (less those it took) while a page was on its way; null while no page is.
	rowsByFeedDuringNextPage: number | null;
	// What the feed did to the composition of the list within the window still open.
	rowsAddedByFeed: number;
	rowsRemovedByFeed: number;
	compositionWindow: ReturnType<typeof setTimeout> | null;
	// The feed took rows off: the threshold is measured once they are out of the document.
	shouldMeasureThresholdAfterRender: boolean;
};

// The hooks of a directive get no `this`: the instance they are handed is the one the directive is used in.
type SeenMarkerHost = {
	seenMarker: SeenMarker | null;
};

function markerOf(binding: DirectiveBinding<number | null>): SeenMarker | null
{
	const host = binding.instance as unknown as SeenMarkerHost | null;

	return host?.seenMarker ?? null;
}

// A drawn row as the list reads it off its template ref.
type CallRowHandle = {
	row: CallListRow;
	contains: (node: Node) => boolean;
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

// The events of a group call come in a batch, and a phrase apiece is worse for the reader than silence: what the feed
// does to the composition is gathered for this long and told as one phrase. Never shorter than the beat of the voice,
// which would hold a second phrase back anyway.
const COMPOSITION_ANNOUNCE_WINDOW = Math.max(SHARED_VOICE_BEAT_MS, 1000);

type SpokenPhrase = {
	messageId: string;
	replacements?: Record<string, string>;
};

// Of a row that came and a row that went neither half is the whole of what happened, so the window holding both is
// told as a change of the list.
function phraseOfComposition(added: number, removed: number): SpokenPhrase | null
{
	if (added > 0 && removed > 0)
	{
		return { messageId: 'CALL_SYNC_CALLS_LIST_CHANGED' };
	}

	if (added > 1)
	{
		return { messageId: 'CALL_SYNC_CALLS_LIST_ROWS_ADDED', replacements: { '#VALUE#': String(added) } };
	}

	if (added === 1)
	{
		return { messageId: 'CALL_SYNC_CALLS_LIST_ROW_ADDED' };
	}

	if (removed > 1)
	{
		return { messageId: 'CALL_SYNC_CALLS_LIST_ROWS_REMOVED', replacements: { '#VALUE#': String(removed) } };
	}

	if (removed === 1)
	{
		return { messageId: 'CALL_SYNC_CALLS_LIST_ROW_REMOVED' };
	}

	return null;
}

// The window counts a row in the height it is drawn with: the row drawing the stack of participants is the tall one.
function rowHeightOf(row: CallListRow): number
{
	return hasParticipantsStack(row) ? ROW_HEIGHT_TALL : ROW_HEIGHT;
}

// A rerender that tears the focused node out of the document leaves the focus on the body, and
// nothing else puts it there: a reader leaving on purpose lands on the node they chose.
function isFocusLost(): boolean
{
	return document.activeElement === document.body;
}

export const CallList = defineComponent({
	name: 'CallSyncCallsList',
	components: { CallRow, EmptyState, ListSkeleton },
	// Local and never global: it means nothing outside this list. It is handed the id of a row while the row is
	// unseen and null once the sign is down, so a row leaves the observation the moment nothing is left to watch for.
	directives: {
		unseen: {
			mounted(el: HTMLElement, binding: DirectiveBinding<number | null>): void
			{
				if (binding.value === null)
				{
					return;
				}

				markerOf(binding)?.observe(el, binding.value);
			},
			updated(el: HTMLElement, binding: DirectiveBinding<number | null>): void
			{
				if (binding.value === binding.oldValue)
				{
					return;
				}

				const marker = markerOf(binding);

				// taken off first: the same node may come back with another id
				marker?.unobserve(el);

				if (binding.value !== null)
				{
					marker?.observe(el, binding.value);
				}
			},
			beforeUnmount(el: HTMLElement, binding: DirectiveBinding<number | null>): void
			{
				markerOf(binding)?.unobserve(el);
			},
		},
	},
	inject: {
		loc: {
			default:
				(): LocFunction => (key: string): string => key,
		},
		// A page assembled without the telephony gets no port: a row of a phone call then does nothing.
		phoneCallStarter: {
			from: PhoneCallStarterKey,
			default: null,
		},
	},
	setup(): CallListSetup
	{
		// The voice is read here and not by the inject option: the first phrase is written by a watcher
		// standing immediately, before any hook of the options runs, and the outbox has to exist by then.
		const announcer = inject<ScreenReaderAnnouncer | null>(ScreenReaderAnnouncerKey, null);
		const callHistoryStore = useCallHistoryStore();
		const area = ref<HTMLElement | null>(null);
		const { virtualWindow, measureWindow } = useVirtualWindow(
			area,
			(): CallListRow[] => callHistoryStore.rows,
			rowHeightOf,
		);
		const announceOutbox = announcer === null ? null : createAnnounceOutbox({
			speak: (phrase: string): void => {
				announcer.announce(phrase);
			},
		});

		// The layer of participants of a row speaks in the beat of the list. Without a voice nothing is handed
		// down, and the layer stays as silent as the list.
		if (announceOutbox !== null)
		{
			provide(AnnounceOutboxKey, announceOutbox);
		}

		return {
			callHistoryStore,
			syncCallsPageStore: useSyncCallsPageStore(),
			area,
			virtualWindow,
			measureWindow,
			errorMessageId: useId(),
			nextPageErrorMessageId: useId(),
			reloadErrorMessageId: useId(),
			announceOutbox,
		};
	},
	data(): CallListState
	{
		return {
			rowsBeforeNextPage: 0,
			queryOfNextPage: null,
			activeRowId: null,
			seenMarker: null,
			rowsByFeedDuringNextPage: null,
			rowsAddedByFeed: 0,
			rowsRemovedByFeed: 0,
			compositionWindow: null,
			shouldMeasureThresholdAfterRender: false,
		};
	},
	computed: {
		rows(): CallListRow[]
		{
			return this.callHistoryStore.rows;
		},
		selectedRowId(): number | null
		{
			return this.syncCallsPageStore.selectedRowId;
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
		// The skeleton stands before the block in the template and takes its place during a reload.
		isEmptyStateDrawn(): boolean
		{
			return this.showsEmptyState && !this.showsSkeleton;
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
		// The stop of the Tab walk is the button of the active row while the row is drawn, the area otherwise.
		isActiveRowInWindow(): boolean
		{
			const activeRowId = this.activeRowId;

			if (activeRowId === null)
			{
				return false;
			}

			return this.virtualWindow.rows.some((row: CallListRow): boolean => row.id === activeRowId);
		},
	},
	// A load is said as a pair: the start the moment it starts, the mount included -- the skeleton is
	// hidden from the reader -- and the end by what came back. The refusals of a first page and of a
	// next page are left out: their blocks carry role="alert" and are heard by themselves.
	watch: {
		// Runs before the render takes the rows off the window: by then a focused button would have gone,
		// leaving the focus on the body.
		virtualWindow: {
			handler(nextWindow: VirtualWindowRows<CallListRow>): void
			{
				this.handFocusOffRowsLeaving(nextWindow.rows);
				this.dropActiveRowLeaving(nextWindow.rows);
			},
			flush: 'pre',
		},
		// The reader replaced the list: a phrase still waiting its turn speaks of the list before this
		// one, and so does a window of the composition still open -- left to run out, it would read as
		// news of the load the reader waits on. The start of the load replacing it is written after this runs.
		appliedQuery(): void
		{
			this.dropCompositionWindow();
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
		// The start of a reload is met here as well, before the skeleton is drawn: the rows it replaces
		// give the focus and the stop of the Tab walk back to the area, and the area goes back to the top.
		listLoad(load: ListLoadType | null, previousLoad: ListLoadType | null): void
		{
			if (load === ListLoad.Reload)
			{
				this.handFocusOffReplacedRows();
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
		// The count of the page is taken off the list itself: the store keeps no number of its own. The rows the
		// feed brought or took meanwhile changed that length too, and they are told by the window of the composition.
		isLoadingNextPage(isLoading: boolean): void
		{
			if (isLoading)
			{
				this.rowsBeforeNextPage = this.rows.length;
				this.queryOfNextPage = this.appliedQuery;
				this.rowsByFeedDuringNextPage = 0;

				return;
			}

			const rowsByFeed = this.rowsByFeedDuringNextPage ?? 0;

			this.rowsByFeedDuringNextPage = null;

			// A page of a list the reader has replaced is never appended: the end of the reload speaks.
			if (this.showsNextPageError || this.appliedQuery !== this.queryOfNextPage)
			{
				return;
			}

			const appended = this.rows.length - this.rowsBeforeNextPage - rowsByFeed;

			if (appended > 0)
			{
				this.say('CALL_SYNC_CALLS_LIST_NEXT_PAGE_LOADED', { '#VALUE#': String(appended) });

				return;
			}

			this.sayListLoadedOrEmpty();
		},
		// The scroll is the other place the threshold is measured, and a column an answer did not make
		// overflow raises none: the list would stop with rows left in the journal. Every answer that
		// opens the way to a page comes through here -- the first one, an appended one and a retry.
		//
		// The answer of a refresh of the feed is the exception: a page bought by its measurement is one the reader
		// never scrolled to, and its rows grow the window of the next refresh past the ceiling of the port, above
		// which only the top of the list is asked again. The scroll of the reader still loads it.
		canLoadNextPage(isOpen: boolean): void
		{
			if (!isOpen || this.callHistoryStore.loadAskedByFeed)
			{
				return;
			}

			// The rows of the answer are laid out a tick later, and a column measured before that is the
			// column of the answer before it.
			void this.$nextTick((): void => {
				this.loadNextPageIfThresholdReached();
			});
		},
		// The feed shortens the list with no scroll and leaves the way to a page open, so neither of the two places
		// above measures the threshold. Measured after the render, once the rows taken off are out of the document: the
		// store tells of a row while the rows still hold it, and a tick asked for from there comes before that render.
		rows: {
			handler(): void
			{
				if (!this.shouldMeasureThresholdAfterRender)
				{
					return;
				}

				this.shouldMeasureThresholdAfterRender = false;
				this.loadNextPageIfThresholdReached();
			},
			flush: 'post',
		},
		// Measured after the render: the rows leaving give the focus to the area in a watcher of their own, before it.
		showsEmptyState: {
			handler(showsEmptyState: boolean): void
			{
				if (showsEmptyState)
				{
					void this.moveFocusOntoEmptyState();
				}
			},
			flush: 'post',
		},
		// Runs before the render puts the rows or the skeleton in place of the block: by then a focused block would
		// have gone, leaving the focus on the body.
		isEmptyStateDrawn: {
			handler(isEmptyStateDrawn: boolean): void
			{
				if (!isEmptyStateDrawn)
				{
					this.handFocusOffEmptyStateLeaving();
				}
			},
			flush: 'pre',
		},
	},
	// Built ahead of the children and never on mount: the rows register themselves through the directive from hooks
	// of their own, and those run before the hook of the parent.
	created(): void
	{
		this.seenMarker = markRaw(createSeenMarker({
			lowerOnScreen: (rowIds: number[]): number[] => this.callHistoryStore.lowerUnseen(rowIds),
			sendBatch: (rowIds: number[]): void => this.callHistoryStore.sendSeen(rowIds),
		}));
	},
	// The component asks for its own data: the composition root hands the adapter to the store before
	// mounting. A refusal is kept by the store as a state of the journal, so nothing escapes unhandled.
	//
	// The root of the observation is the scrolling area of the column and never the window of the browser: a row
	// hidden past the edge of the column would count as visible.
	mounted(): void
	{
		const area = this.$refs.area as HTMLElement | undefined;

		if (area !== undefined)
		{
			this.seenMarker?.start(area);
		}

		void this.callHistoryStore.loadFirstPage();

		// The store keeps the list in line with the feed by itself; the column hears what that did to the composition.
		// A row going away is answered without reading a node: the focus on it goes by the rule of the window.
		this.callHistoryStore.subscribeToFeed({
			onRowRemoved: (): void => this.handleRowRemovedByFeed(),
			onRowsAdded: (count: number): void => this.handleRowsAddedByFeed(count),
		});
	},
	// A phrase still waiting its turn would be said on behalf of a column that has left the page, and a request still
	// on its way, an event of the feed or a window of the composition would work on for it. The counts of the marks
	// that have not run out raise no identifier, while what has been gathered still leaves: the circles are down on
	// the screen either way.
	beforeUnmount(): void
	{
		this.callHistoryStore.unsubscribeFromFeed();
		this.callHistoryStore.closePendingRequests();
		this.dropCompositionWindow();
		this.announceOutbox?.destroy();
		this.seenMarker?.destroy();
		this.seenMarker = null;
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

			this.sayListLoadedOrEmpty();
		},
		// A journal that came back with nothing has not loaded a list. The feed may have taken every row off before
		// a page that brought none: such a list ends empty the way a first page does.
		sayListLoadedOrEmpty(): void
		{
			if (this.showsEmptyState)
			{
				this.tellEmptyAnswer();

				return;
			}

			this.say('CALL_SYNC_CALLS_LIST_LOADED');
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
				this.tellEmptyAnswer();

				return;
			}

			this.say('CALL_SYNC_CALLS_LIST_RELOADED', { '#VALUE#': String(this.rows.length) });
		},
		// The block of the empty state is no live region: standing up on the page, it announces itself to nobody,
		// so its title is said by the voice. A focus parked on the area -- by a retry or by the reader -- goes onto
		// the block instead, and the block is heard by its name the moment it takes the focus: said by the voice as
		// well, the answer would be heard twice. The focus is led from here and not only by the watcher of the
		// empty state: a list that stood empty under the strip of a refused reload never turns empty again.
		tellEmptyAnswer(): void
		{
			if (document.activeElement === this.$refs.area)
			{
				void this.moveFocusOntoEmptyState();

				return;
			}

			this.say(this.emptyStateTitleId);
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
		// The strip of a refused next page leaves the document on the first tick of the retry, together with the
		// button that held the focus. The area takes the focus before that, the way it does for the block of a
		// refused first page.
		async handleNextPageRetry(): Promise<void>
		{
			const heldFocus = document.activeElement === this.$refs.nextPageRetry;

			if (heldFocus)
			{
				this.focusArea();
			}

			await this.callHistoryStore.retryNextPage();
			await this.$nextTick();

			if (!heldFocus || !this.isFocusLeftToList())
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
		// ADR §3: the area the focus was parked on is no answer, and the block of an empty one is a region the reader
		// can read. A focus anywhere else -- the field of the search, the menu -- is the reader's own and stays.
		async moveFocusOntoEmptyState(): Promise<void>
		{
			if (document.activeElement !== this.$refs.area)
			{
				return;
			}

			await this.$nextTick();

			if (!this.showsEmptyState || document.activeElement !== this.$refs.area)
			{
				return;
			}

			this.focusAnswer();
		},
		// The area never leaves the document: the rows come and go with the window.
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
		handleRowsAddedByFeed(count: number): void
		{
			this.countFeedRowsIntoNextPage(count);
			this.gatherComposition(count, 0);
		},
		handleRowRemovedByFeed(): void
		{
			this.shouldMeasureThresholdAfterRender = true;
			this.countFeedRowsIntoNextPage(-1);
			this.gatherComposition(0, 1);
		},
		countFeedRowsIntoNextPage(delta: number): void
		{
			if (this.rowsByFeedDuringNextPage !== null)
			{
				this.rowsByFeedDuringNextPage += delta;
			}
		},
		// The voice of the composition answers a change of the rows and never a request. A hidden page is owed no
		// report of what went on without the reader, neither then nor on their return.
		gatherComposition(added: number, removed: number): void
		{
			if (this.announceOutbox === null || document.hidden)
			{
				return;
			}

			this.rowsAddedByFeed += added;
			this.rowsRemovedByFeed += removed;
			this.openCompositionWindow();
		},
		// The window runs from the first change and is not stretched by the next ones: a stream of events would
		// otherwise keep the list silent for as long as it lasts.
		openCompositionWindow(): void
		{
			if (this.compositionWindow !== null)
			{
				return;
			}

			this.compositionWindow = setTimeout((): void => {
				this.closeCompositionWindow();
			}, COMPOSITION_ANNOUNCE_WINDOW);
		},
		closeCompositionWindow(): void
		{
			const phrase = phraseOfComposition(this.rowsAddedByFeed, this.rowsRemovedByFeed);

			this.compositionWindow = null;
			this.rowsAddedByFeed = 0;
			this.rowsRemovedByFeed = 0;

			// the reader left the page while the window was open
			if (phrase === null || document.hidden)
			{
				return;
			}

			this.say(phrase.messageId, phrase.replacements);
		},
		dropCompositionWindow(): void
		{
			if (this.compositionWindow !== null)
			{
				clearTimeout(this.compositionWindow);
				this.compositionWindow = null;
			}

			this.rowsAddedByFeed = 0;
			this.rowsRemovedByFeed = 0;
		},
		// The kind of the row decides, and nothing else. A call opens no chat, so it leaves the choice as it
		// was: the mark of the choice keeps one meaning, the chat open on the right.
		handleSelect(rowId: number): void
		{
			const row = this.virtualWindow.rows.find((item: CallListRow): boolean => item.id === rowId);

			if (row === undefined)
			{
				return;
			}

			if (row.kind === CallKind.Telephony)
			{
				(this.phoneCallStarter as PhoneCallStarter | null)?.start(row.phoneNumber);

				return;
			}

			this.syncCallsPageStore.selectRow(row.id, row.dialogId);
		},
		handleRowActivate(rowId: number): void
		{
			this.activeRowId = rowId;
		},
		// The neighbour is the next item of the window: the overscan keeps it in the document, and the focus
		// scrolls the area to it. A row is left by its button and by its stack alike, the two nodes of an item
		// that take the focus. At either end of the list the key is left to the browser.
		moveFocus(event: KeyboardEvent, step: 1 | -1): void
		{
			const target = event.target as Element | null;
			const item = target?.closest('li') ?? null;

			if (item === null)
			{
				return;
			}

			const neighbour = step > 0 ? item.nextElementSibling : item.previousElementSibling;
			const button = rowButtonOf(neighbour);

			if (button === null)
			{
				return;
			}

			event.preventDefault();
			button.focus();
		},
		// The area has no row of its own to start from: the arrows enter the list at the first row the reader
		// sees, the one cut by the top of the area included. With no rows the key is left to the browser.
		focusFirstRowInView(event: KeyboardEvent): void
		{
			const area = this.$refs.area as HTMLElement | undefined;
			const items = (this.$refs.items as HTMLElement | null | undefined) ?? null;

			if (area === undefined || items === null)
			{
				return;
			}

			const areaTop = area.getBoundingClientRect().top;
			const firstInView = [...items.children].find((item: Element): boolean => {
				return item.getBoundingClientRect().bottom > areaTop;
			});
			const button = rowButtonOf(firstInView ?? null);

			if (button === null)
			{
				return;
			}

			event.preventDefault();
			button.focus();
		},
		// The rows answer for themselves: the pinned layer of a row holds the focus in a frame of the portal, away from
		// the items, and the layer draws items of its own, which no closest() could tell from a row.
		focusedRowId(): number | null
		{
			const focused = document.activeElement;
			// empty once the rows have given their place to the skeleton or a state of the list
			const drawnRows = (this.$refs.drawnRows as CallRowHandle[] | undefined) ?? [];

			if (focused === null)
			{
				return null;
			}

			return drawnRows.find((drawnRow: CallRowHandle): boolean => drawnRow.contains(focused))?.row.id ?? null;
		},
		// The window stays a slice of the list and does not hold the focused row: the area takes the focus
		// instead, where the reader left the scroll.
		handFocusOffRowsLeaving(windowRows: CallListRow[]): void
		{
			const focusedRowId = this.focusedRowId();

			if (focusedRowId === null)
			{
				return;
			}

			const staysInWindow = windowRows.some((row: CallListRow): boolean => row.id === focusedRowId);

			if (staysInWindow)
			{
				return;
			}

			(this.$refs.area as HTMLElement | undefined)?.focus({ preventScroll: true });
		},
		// The focus the list led onto the block of an empty answer goes to the area, where the reader left the scroll,
		// the way it goes from the rows leaving the window.
		handFocusOffEmptyStateLeaving(): void
		{
			const emptyState = this.$refs.emptyState as ComponentPublicInstance | undefined;
			const block = emptyState?.$el as HTMLElement | undefined;

			if (block === undefined || !block.contains(document.activeElement))
			{
				return;
			}

			(this.$refs.area as HTMLElement | undefined)?.focus({ preventScroll: true });
		},
		// A row out of the window holds no stop of the Tab walk, and one scrolled back does not take it along:
		// the area holds the stop until the focus enters a row again.
		dropActiveRowLeaving(windowRows: CallListRow[]): void
		{
			const activeRowId = this.activeRowId;
			const isActiveRowLeaving = activeRowId !== null
				&& !windowRows.some((row: CallListRow): boolean => row.id === activeRowId)
			;

			if (isActiveRowLeaving)
			{
				this.activeRowId = null;
			}
		},
		// The rows drawn after a reload are others, so none of them is active; the focus on the rows replaced by
		// the skeleton, their layers included, goes to the area while they still stand in the document.
		handFocusOffReplacedRows(): void
		{
			if (this.focusedRowId() !== null)
			{
				(this.$refs.area as HTMLElement | undefined)?.focus({ preventScroll: true });
			}

			this.activeRowId = null;
		},
	},
	// The list is one stop of the Tab walk (roving tabindex): the button of the row the focus entered last holds
	// it while the row is in the window, the area otherwise. Without the area the list could not be scrolled from
	// the keyboard, and the next page would be out of reach without a mouse. The arrows move the focus from a row
	// to its neighbour; from the area they enter at the first row in sight. An arrow held with a modifier stays the
	// browser's, as on a row.
	//
	// The area is a region named by the label of the list, and the list itself carries no name: a reader entering
	// it would hear the same name twice. role="list" is spelled out because list-style: none takes the semantics of
	// the list away in Safari.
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
			role="region"
			:aria-label="getMessage('CALL_SYNC_CALLS_LIST_LABEL')"
			:tabindex="isActiveRowInWindow ? -1 : 0"
			:aria-busy="isWorking ? 'true' : null"
			@scroll="measureWindow(); loadNextPageIfThresholdReached()"
			@keydown.down.self.exact="focusFirstRowInView"
			@keydown.up.self.exact="focusFirstRowInView"
		>
			<ListSkeleton
				v-if="showsSkeleton"
				class="call-sync-calls-list__skeleton"
				test-id="call-sync-calls-list-skeleton"
			/>
			<ul
				v-else-if="rows.length > 0"
				ref="items"
				class="call-sync-calls-list__items"
				data-testid="call-sync-calls-list-items"
				role="list"
				:style="{
					paddingTop: virtualWindow.offsetTop + 'px',
					paddingBottom: virtualWindow.offsetBottom + 'px',
				}"
				@keydown.down.exact="moveFocus($event, 1)"
				@keydown.up.exact="moveFocus($event, -1)"
			>
				<CallRow
					v-for="(row, index) in virtualWindow.rows"
					ref="drawnRows"
					:key="row.id"
					v-unseen="row.isUnseen ? row.id : null"
					:row="row"
					:selected="row.id === selectedRowId"
					:tab-stop="row.id === activeRowId"
					:aria-setsize="rows.length"
					:aria-posinset="virtualWindow.start + index + 1"
					@select="handleSelect"
					@activate="handleRowActivate"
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
