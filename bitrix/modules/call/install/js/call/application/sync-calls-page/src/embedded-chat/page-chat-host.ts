import { Type } from 'main.core';
import { type Pinia } from 'ui.vue3.pinia';

import {
	CallKind,
	useCallHistoryStore,
	useSyncCallsPageStore,
	type CallListRow,
} from 'call.component.view.sync-calls-page';
import {
	type EmbeddedCallKey,
	type EmbeddedCallWatchOutcome,
	type EmbeddedChatHost,
} from 'call.lib.embedded-chat-host';

// The embedded chat of the calls page as the call manager sees it, over the stores of the page: the row of a call is
// looked up among the loaded rows and shown by selecting it. The filter and the search are never touched.

export type PageChatHost = {
	port: EmbeddedChatHost;
	// a record of the journal, handed over after the store has taken it (observeFeed())
	onRecord(row: CallListRow): void;
	dispose(): void;
};

export type PageChatHostOptions = {
	// a slider of the portal over the page hides the column; asked on every call, the stack changes on its own
	isPageCovered: () => boolean;
};

type Selection = {
	rowId: number | null;
	dialogId: string | null;
};

type Watch = {
	key: EmbeddedCallKey;
	onOutcome: (outcome: EmbeddedCallWatchOutcome) => void;
	// The choice as the host last left it: a change the host did not make is the reader's own.
	knownSelection: Selection;
	// a record of the call has reached the store, so the store has had its say on it
	hasRecord: boolean;
};

type SyncCallsPageStore = ReturnType<typeof useSyncCallsPageStore>;
type CallHistoryStore = ReturnType<typeof useCallHistoryStore>;

// The uuid decides whenever both sides carry one. The id of the legacy engine is the session of the call, and a row of
// telephony carries the session of another system under the same name.
function isRowOfCall(row: CallListRow, key: EmbeddedCallKey): boolean
{
	if (key.uuid !== null && row.callUuid !== null)
	{
		return row.callUuid === key.uuid;
	}

	return key.id !== null && row.kind !== CallKind.Telephony && row.sourceCallId === key.id;
}

/**
 * Never by the dialog: an older row of the same chat is another call.
 */
export function findRowOfCall(rows: CallListRow[], key: EmbeddedCallKey): CallListRow | null
{
	return rows.find((row: CallListRow): boolean => isRowOfCall(row, key)) ?? null;
}

function selectionOf(store: SyncCallsPageStore): Selection
{
	return { rowId: store.selectedRowId, dialogId: store.selectedDialogId };
}

function isSameSelection(left: Selection, right: Selection): boolean
{
	return left.rowId === right.rowId && left.dialogId === right.dialogId;
}

function isListRefused(store: CallHistoryStore): boolean
{
	return store.hasError || store.hasReloadError;
}

// Whatever the store does about a record is over: nothing is loaded or reloaded, no refresh of the feed is on its
// way or put off until a next page lands, and no event waits in the queue.
function hasStoreSettled(store: CallHistoryStore): boolean
{
	return !store.isLoading
		&& !store.isReloading
		&& !store.isRefreshingFromFeed
		&& !store.needsRefreshAfterNextPage
		&& store.feedQueue.length === 0
	;
}

/**
 * The stores are taken from the pinia on every call: the host is created before the application the pinia is
 * installed into.
 */
class PageChatHostAdapter
{
	#pinia: Pinia;
	#isPageCovered: () => boolean;
	#watches: Set<Watch> = new Set();
	#stopObserving: (() => void) | null = null;
	#isTakenDown: boolean = false;

	constructor(pinia: Pinia, options: PageChatHostOptions)
	{
		this.#pinia = pinia;
		this.#isPageCovered = options.isPageCovered;
	}

	getEmbeddedDialogId(): string | null
	{
		return this.#isTakenDown ? null : this.#pageStore().selectedDialogId;
	}

	isEmbeddedChatVisible(): boolean
	{
		return !this.#isTakenDown && !this.#isPageCovered();
	}

