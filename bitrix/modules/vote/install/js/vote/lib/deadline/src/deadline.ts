export const DeadlineType = Object.freeze({
	none: 'none',
	hour: 'hour',
	endOfDay: 'end_of_day',
	day: 'day',
	threeDays: 'three_days',
	week: 'week',
	custom: 'custom',
});

export type DeadlineTypeValue = typeof DeadlineType[keyof typeof DeadlineType];

const HOUR_MS = 60 * 60 * 1000;

const PRESET_HOURS: { [type: string]: number } = {
	[DeadlineType.hour]: 1,
	[DeadlineType.day]: 24,
	[DeadlineType.threeDays]: 72,
	[DeadlineType.week]: 168,
};

const ISO_STRING_END_OF_SECONDS = 19;
const RFC3339_UTC_OFFSET = '+00:00';

const getEndOfDay = (now: Date): Date => {
	return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
};

export const calculateDeadline = (type: string, now: Date, customDate: Date | null = null): Date | null => {
	if (type === DeadlineType.endOfDay)
	{
		return getEndOfDay(now);
	}

	if (type === DeadlineType.custom)
	{
		return customDate;
	}

	const hours = PRESET_HOURS[type];
	if (hours)
	{
		return new Date(now.getTime() + hours * HOUR_MS);
	}

	return null;
};

export const isCustomDeadlineValid = (date: Date | null | undefined, now: Date): boolean => {
	if (!(date instanceof Date) || Number.isNaN(date.getTime()))
	{
		return false;
	}

	const maxDate = new Date(now.getTime());
	maxDate.setFullYear(now.getFullYear() + 1);

	return date.getTime() > now.getTime() && date.getTime() <= maxDate.getTime();
};

// the picker keeps the chosen wall time in the UTC fields of its value
export const fromPickerDate = (pickerDate: Date): Date => {
	return new Date(
		pickerDate.getUTCFullYear(),
		pickerDate.getUTCMonth(),
		pickerDate.getUTCDate(),
		pickerDate.getUTCHours(),
		pickerDate.getUTCMinutes(),
		0,
		0,
	);
};

export const toRfc3339 = (date: Date): string => {
	return `${date.toISOString().slice(0, ISO_STRING_END_OF_SECONDS)}${RFC3339_UTC_OFFSET}`;
};
