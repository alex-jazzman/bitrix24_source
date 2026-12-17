import { CallListFilter, type CallListFilterType } from './call-list-enums';
import { CallDirection, CallOutcome, type CallListRow } from './call-list-row';

// The client half of the rule of the menu: which rows an item keeps. The other half turns the same item into the
// parameters of the request and belongs to the adapter of the journal; a guard of the composition root holds the two
// on one answer.
//
// A side is read off the direction of the row, the field the server selects by. The missed calls stay on the outcome:
// they reach the server as a status of their own. The missed outcome in the branches of a side mirrors the exclusion
// the request carries beside the side, and names the same set - mapOutcome() gives it to the missed status alone.
//
// Decides the fate of a row brought by a live event. A page the server answered never passes through it: a page the
// client shortened would read to the list as the end of the journal.
export function matchesCallListFilter(row: CallListRow, filter: CallListFilterType): boolean
{
	const isMissed = row.outcome === CallOutcome.Missed;

	switch (filter)
	{
		case CallListFilter.Outgoing:
			return row.direction === CallDirection.Outgoing && !isMissed;
		case CallListFilter.Incoming:
			return row.direction === CallDirection.Incoming && !isMissed;
		case CallListFilter.Missed:
			return isMissed;
		default:
			return true;
	}
}
