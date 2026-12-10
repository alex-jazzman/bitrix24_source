// The shape of the raw answer of call.CallLog.list, and the only place in the code that knows it:
// neither the store nor the components see it, the mapper turns it into the row model. Only the
// fields something here reads are declared; the answer carries more.

// Common part of a journal item, the one CallLogService::formatCallLog() builds.
type CallLogRawItemBase = {
	id: number;
	// role of the user in the call: initiated, answered, missed, declined
	status: string;
	// DateTime::ATOM with an offset, for example 2026-08-14T14:40:59+02:00
	statusTime: string;
	// direction as the server computed it: incoming or outgoing
	type: string;
};

export type CallLogRawChatData = {
	chatId: number;
	// the server puts Untitled Chat here when the chat has no name of its own
	title: string;
	// an empty picture arrives as a path to blank.gif or blank.svg, or as an empty string
	avatar: string;
	color: string;
	duration: number;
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

// The useful part of the answer, the one the action puts into the envelope of main.core.
export type CallLogListPayload = {
	calls: CallLogRawItem[];
	// counter of the section; nothing on this page reads it
	missedCounter: number;
};
