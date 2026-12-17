// The shape of the raw answer of call.CallLog.list, and the only place in the code that knows it:
// neither the store nor the components see it, the mapper turns it into the row model. Only the
// fields something here reads are declared; the answer carries more.

// Common part of a journal item, the one CallLogService::formatCallLog() builds.
type CallLogRawItemBase = {
	id: number;
	// the session of the call, not the record: the roster of the call is asked by it
	sourceCallId: number;
	// the uuid of the call, on the top level and not in callData: an attribute of the call, not of its chat;
	// null for telephony and for a call without one, and an older server does not send it at all
	callUuid?: string | null;
	// role of the user in the call: initiated, answered, missed, declined
	status: string;
	// DateTime::ATOM with an offset, for example 2026-08-14T14:40:59+02:00
	statusTime: string;
	// direction as the server computed it: incoming or outgoing
	type: string;
	// a missed call the user has not looked at yet: always sent, true only on a missed record
	isUnseen?: boolean;
};

export type CallLogRawParticipant = {
	id: number;
	name: string;
	// the same empty values as the picture and the color of a chat
	avatar: string;
	color: string;
};

export type CallLogRawChatData = {
	chatId: number;
	// the server puts Untitled Chat here when the chat has no name of its own
	title: string;
	// an empty picture arrives as a path to blank.gif or blank.svg, or as an empty string
	avatar: string;
	color: string;
	duration: number;
	dialogId: string;
	chatType: 'private' | 'group' | 'videoconf';
	// the server puts the roster and its size on a group chat and a conference only
	participants?: CallLogRawParticipant[];
	participantsTotal?: number;
	hasFollowUp?: boolean;
};

export type CallLogRawTelephonyData = {
	duration: number;
	// an absent number arrives as an empty string instead of going missing
	phoneNumber: string;
	// name of the subscriber; the server writes Unknown when it has none
	displayName?: string;
};

// An empty array comes back from getCallData() when there is no data behind the record: the chat
// is gone, the module is not installed, there is no statistic. Such callData has no field at all.
export type CallLogRawEmptyData = Record<string, never>;

type CallLogRawChatItem = CallLogRawItemBase & {
	sourceType: 'call';
	callData: CallLogRawChatData | CallLogRawEmptyData;
};

type CallLogRawTelephonyItem = CallLogRawItemBase & {
	sourceType: 'voximplant';
	callData: CallLogRawTelephonyData | CallLogRawEmptyData;
};

// Discriminated by sourceType on the top level of the record, so narrowing is the job of the
// compiler, with no type assertions.
export type CallLogRawItem = CallLogRawChatItem | CallLogRawTelephonyItem;

// A push event of the journal: the record of the answer and what only the event carries. Both ways of reading
// the journal go through one mapper, so the record of an event is composed of the item, not declared anew.
export type CallLogPushItem = CallLogRawItem & {
	// the recipient of the event; the row model does not carry it
	userId: number;
	// the status the record held before the change; only Call::callLogUpdate carries it
	oldStatus?: string;
};

// The useful part of the answer, the one the action puts into the envelope of main.core.
export type CallLogListPayload = {
	calls: CallLogRawItem[];
	// counter of the section; nothing on this page reads it
	missedCounter: number;
};
