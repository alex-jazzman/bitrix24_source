import { Loc } from 'main.core';
import { DateTimeFormat } from 'main.date';

import { type DeadlineState } from '../../model/grid/types';

const HOUR = 3600;
const DAY = 86400;
const SOON_DAYS = 3;

/** The formats of the culture a cell writes dates with; tests pass their own. */
export type DateFormats = {
	date: string,
	time: string,
};

/**
 * The zones of the portal as offsets east of UTC in seconds: of the server, and of the user from the server.
 * A date without time comes as the midnight of the server zone, a time is shown in the zone of the user,
 * as everywhere on the portal; null keeps the zone of the browser. Tests pass their own.
 */
export type TimeZones = {
	server: number,
	user: number,
};

/** A culture without the medium format keeps the date format of the portal. */
export function getCultureFormats(): DateFormats
{
	return {
		date: DateTimeFormat.getFormat('MEDIUM_DATE_FORMAT') ?? DateTimeFormat.getFormat('FORMAT_DATE') ?? '',
		time: DateTimeFormat.getFormat('SHORT_TIME_FORMAT') ?? 'H:i',
	};
}

/** The offsets the portal gives its pages; a page outside the portal has none. */
export function getTimeZones(): TimeZones | null
{
	if (!Loc.hasMessage('SERVER_TZ_OFFSET'))
	{
		return null;
	}

	return {
		server: Number(Loc.getMessage('SERVER_TZ_OFFSET')) || 0,
		user: Loc.hasMessage('USER_TZ_OFFSET') ? (Number(Loc.getMessage('USER_TZ_OFFSET')) || 0) : 0,
	};
}

function floorDay(seconds: number): number
{
	return Math.floor(seconds / DAY) * DAY;
}

/**
 * The seconds whose reading in UTC is the wall clock of a value: the time of the user for a date with
 * time, the day of the server for a date, as the midnight of UTC.
 */
export function toWallClock(seconds: number, withTime: boolean, zones: TimeZones | null = getTimeZones()): number
{
	if (zones === null)
	{
		const local = seconds - new Date(seconds * 1000).getTimezoneOffset() * 60;

		return withTime ? local : floorDay(local);
	}

	if (withTime)
	{
		return seconds + zones.server + zones.user;
	}

	// The offset of the server is the one of today: the midnight of a date across a change of daylight
	// saving comes an hour early, and that hour belongs to the next day.
	return floorDay(seconds + zones.server + HOUR);
}

/**
 * The moment to save for a wall clock read in UTC. A date goes as the noon of its day in the server zone:
 * a server that takes the day of the moment keeps it whatever the offset of that day is.
 */
export function fromWallClock(wall: number, withTime: boolean, zones: TimeZones | null = getTimeZones()): number
{
	const clock = withTime ? wall : floorDay(wall) + DAY / 2;
	if (zones === null)
	{
		const date = new Date(clock * 1000);

		return new Date(
			date.getUTCFullYear(),
			date.getUTCMonth(),
			date.getUTCDate(),
			date.getUTCHours(),
			date.getUTCMinutes(),
			date.getUTCSeconds(),
		).getTime() / 1000;
	}

	return clock - zones.server - (withTime ? zones.user : 0);
}

/** A date with the month by its short name, and the time after it if asked. */
export function formatDate(
	seconds: number,
	withTime: boolean,
	formats: DateFormats = getCultureFormats(),
	zones: TimeZones | null = getTimeZones(),
): string
{
	const wall = toWallClock(seconds, withTime, zones);
	const date = DateTimeFormat.format(formats.date, wall, null, true);

	return withTime ? joinDateTime(date, DateTimeFormat.format(formats.time, wall, null, true)) : date;
}

/** A due date names the days next to today in words; the others are written as any date. */
export function formatDueDate(
	seconds: number,
	withTime: boolean,
	formats: DateFormats = getCultureFormats(),
	zones: TimeZones | null = getTimeZones(),
): string
{
	const wall = toWallClock(seconds, withTime, zones);
	const day = DateTimeFormat.format([
		['tomorrow', 'tomorrow'],
		['today', 'today'],
		['yesterday', 'yesterday'],
		['', formats.date],
	], wall, toWallClock(Date.now() / 1000, true, zones), true);
	// The names of the days come in lower case, for the middle of a phrase.
	const text = day.charAt(0).toLocaleUpperCase() + day.slice(1);

	return withTime ? joinDateTime(text, DateTimeFormat.format(formats.time, wall, null, true)) : text;
}

/**
 * How close a due date is, as the server tells it: a date with time is overdue from its moment on,
 * a date from the next day on; today is the day of the user.
 */
export function getDeadlineState(
	seconds: number,
	withTime: boolean,
	zones: TimeZones | null = getTimeZones(),
	now: number = Date.now() / 1000,
): DeadlineState
{
	if (withTime && seconds < now)
	{
		return 'overdue';
	}

	const today = floorDay(toWallClock(now, true, zones));
	const days = Math.round((floorDay(toWallClock(seconds, withTime, zones)) - today) / DAY);
	if (days < 0)
	{
		return 'overdue';
	}

	if (days === 0)
	{
		return 'today';
	}

	return days <= SOON_DAYS ? 'soon' : 'none';
}

function joinDateTime(date: string, time: string): string
{
	return Loc.getMessage('UI_DATA_GRID_DATE_TIME', { '#DATE#': date, '#TIME#': time }) ?? `${date} ${time}`;
}
