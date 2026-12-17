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

// Side of the owner of the record in the call. A domain value as well: the mapper reads it from the
// type of the record, never from its status.
export const CallDirection = {
	Incoming: 'incoming',
	Outgoing: 'outgoing',
} as const;

export type CallDirectionType = typeof CallDirection[keyof typeof CallDirection];

// Kind of call, told apart by the source of the record and the type of its chat. It picks what the row
// does when chosen; the avatar is drawn by the picture and the color the row carries, not by this.
export const CallKind = Object.freeze({
	Chat: 'chat',
	Conference: 'conference',
	Telephony: 'telephony',
});

export type CallKindType = typeof CallKind[keyof typeof CallKind];

export type CallParticipant = {
	id: number;
	name: string;
	avatar: string | null;
	color: string | null;
};

// The single shape of a list row: the store and the components take it from here.
// The row keeps a date and a number, not ready captions.
export type CallListRow = {
	id: number;
	kind: CallKindType;
	direction: CallDirectionType;
	outcome: CallOutcomeType;
	title: string;
	// null when the date could not be read, and then no time is drawn
	statusTime: Date | null;
	// seconds; null when there is no duration at all
	duration: number | null;
	avatar: string | null;
	color: string | null;
	// the faces the journal sent along with the row, a part of the roster or the whole of it
	participants: CallParticipant[];
	// the whole number of participants; zero when the server sent none, as for a private chat
	participantsTotal: number;
	hasFollowUp: boolean;
	// a missed call the owner has not looked at yet; the server sets it on missed records only
	isUnseen: boolean;
	// null when the record has no chat to open
	dialogId: string | null;
	// the number of the other party of a telephony call as the server wrote it, never formatted here;
	// null for every other kind and when the server sent no number at all
	phoneNumber: string | null;
	// the session of the call, the key of its roster; the id of the row points at the record instead
	sourceCallId: number;
	// the uuid of the call, the key a running call finds its row by; null for telephony and for a call without one
	callUuid: string | null;
};
