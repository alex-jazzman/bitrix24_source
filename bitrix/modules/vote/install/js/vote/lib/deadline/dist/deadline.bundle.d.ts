/* eslint-disable */
type DeadlineTypeValue = typeof BX.Vote.Lib.Deadline.DeadlineType[keyof typeof BX.Vote.Lib.Deadline.DeadlineType];

declare namespace BX.Vote.Lib.Deadline {
	const DeadlineType: Readonly<{
		none: "none";
		hour: "hour";
		endOfDay: "end_of_day";
		day: "day";
		threeDays: "three_days";
		week: "week";
		custom: "custom";
	}>;

	const calculateDeadline: (type: string, now: Date, customDate?: Date | null) => Date | null;

	const isCustomDeadlineValid: (date: Date | null | undefined, now: Date) => boolean;

	const fromPickerDate: (pickerDate: Date) => Date;

	const toRfc3339: (date: Date) => string;
}
