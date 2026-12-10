import { fromPickerDate, isValid, maxSendAt, minSendAt, toPickerDate } from './portal-time';

const LAST_MINUTE_OF_HOUR = 59;
const SECONDS_IN_MINUTE = 60;

export type CalendarDay = {
	year: number;
	month: number;
	day: number;
};

type WallTime = CalendarDay & {
	hour: number;
	minute: number;
};

const DAY_PARTS: Array<keyof WallTime> = ['year', 'month', 'day'];
const HOUR_PARTS: Array<keyof WallTime> = [...DAY_PARTS, 'hour'];

const wallTimeOf = (utcSeconds: number): WallTime => {
	const portalDate = toPickerDate(utcSeconds);

	return {
		year: portalDate.getFullYear(),
		month: portalDate.getMonth(),
		day: portalDate.getDate(),
		hour: portalDate.getHours(),
		minute: portalDate.getMinutes(),
	};
};

const momentOf = (wallTime: WallTime): number => {
	const { year, month, day, hour, minute } = wallTime;

	return fromPickerDate(new Date(Date.UTC(year, month, day, hour, minute)));
};

const momentAt = (sendAt: number, hour: number, minute: number): number => {
	return momentOf({ ...wallTimeOf(sendAt), hour, minute });
};

const closestInWindow = (utcSeconds: number): number => {
	const firstMinute = Math.ceil(minSendAt() / SECONDS_IN_MINUTE) * SECONDS_IN_MINUTE;
	const lastMinute = Math.floor(maxSendAt() / SECONDS_IN_MINUTE) * SECONDS_IN_MINUTE;

	return Math.min(Math.max(utcSeconds, firstMinute), lastMinute);
};

const correctedWithin = (requested: WallTime, unit: Array<keyof WallTime>): number | null => {
	const requestedMoment = momentOf(requested);
	const closest = closestInWindow(requestedMoment);
	if (closest === requestedMoment)
	{
		return null;
	}

	const closestWallTime = wallTimeOf(closest);
	const staysInsideUnit = unit.every((part: keyof WallTime) => closestWallTime[part] === requested[part]);

	return staysInsideUnit ? closest : null;
};

export const isHourAvailable = (sendAt: number, hour: number): boolean => {
	return momentAt(sendAt, hour, LAST_MINUTE_OF_HOUR) >= minSendAt()
		&& momentAt(sendAt, hour, 0) <= maxSendAt();
};

export const isMinuteAvailable = (sendAt: number, minute: number): boolean => {
	const selectedHour = toPickerDate(sendAt).getHours();

	return isValid(momentAt(sendAt, selectedHour, minute));
};

// an hour keeps the minutes of the selection and a day keeps its time, so either may ask for a moment out of
// the window while the hour or the day itself still reaches into it. The answer is the closest moment of that
// hour or day to select instead, or null when there is nothing to correct or nothing of it within reach
export const correctedSendAtInHour = (sendAt: number, hour: number): number | null => {
	return correctedWithin({ ...wallTimeOf(sendAt), hour }, HOUR_PARTS);
};

export const correctedSendAtOnDay = (sendAt: number, calendarDay: CalendarDay): number | null => {
	return correctedWithin({ ...wallTimeOf(sendAt), ...calendarDay }, DAY_PARTS);
};
