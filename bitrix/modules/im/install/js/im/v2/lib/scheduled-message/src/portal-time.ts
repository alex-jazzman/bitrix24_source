import { Extension } from 'main.core';
import { Timezone } from 'main.date';

const { BrowserTime, UserTime } = Timezone;

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const DEFAULT_MIN_LEAD_SECONDS = 0;
const DEFAULT_MAX_LEAD_SECONDS = 365 * DAY;

const DEFAULT_LEAD_SECONDS = HOUR;

const minLeadSeconds = (): number => {
	return Extension.getSettings('im.v2.lib.scheduled-message').get('minDelaySeconds', DEFAULT_MIN_LEAD_SECONDS);
};

const maxLeadSeconds = (): number => {
	return Extension.getSettings('im.v2.lib.scheduled-message').get('maxDelaySeconds', DEFAULT_MAX_LEAD_SECONDS);
};

const MORNING_HOUR = 9;
const EVENING_HOUR = 18;

export const toPickerDate = (utcSeconds: number): Date => {
	return UserTime.getDate(utcSeconds);
};

export const fromPickerDate = (pickerDate: Date): number => {
	const wall = new Date(
		pickerDate.getUTCFullYear(),
		pickerDate.getUTCMonth(),
		pickerDate.getUTCDate(),
		pickerDate.getUTCHours(),
		pickerDate.getUTCMinutes(),
		0,
		0,
	);

	return UserTime.toUTCTimestamp(wall);
};

export const nowUtc = (): number => {
	return BrowserTime.getTimestamp();
};

export const minSendAt = (): number => {
	return nowUtc() + minLeadSeconds();
};

export const maxSendAt = (): number => {
	return nowUtc() + maxLeadSeconds();
};

export const isValid = (utcSeconds: number): boolean => {
	return utcSeconds >= minSendAt() && utcSeconds <= maxSendAt();
};

export const defaultSendAt = (): number => {
	return nowUtc() + DEFAULT_LEAD_SECONDS;
};

export const presetInHour = (): number => {
	return defaultSendAt();
};

export const presetTomorrowAt = (hour: number): number => {
	const portalNow = UserTime.getDate();
	const wall = new Date(
		portalNow.getFullYear(),
		portalNow.getMonth(),
		portalNow.getDate() + 1,
		hour,
		0,
		0,
		0,
	);

	return UserTime.toUTCTimestamp(wall);
};

export const presetTomorrowMorning = (): number => {
	return presetTomorrowAt(MORNING_HOUR);
};

export const presetTomorrowEvening = (): number => {
	return presetTomorrowAt(EVENING_HOUR);
};
