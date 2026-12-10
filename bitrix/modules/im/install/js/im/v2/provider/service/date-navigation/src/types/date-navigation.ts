export type CalendarDay = string; // 'YYYY-MM-DD'

// One calendar page: days having messages inside the window asked about, plus both ends of the
// visible history. A chat with no visible history has no ends.
export type DayAvailabilityRestResult = {
	days: CalendarDay[],
	firstAvailableDate: CalendarDay | null,
	lastAvailableDate: CalendarDay | null,
};

export type ResolvedDate = {
	messageId: number,
	date: CalendarDay,
};

// Server error code as it came from the transport, null when the request failed without one.
export type RequestErrorCode = string | number | null;

/**
 * Both fields null means the server answer broke the contract: no server code fits it, so it is shown
 * as the general failure.
 */
export type ResolveDateResult = {
	message: ResolvedDate | null,
	errorCode: RequestErrorCode,
};
