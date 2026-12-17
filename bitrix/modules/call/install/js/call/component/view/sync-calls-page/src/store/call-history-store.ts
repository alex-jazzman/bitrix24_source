import { markRaw } from 'ui.vue3';
import { defineStore } from 'ui.vue3.pinia';

import {
	type CallHistoryCursor,
	type CallHistoryGateway,
	type CallHistoryPage,
	type CallHistoryQuery,
} from '../types/call-history-gateway';
import { CallListFilter, type CallListFilterType } from '../types/call-list-enums';
import { matchesCallListFilter } from '../types/call-list-filter';
import { type CallListRow } from '../types/call-list-row';
import { type CallLogCounterUpdate, type CallLogFeed } from '../types/call-log-feed';
import { type CallSeenGateway } from '../types/call-seen-gateway';
import { appliedSearch, isSameQuery, type CallHistoryQuerySnapshot } from './call-history-query';

// A decision of the screen about the density of loading; the limit of the source is kept by the
// adapter behind the port.
export const PAGE_SIZE = 25;

function isSameCursor(left: CallHistoryCursor, right: CallHistoryCursor): boolean
{
	return left.lastId === right.lastId && left.lastStatusTime === right.lastStatusTime;
}

// Plain copies: the port gets the values of the snapshot and the pair, not a reactive view of the state.
function pageQueryOf(
	query: CallHistoryQuerySnapshot,
	cursor: CallHistoryCursor | null,
	limit: number = PAGE_SIZE,
): CallHistoryQuery
{
	return {
		filter: query.filter,
		search: query.search,
		cursor: cursor === null ? null : { ...cursor },
		limit,
	};
}

// The rows of the answer first, then the rows the list held that the answer did not bring, in their order.
function answerOverHeldRows(answered: CallListRow[], held: CallListRow[]): CallListRow[]
{
	const answeredIds = new Set(answered.map((row: CallListRow): number => row.id));

	return [...answered, ...held.filter((row: CallListRow): boolean => !answeredIds.has(row.id))];
}

// A place in the order of the journal: a row, or the cursor of the next page read as one.
type JournalPosition = Pick<CallListRow, 'id' | 'statusTime'>;

// The cursor in the terms of a row. The string of the answer is read the way the mapper reads the time of a row and
// only compared, never written back: the pair the next page is asked with stays as it came.
function positionOf(cursor: CallHistoryCursor): JournalPosition
{
	const time = new Date(cursor.lastStatusTime);

	return { id: cursor.lastId, statusTime: Number.isNaN(time.getTime()) ? null : time };
}

// The time of a row as the journal keeps it, in whole seconds. A row whose date could not be read stands above any
// row with a time: the screen cannot tell where the journal keeps it.
function secondOf(row: JournalPosition): number
{
	return row.statusTime === null ? Infinity : Math.floor(row.statusTime.getTime() / 1000);
}

/**
 * Whether the row goes above the other one in the order the journal answers with: the later second first; within one
 * second the old rows before the calls of Sync, which go out under negative ids; within a source the larger record
 * first, so the larger id of an old row and the smaller id of a call of Sync. A row without a time goes on top, as
 * every new row did before the order was kept.
 */
function goesBefore(row: JournalPosition, other: JournalPosition): boolean
{
	if (row.statusTime === null)
	{
		return true;
	}

	const second = secondOf(row);
	const otherSecond = secondOf(other);

	if (second !== otherSecond)
	{
		return second > otherSecond;
	}

	const isSync = row.id < 0;

	if (isSync !== (other.id < 0))
	{
		return !isSync;
	}

	return isSync ? row.id < other.id : row.id > other.id;
}

// The row put among the others in the order of the journal: before the first one it goes above.
function placedAmong(row: CallListRow, rows: CallListRow[]): CallListRow[]
{
	const index = rows.findIndex((item: CallListRow): boolean => goesBefore(row, item));
	const place = index === -1 ? rows.length : index;

	return [...rows.slice(0, place), row, ...rows.slice(place)];
}

// An event of the journal held back until the rows it has to be applied on top of are on the screen.
type CallHistoryFeedEvent = {
	kind: 'added' | 'updated';
	row: CallListRow;
} | {
	kind: 'deleted';
	rowIds: number[];
} | {
	kind: 'counter';
	counterValue: number;
	rowIds: number[];
};

