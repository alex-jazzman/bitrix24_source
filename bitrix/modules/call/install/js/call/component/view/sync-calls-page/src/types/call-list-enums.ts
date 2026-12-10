// A point of the filter menu as the list names it. A domain value, not the shape of the request:
// turning a point into the parameters of the journal is the job of the adapter behind the port.
export const CallListFilter = {
	All: 'all',
	Incoming: 'incoming',
	Outgoing: 'outgoing',
	Missed: 'missed',
} as const;

export type CallListFilterType = typeof CallListFilter[keyof typeof CallListFilter];