	showCall(key: EmbeddedCallKey): boolean
	{
		if (this.#isTakenDown)
		{
			return false;
		}

		const row = findRowOfCall(this.#historyStore().rows, key);

		if (row === null || !Type.isStringFilled(row.dialogId))
		{
			return false;
		}

		this.#selectRowOfCall(row);

		return true;
	}

	watchCall(key: EmbeddedCallKey, onOutcome: (outcome: EmbeddedCallWatchOutcome) => void): () => void
	{
		if (this.#isTakenDown)
		{
			onOutcome('refused');

			return (): void => {};
		}

		const watch: Watch = { key, onOutcome, knownSelection: selectionOf(this.#pageStore()), hasRecord: false };

		this.#watches.add(watch);
		// the outcome may be known at once: the row is loaded already, or the list stands refused
		this.#settle(watch);

		if (this.#watches.has(watch))
		{
			this.#observe();
		}

		return (): void => {
			this.#forget(watch);
		};
	}

	onRecord(row: CallListRow): void
	{
		for (const watch of this.#watches)
		{
			if (isRowOfCall(row, watch.key))
			{
				watch.hasRecord = true;
			}
		}

		this.#settleAll();
	}

	// a host taken down tells no dialog, shows nothing and refuses every watch, a later one too
	takeDown(): void
	{
		this.#isTakenDown = true;

		[...this.#watches].forEach((watch: Watch): void => this.#finish(watch, 'refused'));
	}

	#pageStore(): SyncCallsPageStore
	{
		return useSyncCallsPageStore(this.#pinia);
	}

	#historyStore(): CallHistoryStore
	{
		return useCallHistoryStore(this.#pinia);
	}

	// The other watches learn of the choice the host made, so it never reads to them as a move of the reader.
	#selectRowOfCall(row: CallListRow): void
	{
		const store = this.#pageStore();

		store.selectRow(row.id, row.dialogId);

		const selection = selectionOf(store);

		for (const watch of this.#watches)
		{
			watch.knownSelection = selection;
		}
	}

	#settle(watch: Watch): void
	{
		if (!isSameSelection(selectionOf(this.#pageStore()), watch.knownSelection))
		{
			this.#finish(watch, 'refused');

			return;
		}

		const history = this.#historyStore();
		const row = findRowOfCall(history.rows, watch.key);

		if (row !== null)
		{
			this.#finishOnRow(watch, row);

			return;
		}

		if (isListRefused(history))
		{
			this.#finish(watch, 'refused');

			return;
		}

		// The store settled on its list without the record: the entry of the menu or the search left it out.
		if (watch.hasRecord && hasStoreSettled(history))
		{
			this.#finish(watch, 'refused');
		}
	}

	#finishOnRow(watch: Watch, row: CallListRow): void
	{
		if (!Type.isStringFilled(row.dialogId))
		{
			this.#finish(watch, 'refused');

			return;
		}

		this.#selectRowOfCall(row);
		this.#finish(watch, 'shown');
	}

	// Walks a copy: a watch the walk finishes leaves the set, and an outcome may start another one.
	#settleAll(): void
	{
		[...this.#watches].forEach((watch: Watch): void => {
			if (this.#watches.has(watch))
			{
				this.#settle(watch);
			}
		});
	}

	// Forgotten before the outcome is told: whoever hears it may stop the watch or start a new one right there.
	#finish(watch: Watch, outcome: EmbeddedCallWatchOutcome): void
	{
		if (this.#forget(watch))
		{
			watch.onOutcome(outcome);
		}
	}

	#forget(watch: Watch): boolean
	{
		if (!this.#watches.delete(watch))
		{
			return false;
		}

		if (this.#watches.size === 0)
		{
			this.#stopObserving?.();
			this.#stopObserving = null;
		}

		return true;
	}

	// Detached: a watch may be started inside the scope of a component that leaves before the watch ends.
	#observe(): void
	{
		if (this.#stopObserving !== null)
		{
			return;
		}

		const options = { detached: true };
		const settleAll = (): void => this.#settleAll();
		const drops = [
			this.#historyStore().$subscribe(settleAll, options),
			this.#pageStore().$subscribe(settleAll, options),
		];

		this.#stopObserving = (): void => {
			drops.forEach((drop: () => void): void => drop());
		};
	}
}

export function createPageChatHost(pinia: Pinia, options: PageChatHostOptions): PageChatHost
{
	const adapter = new PageChatHostAdapter(pinia, options);

	return {
		port: {
			getEmbeddedDialogId: (): string | null => adapter.getEmbeddedDialogId(),
			isEmbeddedChatVisible: (): boolean => adapter.isEmbeddedChatVisible(),
			showCall: (key: EmbeddedCallKey): boolean => adapter.showCall(key),
			watchCall: (key: EmbeddedCallKey, onOutcome: (outcome: EmbeddedCallWatchOutcome) => void): () => void => {
				return adapter.watchCall(key, onOutcome);
			},
		},
		onRecord: (row: CallListRow): void => adapter.onRecord(row),
		dispose: (): void => adapter.takeDown(),
	};
}
