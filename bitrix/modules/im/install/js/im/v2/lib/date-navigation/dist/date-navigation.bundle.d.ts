/* eslint-disable */
type DateCalendarOptions = {
	bindElement: HTMLElement;
	dialogId: string;
	selectedDate?: BX.Messenger.v2.Service.CalendarDay | '';
	viewDate?: BX.Messenger.v2.Service.CalendarDay | '';
	onDaySelect: (payload: {
		date: BX.Messenger.v2.Service.CalendarDay;
	}) => void;
	onClose: () => void;
};

declare namespace BX.Messenger.v2.Lib {
	/**
	 * A picker whose days are lit up by the answers of the server. Every page is asked about once, and
	 * nothing the answers brought outlives one opening.
	 */
	class DateCalendar {
		constructor(options: DateCalendarOptions);
		show(): void;
		destroy(): void;
	}

	/**
	 * Read into local midnight: new Date(key) would read the key as UTC and name the previous day west of
	 * Greenwich. An unreadable key gives null, and the analytics label is dropped instead of sent broken.
	 */
	const parseCalendarDay: (day: BX.Messenger.v2.Service.CalendarDay) => Date | null;
}
