/* eslint-disable */
type CalendarDay = string;

type DayAvailabilityRestResult = {
	days: CalendarDay[];
	firstAvailableDate: CalendarDay | null;
	lastAvailableDate: CalendarDay | null;
};

/**
 * Both fields null means the server answer broke the contract: no server code fits it, so it is shown
 * as the general failure.
 */
type ResolveDateResult = {
	message: ResolvedDate | null;
	errorCode: RequestErrorCode;
};

type ResolvedDate = {
	messageId: number;
	date: CalendarDay;
};

type RequestErrorCode = string | number | null;

declare namespace BX.Messenger.v2.Service {
	/**
	 * Stateless on purpose: which pick is still the current one is known where the picking is owned, so
	 * nothing is counted and nothing is cancelled here.
	 */
	class DateNavigationService {
		/** Rejects on failure, unlike resolveDate: a calendar decides what a refused page costs it. */
		static getCalendar(dialogId: string, from: CalendarDay, to: CalendarDay): Promise<DayAvailabilityRestResult>;
		/** The server answers the nearest day having messages, which is not always the day that was picked. */
		static resolveDate(dialogId: string, date: CalendarDay): Promise<ResolveDateResult>;
	}
}