/**
 * What the store tells the list about the feed changing the composition of its rows; the wording and the voice
 * belong to the list. A row leaving is named and told of while the rows still hold it: the list may have work to do
 * on that very row. Rows arriving are counted after they are in, and the count is never zero.
 */
export type CallHistoryFeedListener = {
	onRowRemoved: (rowId: number) => void;
	onRowsAdded: (count: number) => void;
};

type CallHistoryStoreState = {
	rows: CallListRow[];
	// position of the next page as the last answer gave it; null when there is none
	cursor: CallHistoryCursor | null;
	hasMore: boolean;
	isLoading: boolean;
	// the journal has answered at least once; until then an empty list is not an empty journal
	hasAnswered: boolean;
	// the port refused the first page
	hasError: boolean;
	isLoadingNextPage: boolean;
	// the port refused a next page; the rows already loaded stay on the screen
	hasNextPageError: boolean;
	// The choice of the header as it was written, the search untrimmed: the list does not follow it
	// until it is applied.
	filter: CallListFilterType;
	search: string;
	// The query the list was last asked for; null until a first load has started. A new object on
	// every request: an answer is applied only while its own snapshot is still this one.
	appliedQuery: CallHistoryQuerySnapshot | null;
	// The query the rows on the screen came back for; null until an answer has arrived. Told apart
	// from the one above for the length of a request and after a refused reload.
	loadedQuery: CallHistoryQuerySnapshot | null;
	// the list is asked again under another query; its rows stay until the answer
	isReloading: boolean;
	// the port refused a reload; the rows and the loaded query stay on the screen
	hasReloadError: boolean;
	gateway: CallHistoryGateway | null;
	// the port of the write command; null on a page assembled without one, a debug mode above all
	seenGateway: CallSeenGateway | null;
	// The rows this screen took the circle off. An event of the journal arriving right after must not put the sign
	// back up on a row the reader has already been shown without it.
	seenByUs: Set<number>;
	// The marks of the set made before the load of the reader on its way; null while no such load is on its way.
	seenByUsBeforeLoad: Set<number> | null;
	// The records the journal deleted while a next page was on its way: the page may have been read before the
	// deletion and still carry them. Kept for that one page.
	deletedWhileNextPageLoads: Set<number>;
	// the source of the events of the journal; null on a page assembled without one
	feed: CallLogFeed | null;
	// what the subscription handed back to take it off; null while nothing is subscribed
	feedUnsubscribe: (() => void) | null;
	feedListener: CallHistoryFeedListener | null;
	// Events that arrived while the rows they belong on top of were on their way: a load of the list, or a next page
	// whose cursor decides where a record older than the current one stands.
	feedQueue: CallHistoryFeedEvent[];
	// A refresh asked for by an event is on its way, and something asked for another one meanwhile. Put out by a
	// load of the reader as well: the adapter closes the request of the refresh, and its promise never settles.
	isRefreshingFromFeed: boolean;
	needsAnotherRefresh: boolean;
	// A refresh was turned away by a next page on its way and is asked for once that page has landed. Put out by a
	// load of the reader together with the marks above.
	needsRefreshAfterNextPage: boolean;
	// The last load of the list was a refresh of the feed. Outlives the flag of the load on purpose: the list
	// answers the end of a load a tick later.
	loadAskedByFeed: boolean;
};

