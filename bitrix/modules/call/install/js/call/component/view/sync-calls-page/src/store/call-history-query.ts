import { CallListFilter, type CallListFilterType } from '../types/call-list-enums';

// A query of the journal as the store writes it down. A page takes its filter and search from such a
// snapshot and never from the header: the choice there may move on while a page is on its way.
export type CallHistoryQuerySnapshot = {
	filter: CallListFilterType;
	search: string;
};

// The search as the journal sees it, and the only place it is trimmed: the port takes it already
// trimmed, so no adapter repeats the work. Whether a filled string narrows anything is answered by
// the source behind the port.
export function appliedSearch(search: string): string
{
	return search.trim();
}

export function isSameQuery(left: CallHistoryQuerySnapshot, right: CallHistoryQuerySnapshot): boolean
{
	return left.filter === right.filter && appliedSearch(left.search) === appliedSearch(right.search);
}

// An empty answer to a narrowed query means nothing was found, not that the journal is empty.
export function isNarrowedQuery(query: CallHistoryQuerySnapshot): boolean
{
	return query.filter !== CallListFilter.All || appliedSearch(query.search) !== '';
}
