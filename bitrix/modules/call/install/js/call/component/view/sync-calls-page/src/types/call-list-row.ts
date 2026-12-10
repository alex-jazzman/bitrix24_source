// Outcome of a call as the row names it. These are domain values, not the shape of the server
// response: turning a status of the journal into an outcome is the job of the mapper.
export const CallOutcome = Object.freeze({
	Answered: 'answered',
	Missed: 'missed',
	Declined: 'declined',
	Completed: 'completed',
	NoAnswer: 'noAnswer',
});

export type CallOutcomeType = typeof CallOutcome[keyof typeof CallOutcome];

// The single shape of a list row: the store and the components take it from here.
// The row keeps a date and a number, not ready captions.
export type CallListRow = {
	id: number;
	outcome: CallOutcomeType;
	title: string;
	// null when the date could not be read, and then no time is drawn
	statusTime: Date | null;
	// seconds; null when there is no duration at all
	duration: number | null;
	avatar: string | null;
	color: string | null;
	hasFollowUp: boolean;
};