export const useCallHistoryStore = defineStore('call-history', {
	state: (): CallHistoryStoreState => ({
		rows: [],
		cursor: null,
		hasMore: false,
		isLoading: false,
		hasAnswered: false,
		hasError: false,
		isLoadingNextPage: false,
		hasNextPageError: false,
		filter: CallListFilter.All,
		search: '',
		appliedQuery: null,
		loadedQuery: null,
		isReloading: false,
		hasReloadError: false,
		gateway: null,
		seenGateway: null,
		seenByUs: new Set(),
		seenByUsBeforeLoad: null,
		deletedWhileNextPageLoads: new Set(),
		feed: null,
		feedUnsubscribe: null,
		feedListener: null,
		feedQueue: [],
		isRefreshingFromFeed: false,
		needsAnotherRefresh: false,
		needsRefreshAfterNextPage: false,
		loadAskedByFeed: false,
	}),

	getters: {
		// The single list of conditions for a next page: the column reads it before it measures its
		// area, and loadNextPage() reads the very same getter.
		canLoadNextPage: (state): boolean => state.hasMore
			&& state.cursor !== null
			&& !state.isLoading
			&& !state.isLoadingNextPage
			&& !state.hasError
			// a refusal is cleared by retryNextPage(), not by the next scroll event
			&& !state.hasNextPageError
			// The cursor belongs to the loaded query and a page is asked under the applied one: the two
			// differ while a reload is on its way and after it was refused.
			&& !state.isReloading
			&& !state.hasReloadError,

		// The feed may take every row off a list with a page left in the journal: such a list waits for that page.
		isEmpty: (state): boolean => state.hasAnswered
			&& !state.hasError
			&& state.rows.length === 0
			&& !state.hasMore,
	},

	actions: {
		// markRaw keeps the adapter out of reactivity: it is a collaborator, not state to observe.
		setGateway(gateway: CallHistoryGateway): void
		{
			this.gateway = markRaw(gateway);
		},

		// Allowed to be missing: a request of a page assembled in a debug mode would take the marks off the records of
		// the real journal.
		setSeenGateway(gateway: CallSeenGateway | null): void
		{
			this.seenGateway = gateway === null ? null : markRaw(gateway);
		},

		// The choice of the header is written down and nothing more: the header applies it with
		// reloadList() once the typing has settled.
		setFilter(filter: CallListFilterType): void
		{
			this.filter = filter;
		},

		setSearch(search: string): void
		{
			this.search = search;
		},

		// A load already on its way is no reason to leave: the snapshot tells the requests apart, and
		// only the answer of the applied one is written down.
		async loadFirstPage(): Promise<void>
		{
			const gateway = this.gateway;

			if (gateway === null)
			{
				return;
			}

			this.appliedQuery = { filter: this.filter, search: appliedSearch(this.search) };
			// Read back from the state: only its reactive view keeps one identity across the reads below.
			const query = this.appliedQuery;

			this.putOutFeedRefresh();
			this.rememberMarksBeforeLoad();
			// A reload on its way is replaced by this request, and its answer will never be applied.
			this.isReloading = false;
			this.hasReloadError = false;
			this.isLoading = true;
			this.hasError = false;
			this.hasNextPageError = false;

			try
			{
				const page = await gateway.fetchPage(pageQueryOf(query, null));

				if (this.appliedQuery !== query)
				{
					return;
				}

				this.rows = page.rows;
				this.cursor = page.cursor;
				this.hasMore = page.hasMore;
				this.hasAnswered = true;
				this.loadedQuery = query;
			}
			catch
			{
				if (this.appliedQuery !== query)
				{
					return;
				}

				// A refusal is a state of the journal the column draws, not an exception of the caller.
				this.rows = [];
				this.cursor = null;
				this.hasMore = false;
				this.hasError = true;
				this.loadedQuery = null;
			}
			finally
			{
				// A replaced request leaves the flag to the one that replaced it.
				if (this.appliedQuery === query)
				{
					this.isLoading = false;
				}
			}

			this.settleFeedQueueOfReader(this.hasError);
		},

		async retryFirstPage(): Promise<void>
		{
			if (!this.hasError)
			{
				return;
			}

			await this.loadFirstPage();
		},

		// The choice of the header applied to the list. A choice the list already stands on, or is
		// about to stand on, costs no request; a refused reload is asked again whatever was chosen.
		async reloadList(): Promise<void>
		{
			const snapshot = { filter: this.filter, search: appliedSearch(this.search) };
			const isRequestOnItsWay = this.isLoading || this.isReloading;
			const awaitedQuery = isRequestOnItsWay ? this.appliedQuery : this.loadedQuery;
			const hasRefusal = this.hasError || this.hasReloadError;

			if (!hasRefusal && awaitedQuery !== null && isSameQuery(snapshot, awaitedQuery))
			{
				return;
			}

			// A list that has not answered has no rows to keep under a strip: its reload is a first page.
			if (this.loadedQuery === null)
			{
				await this.loadFirstPage();

				return;
			}

			const gateway = this.gateway;

			if (gateway === null)
			{
				return;
			}

			this.appliedQuery = snapshot;
			const query = this.appliedQuery;

			this.putOutFeedRefresh();
			this.rememberMarksBeforeLoad();
			// A first page on its way is replaced by this request, and its answer will never be applied.
			this.isLoading = false;
			this.isReloading = true;
			this.hasReloadError = false;
			// A refusal of a next page does not outlive the list it was asked for.
			this.hasNextPageError = false;

			try
			{
				const page = await gateway.fetchPage(pageQueryOf(query, null));

				if (this.appliedQuery !== query)
				{
					return;
				}

				this.rows = page.rows;
				this.cursor = page.cursor;
				this.hasMore = page.hasMore;
				this.hasAnswered = true;
				this.loadedQuery = query;
			}
			catch
			{
				if (this.appliedQuery !== query)
				{
					return;
				}

				this.hasReloadError = true;
			}
			finally
			{
				if (this.appliedQuery === query)
				{
					this.isReloading = false;
				}
			}

			this.settleFeedQueueOfReader(this.hasReloadError);
		},

		// Every exit here is silent: the scroll of the column and its measurement after an answer
		// call far more often than a page is due.
		async loadNextPage(): Promise<void>
		{
			const gateway = this.gateway;
			const cursor = this.cursor;
			const query = this.appliedQuery;

			if (!this.canLoadNextPage || gateway === null || cursor === null || query === null)
			{
				return;
			}

			this.isLoadingNextPage = true;
			// A page is asked for by the reader alone -- a scroll, a button, the measurement of the list after a
			// load -- so from here on the last load of the list is no work of the feed.
			this.loadAskedByFeed = false;

			try
			{
				const page = await gateway.fetchPage(pageQueryOf(query, cursor));

				// The list was replaced while the page was on its way: these rows belong to another query.
				if (this.appliedQuery !== query)
				{
					return;
				}

				// A page and the list may overlap, and a row with a known id would be a duplicated key.
				const knownIds = new Set(this.rows.map((row: CallListRow): number => row.id));
				const newRows = page.rows.filter((row: CallListRow): boolean => !knownIds.has(row.id));
				// A deleted record is not shown again, yet the page has moved past it all the same.
				const deletedIds = this.deletedWhileNextPageLoads;
				const rowsToAppend = newRows.filter((row: CallListRow): boolean => !deletedIds.has(row.id));

				// The pair is compared by value: an answer standing on the same position would bring the
				// same page back on every request. Such an answer ends the list rather than marking an
				// error, since a retry would only repeat it.
				const hasMoved = newRows.length > 0
					&& page.cursor !== null
					&& !isSameCursor(page.cursor, cursor)
				;

				this.rows = [...this.rows, ...rowsToAppend];
				this.cursor = page.cursor;
				this.hasMore = hasMoved && page.hasMore;
			}
			catch
			{
				if (this.appliedQuery !== query)
				{
					return;
				}

				this.hasNextPageError = true;
			}
			finally
			{
				this.isLoadingNextPage = false;
				this.deletedWhileNextPageLoads.clear();

				// The events held for the page are judged against the cursor it brought, or the one it left after a
				// refusal. A page of a replaced query lands here too: a load of the reader on its way drains the queue
				// itself, one already landed has left to this page what came while it was still on its way.
				if (!this.isLoading && !this.isReloading)
				{
					this.drainFeedQueue();
				}
			}

			// Reached by the page of the applied query alone, answered or refused: a load of the reader that replaced
			// the query put the mark out. A record matching the search above the cursor comes with no later page.
			if (this.needsRefreshAfterNextPage)
			{
				this.needsRefreshAfterNextPage = false;

				void this.refreshFromFeed();
			}
		},

		// A refresh of the feed runs under the flag of the load, and no page is asked under it: the refusal stays up
		// with its retry rather than going down for nothing.
		async retryNextPage(): Promise<void>
		{
			if (!this.hasNextPageError || this.isLoading)
			{
				return;
			}

			// lowered first, otherwise loadNextPage() leaves by its own guard
			this.hasNextPageError = false;

			await this.loadNextPage();
		},

		// The flags of a closed load are left up: every application assembles a pinia of its own, and the list leaves
		// the page together with it.
		closePendingRequests(): void
		{
			this.gateway?.closePendingRequests();
		},

		// A row already without the sign is not handed back: a list read with no circle in it costs no request.
		lowerUnseen(rowIds: number[]): number[]
		{
			const wanted = new Set(rowIds);

			return this.lowerUnseenWhere((row: CallListRow): boolean => wanted.has(row.id));
		},

		/**
		 * The single place that takes the sign down, whatever the reason. The rows that changed are handed back in
		 * the order of the list, each once.
		 *
		 * A changed row is a new object in a new list: the directive that keeps a row under observation hears of the
		 * sign only through a render of the list, and the window remeasures on a new list only. The neighbours keep
		 * their objects and are not redrawn. A list where nothing changed is left as it was.
		 */
		lowerUnseenWhere(
			isWanted: (row: CallListRow) => boolean,
			{ rememberAsSeen = true }: { rememberAsSeen?: boolean } = {},
		): number[]
		{
			const lowered: number[] = [];
			const rows = this.rows.map((row: CallListRow): CallListRow => {
				if (!row.isUnseen || !isWanted(row))
				{
					return row;
				}

				if (rememberAsSeen)
				{
					this.seenByUs.add(row.id);
				}

				lowered.push(row.id);

				return { ...row, isUnseen: false };
			});

			if (lowered.length > 0)
			{
				this.rows = rows;
			}

			return lowered;
		},

		/**
		 * The circle goes off the screen at once, the identifiers leave by the window of the queue: lowering and
		 * sending are two moments of their own. A refusal is swallowed without a word -- the sign is not put back up
		 * and nothing is repeated; the counter straightens itself out the next time the section is opened.
		 */
		sendSeen(rowIds: number[]): void
		{
			const gateway = this.seenGateway;

			if (gateway === null || rowIds.length === 0)
			{
				return;
			}

			void gateway.markAsSeen(rowIds).catch((): void => {
				// a refusal of the port is a state and not an exception of the caller
			});
		},

		// An event of the journal is built by the server before the mark of this screen reaches it, so a row read here
		// can come back carrying the sign. Only a row of the set loses it: a call missed a second ago lights up.
		lowerSeenByUs(row: CallListRow): CallListRow
		{
			if (!row.isUnseen || !this.seenByUs.has(row.id))
			{
				return row;
			}

			return { ...row, isUnseen: false };
		},

		// markRaw keeps the source out of reactivity: it is a collaborator, not state to observe.
		setFeed(feed: CallLogFeed | null): void
		{
			this.feed = feed === null ? null : markRaw(feed);
		},

		// Asked for by the list on mount: the handlers live here because they change the state of the store, how long
		// they live belongs to the screen that needed the data.
		subscribeToFeed(listener: CallHistoryFeedListener | null = null): void
		{
			const feed = this.feed;

			// A second subscription would lose the way the first one is taken off.
			if (feed === null || this.feedUnsubscribe !== null)
			{
				return;
			}

			this.feedListener = listener === null ? null : markRaw(listener);

			this.feedUnsubscribe = feed.subscribe({
				onRowAdded: (row: CallListRow): void => this.applyRowAdded(row),
				onRowUpdated: (row: CallListRow): void => this.applyRowUpdated(row),
				onCounterUpdate: (update: CallLogCounterUpdate): void => {
					this.applyCounterUpdate(update.counterValue, update.rowIds);
				},
				onRowsDeleted: (rowIds: number[]): void => this.applyRowsDeleted(rowIds),
			});
		},

		// The queue goes with the subscription that filled it: a list mounted again over the same store must not get
		// the events of the one that left.
		unsubscribeFromFeed(): void
		{
			const unsubscribe = this.feedUnsubscribe;

			if (unsubscribe === null)
			{
				return;
			}

			// Forgotten before it is called: a source answering its own removal cannot take it off twice.
			this.feedUnsubscribe = null;
			this.feedListener = null;
			this.feedQueue = [];

			unsubscribe();
		},

		/**
		 * The counter of the section was recounted elsewhere -- another tab, a call answered on the phone -- and the
		 * rows on the screen are brought in line with it. Zero says nothing is left unseen anywhere, so the sign goes
		 * off every row even when the event named none; a value above zero touches the rows named and no others.
		 *
		 * The rows on the screen when it comes lose the sign at once, load or no load, and are remembered: a late event
		 * built before the mark keeps the circle off. While the events of the journal are held back, it is held with
		 * them as well, so an earlier queued add cannot restore a sign this update took off. Taken from the queue, it
		 * may land on the rows of an answer the server read after it, so it remembers none: a later queued row may
		 * carry a new sign.
		 */
		applyCounterUpdate(
			counterValue: number,
			rowIds: number[],
			{ isFromQueue = false }: { isFromQueue?: boolean } = {},
		): void
		{
			const wanted = new Set(rowIds);
			const isCounted = (row: CallListRow): boolean => counterValue === 0 || wanted.has(row.id);

			if (!isFromQueue)
			{
				this.lowerUnseenWhere(isCounted);
			}

			if (this.appliedQuery === null || this.isFeedHeldBack())
			{
				this.feedQueue.push({ kind: 'counter', counterValue, rowIds });

				return;
			}

			if (isFromQueue)
			{
				this.lowerUnseenWhere(isCounted, { rememberAsSeen: false });
			}
		},

		/**
		 * A record the journal has created. Everything the screen can settle on its own is settled here, and only what
		 * is left over is worth a request.
		 */
		applyRowAdded(row: CallListRow): void
		{
			// After a refused reload the rows belong to the loaded query, and the applied one does not judge them: a
			// list in refusal waits for the retry, whose answer brings what the events changed.
			if (this.hasError || this.hasReloadError)
			{
				return;
			}

			const applied = this.appliedQuery;

			// The rows the event belongs on top of are on their way, or nothing has been asked for yet.
			if (applied === null || this.isFeedHeldBack())
			{
				this.feedQueue.push({ kind: 'added', row });

				return;
			}

			// Looked up before the filter: a record on the screen that the change took out of the menu entry must go.
			if (this.rows.some((item: CallListRow): boolean => item.id === row.id))
			{
				this.applyRowOnScreen(row, applied.filter);

				return;
			}

			// A record the applied entry of the menu throws out belongs to no list of this screen.
			if (!matchesCallListFilter(row, applied.filter))
			{
				return;
			}

			// Whether the record matches a search string is counted by the full-text index of the server, so the
			// question goes back there as the whole window; whether it can be asked is the business of the refresh.
			if (applied.search !== '')
			{
				void this.refreshFromFeed();

				return;
			}

			// The record may be older than rows on the screen: a group call of Sync reaches the one who did not start
			// it once it is over, under the time it began. A next page on its way may have been read before the record
			// appeared, and its cursor then goes past it: the record waits for that page and is judged again.
			if (this.isLeftToNextPage(row))
			{
				if (this.isLoadingNextPage)
				{
					this.feedQueue.push({ kind: 'added', row });
				}

				return;
			}

			// The cursor is left alone: the next page still starts where the journal left off.
			this.rows = placedAmong(this.lowerSeenByUs(row), this.rows);
			this.feedListener?.onRowsAdded(1);
		},

		applyRowUpdated(row: CallListRow): void
		{
			if (this.hasError || this.hasReloadError)
			{
				return;
			}

			const applied = this.appliedQuery;

			if (applied === null || this.isFeedHeldBack())
			{
				this.feedQueue.push({ kind: 'updated', row });

				return;
			}

			// A record the screen does not hold is a row coming into the list, and that rule is written once: it goes
			// where the journal orders it by the status time the change wrote.
			if (!this.rows.some((item: CallListRow): boolean => item.id === row.id))
			{
				this.applyRowAdded(row);

				return;
			}

			this.applyRowOnScreen(row, applied.filter);
		},

		/**
		 * Records the journal has deleted. Neither the entry of the menu nor the search string has anything to judge
		 * here: a row on the screen goes, a record the screen never loaded costs nothing.
		 */
		applyRowsDeleted(rowIds: number[]): void
		{
			if (this.hasError || this.hasReloadError)
			{
				return;
			}

			// A page on its way may have been read before the deletion and still carry the record.
			if (this.appliedQuery === null || this.isFeedHeldBack())
			{
				this.feedQueue.push({ kind: 'deleted', rowIds });

				return;
			}

			const deleted = new Set(rowIds);

			// A deleted record never comes back: there is nothing left to keep the circle off.
			deleted.forEach((rowId: number): void => {
				this.seenByUs.delete(rowId);
			});

			if (this.isLoadingNextPage)
			{
				deleted.forEach((rowId: number): void => {
					this.deletedWhileNextPageLoads.add(rowId);
				});
			}

			this.takeRowsOffByFeed(
				this.rows
					.filter((row: CallListRow): boolean => deleted.has(row.id))
					.map((row: CallListRow): number => row.id),
			);
		},

		// A row on the screen was let through by the server under the applied query once, so a search string changes
		// nothing about it: the applied entry of the menu alone decides whether it stays. Replaced where it stands
		// while its time stays, moved to the place of a new time otherwise.
		applyRowOnScreen(row: CallListRow, filter: CallListFilterType): void
		{
			if (!matchesCallListFilter(row, filter))
			{
				this.takeRowsOffByFeed([row.id]);

				return;
			}

			const replacement = this.lowerSeenByUs(row);
			const current = this.rows.find((item: CallListRow): boolean => item.id === row.id);
			const hasMoved = current !== undefined && row.statusTime !== null && secondOf(row) !== secondOf(current);

			if (!hasMoved)
			{
				this.rows = this.rows.map(
					(item: CallListRow): CallListRow => (item.id === row.id ? replacement : item),
				);

				return;
			}

			if (this.isLeftToNextPage(row))
			{
				// Kept where it stood until the page on its way lands: taken off now, the row would be lost to a page
				// read before the change, and a page read after it brings the row under a known id.
				if (this.isLoadingNextPage)
				{
					this.feedQueue.push({ kind: 'updated', row });

					return;
				}

				this.takeRowsOffByFeed([row.id]);

				return;
			}

			this.rows = placedAmong(replacement, this.rows.filter((item: CallListRow): boolean => item.id !== row.id));
		},

		// The next page starts after the cursor and brings a record below it itself, in its place: put into the list
		// now, the record would stand above the rows of that page. Measured against the cursor and not the bottom row:
		// the feed takes rows off the bottom while the cursor stays, and a record between the two comes with no page.
		isLeftToNextPage(row: CallListRow): boolean
		{
			const cursor = this.cursor;

			return this.hasMore && cursor !== null && !goesBefore(row, positionOf(cursor));
		},

		// The rows an event belongs on top of are on their way. Behind an event held for a next page the others wait
		// too: applied at once, a deletion would be overtaken by the very row it deleted.
		// Deliberate: with nothing held, a counter during a next page applies at once. That page may have been read
		// by the server before the counter and bring a circle, which goes off once the row is shown; when the server
		// read the page is not known to the client.
		isFeedHeldBack(): boolean
		{
			return this.isLoading
				|| this.isReloading
				|| (this.isLoadingNextPage && this.feedQueue.length > 0)
			;
		},

		// The one way an event takes rows off: the list hears of each while the rows still hold all of them, and the
		// rows are filtered and written once for the whole batch. A batch of none leaves the list as it was.
		takeRowsOffByFeed(rowIds: number[]): void
		{
			if (rowIds.length === 0)
			{
				return;
			}

			rowIds.forEach((rowId: number): void => {
				this.feedListener?.onRowRemoved(rowId);
			});

			const leaving = new Set(rowIds);

			this.rows = this.rows.filter((item: CallListRow): boolean => !leaving.has(item.id));
		},

		drainFeedQueue(): void
		{
			const events = this.feedQueue;

			// Taken away before the first one is applied: an event the applying puts back is not walked over twice.
			this.feedQueue = [];

			events.forEach((event: CallHistoryFeedEvent): void => {
				if (event.kind === 'counter')
				{
					this.applyCounterUpdate(event.counterValue, event.rowIds, { isFromQueue: true });

					return;
				}

				if (event.kind === 'deleted')
				{
					this.applyRowsDeleted(event.rowIds);

					return;
				}

				if (event.kind === 'added')
				{
					this.applyRowAdded(event.row);

					return;
				}

				this.applyRowUpdated(event.row);
			});
		},

		// A load of the reader replaces the applied query, and with it a refresh on its way: the adapter closes the
		// request of the refresh, whose promise never settles, so its marks are put out here or by nobody.
		putOutFeedRefresh(): void
		{
			this.isRefreshingFromFeed = false;
			this.needsAnotherRefresh = false;
			this.needsRefreshAfterNextPage = false;
			this.loadAskedByFeed = false;
		},

		/**
		 * The queue after a load of the reader: reached only by the request whose snapshot is still the applied one,
		 * and after its flag is down -- an event applied under the flag would go straight back into the queue.
		 *
		 * An answer carries the truth of the server, so the marks made before the request go, but after the queue: the
		 * events held back belong to the moment the marks were made. A mark made while the request was on its way
		 * stays: the server may have read the answer before it heard of the mark. On refusal, counters still apply to
		 * retained rows.
		 */
		settleFeedQueueOfReader(isRefused: boolean): void
		{
			const marksBeforeLoad = this.seenByUsBeforeLoad;

			this.seenByUsBeforeLoad = null;

			if (isRefused)
			{
				this.feedQueue = this.feedQueue.filter((event: CallHistoryFeedEvent): boolean => event.kind === 'counter');
				this.drainFeedQueue();

				return;
			}

			this.drainFeedQueue();
			marksBeforeLoad?.forEach((rowId: number): void => {
				this.seenByUs.delete(rowId);
			});
		},

		// Taken when a load of the reader sets off. A load replacing one on its way keeps the moment of the first: the
		// marks made since then were made while a request was on its way all the same.
		rememberMarksBeforeLoad(): void
		{
			if (this.seenByUsBeforeLoad === null)
			{
				this.seenByUsBeforeLoad = new Set(this.seenByUs);
			}
		},

		// As many rows as the list shows and never fewer than a page: a list that found three records under a search
		// would ask for three, and a fourth matching record would not fit into the answer. A window above the ceiling
		// of the port is asked for by its top alone (refreshFromFeed()).
		refreshWindowSize(): number
		{
			return Math.max(this.rows.length, PAGE_SIZE);
		},

		/**
		 * Never under a load of the reader or a next page on its way: the refresh walks the path of a reload, and its
		 * window would replace a list measured before that page landed. A refresh turned away by a next page is not
		 * lost: refreshFromFeed() asks for it once that page has landed.
		 */
		canRefreshFromFeed(): boolean
		{
			return this.gateway !== null
				&& !this.isLoading
				&& !this.isReloading
				&& !this.isLoadingNextPage
			;
		},

		/**
		 * Asks the journal again for the list the screen stands on, on behalf of an event the screen cannot judge. A
		 * request of its own and not a load of the reader: it runs under the flag of the load, which the skeleton, the
		 * voice and the focus of the list do not follow, touches no strip of a refusal, and its refusal says nothing --
		 * the reader made no move here.
		 *
		 * A window within the ceiling of the port replaces the list together with its cursor. Above the ceiling the top
		 * of the window is asked for -- the journal goes newest first, so a new record comes there -- and the rows held
		 * below the answer stay in their order, the cursor and the end of the journal with them: a cut answer must not
		 * take away rows the reader holds.
		 */
		async refreshFromFeed(): Promise<void>
		{
			// the applied query and never the choice of the header: the field is written on every keystroke
			const query = this.appliedQuery;
			const gateway = this.gateway;

			if (query === null || gateway === null)
			{
				return;
			}

			// One refresh at a time, and everything that asked meanwhile is worth exactly one more.
			if (this.isRefreshingFromFeed)
			{
				this.needsAnotherRefresh = true;

				return;
			}

			// Kept by the action itself: the chained refresh below answers to no caller. A next page on its way puts
			// the refresh off until it lands; any other reason costs the event that asked and nothing more.
			if (!this.canRefreshFromFeed())
			{
				if (this.isLoadingNextPage)
				{
					this.needsRefreshAfterNextPage = true;
				}

				return;
			}

			// What the answer holds and these do not is what appeared for the reader. A row the answer leaves out is
			// not counted: pushed out of the window or out of the search, nothing here tells the two apart.
			const idsBefore = new Set(this.rows.map((row: CallListRow): number => row.id));
			const windowSize = this.refreshWindowSize();
			const isWholeWindow = windowSize <= gateway.maxPageSize;
			const limit = isWholeWindow ? windowSize : gateway.maxPageSize;

			this.isRefreshingFromFeed = true;
			this.isLoading = true;
			this.loadAskedByFeed = true;

			let page: CallHistoryPage | null = null;

			try
			{
				page = await gateway.fetchPage(pageQueryOf(query, null, limit));
			}
			catch
			{
				// the rows stay where they are, and the events held back are applied over them below
			}

			// A load of the reader replaced the query meanwhile: it took the flag of the load over
			// and put the marks out.
			if (this.appliedQuery !== query)
			{
				return;
			}

			try
			{
				if (page !== null)
				{
					// The server has not heard of the marking of this screen yet:
					// what was read here keeps the circle off.
					const answered = page.rows.map((row: CallListRow): CallListRow => this.lowerSeenByUs(row));

					if (isWholeWindow)
					{
						this.rows = answered;
						this.cursor = page.cursor;
						this.hasMore = page.hasMore;
					}
					else
					{
						this.rows = answerOverHeldRows(answered, this.rows);
					}

					this.hasAnswered = true;
					this.loadedQuery = query;
				}

				this.isLoading = false;

				// Counted before the queue is taken apart: every event the drain applies tells of itself.
				const added = this.rows.filter((row: CallListRow): boolean => !idsBefore.has(row.id)).length;

				if (added > 0)
				{
					this.feedListener?.onRowsAdded(added);
				}

				this.drainFeedQueue();
			}
			finally
			{
				// Down after the drain: every event it applies asks for a refresh, and all of them are worth one more.
				this.isRefreshingFromFeed = false;

				if (this.needsAnotherRefresh)
				{
					this.needsAnotherRefresh = false;

					void this.refreshFromFeed();
				}
			}
		},
	},
});
