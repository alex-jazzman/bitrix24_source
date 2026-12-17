import { type CallListFilterType } from './call-list-enums';
import { type CallListRow } from './call-list-row';

// The port of the call journal: the view layer declares what it needs, the composition root
// decides who satisfies it.

// The position a next page starts after: the pair the journal is sorted by. lastStatusTime is the
// string of the answer as it came; parsing it and writing it back would move the position.
export type CallHistoryCursor = {
	lastId: number;
	lastStatusTime: string;
};

export type CallHistoryQuery = {
	filter: CallListFilterType;
	// Trimmed before it gets here, an adapter passes it on as it is; an empty string is no search.
	search: string;
	// null asks for the first page
	cursor: CallHistoryCursor | null;
	limit: number;
};

export type CallHistoryPage = {
	rows: CallListRow[];
	// position of the next page; null when there is none
	cursor: CallHistoryCursor | null;
	hasMore: boolean;
};

export type CallHistoryGateway = {
	fetchPage: (query: CallHistoryQuery) => Promise<CallHistoryPage>;
	// The largest limit the source takes without cutting it down. The number belongs to a foreign contract and
	// stays the knowledge of the adapter, but not its secret: a window asked above it would come back shorter
	// than the list it replaces, and the screen has to know that before it asks.
	maxPageSize: number;
	// Closes the requests on their way, whichever path they went by. Their promises never settle: whoever asked
	// is leaving. Nothing on its way is nothing to do.
	closePendingRequests: () => void;
};
