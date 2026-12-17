import { type CallListRow } from './call-list-row';

// The port of the live feed of the journal: the view layer declares what it needs, the composition root decides who
// satisfies it. Kept apart from CallHistoryGateway on purpose: there a request is answered once, here callbacks
// arrive until the subscription is dropped. What it hands out is a ready CallListRow, so the shape of the contract
// behind it stays outside the view.

/**
 * The counter of the section as the server has just recounted it, and the records whose sign the same operation took
 * off. The identifiers arrive already read into the numbers the row model tells rows apart by.
 *
 * The list is allowed to be empty while the value is zero: part of the places that publish the counter send no list
 * at all, and such an event still means "nothing is left unseen".
 */
export type CallLogCounterUpdate = {
	counterValue: number;
	rowIds: number[];
};

export type CallLogFeedHandlers = {
	onRowAdded: (row: CallListRow) => void;
	onRowUpdated: (row: CallListRow) => void;
	onCounterUpdate: (update: CallLogCounterUpdate) => void;
	// the records the journal has deleted, read into the numbers the rows are told apart by; never an empty list
	onRowsDeleted: (rowIds: number[]) => void;
};

export type CallLogFeed = {
	// returns the way to drop the subscription; whoever subscribed owns its lifetime
	subscribe: (handlers: CallLogFeedHandlers) => () => void;
};
