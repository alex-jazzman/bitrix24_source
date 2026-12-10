/* eslint-disable */
type CalendarDay = {
	year: number;
	month: number;
	day: number;
};

declare namespace BX.Messenger.v2.Lib {
	const defaultSendAt: () => number;

	const fromPickerDate: (pickerDate: Date) => number;

	const isValid: (utcSeconds: number) => boolean;

	const maxSendAt: () => number;

	const minSendAt: () => number;

	const presetInHour: () => number;

	const presetTomorrowEvening: () => number;

	const presetTomorrowMorning: () => number;

	const toPickerDate: (utcSeconds: number) => Date;

	const isScheduledMessageAvailable: (dialogId: string) => boolean;

	const correctedSendAtInHour: (sendAt: number, hour: number) => number | null;

	const correctedSendAtOnDay: (sendAt: number, calendarDay: CalendarDay) => number | null;

	const isHourAvailable: (sendAt: number, hour: number) => boolean;

	const isMinuteAvailable: (sendAt: number, minute: number) => boolean;
}
