import {
	type CallListRow,
	type CallLogFeed,
	type CallLogFeedHandlers,
} from 'call.component.view.sync-calls-page';

/**
 * A decorator over the port of the feed: a record reaches the store first and the observer right after, so the
 * observer reads the rows the store has already put it into, or kept it out of. The counter, the deletion and the
 * unsubscription pass through as they are.
 */
export function observeFeed(feed: CallLogFeed, onRecord: (row: CallListRow) => void): CallLogFeed
{
	return {
		subscribe: (handlers: CallLogFeedHandlers): (() => void) => feed.subscribe({
			onRowAdded: (row: CallListRow): void => {
				handlers.onRowAdded(row);
				onRecord(row);
			},
			onRowUpdated: (row: CallListRow): void => {
				handlers.onRowUpdated(row);
				onRecord(row);
			},
			onCounterUpdate: handlers.onCounterUpdate,
			onRowsDeleted: handlers.onRowsDeleted,
		}),
	};
}
