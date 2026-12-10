import { Extension, Type } from 'main.core';

import { timezone } from 'tasks.v2.lib.timezone';

const settings = Extension.getSettings('tasks.v2.component.fields.reminders');
const defaultTimeZone = 'UTC';

export function normalizeProfileTimeZone(timeZone?: unknown): string
{
	if (!Type.isStringFilled(timeZone) || timeZone.trim() === '')
	{
		return defaultTimeZone;
	}

	try
	{
		new Intl.DateTimeFormat('en-US', { timeZone }).format(0);

		return timeZone;
	}
	catch
	{
		return defaultTimeZone;
	}
}

const profileTimeZone = normalizeProfileTimeZone(settings.get('timeZone'));

export function getProfileTimeZone(): string
{
	return profileTimeZone;
}

export function getProfileDate(dateTs: number, timeZone: string = getProfileTimeZone()): Date
{
	return new Date(dateTs + timezone.getOffset(dateTs, timeZone));
}

export function formatProfileDate(date: Date): string
{
	return [
		String(date.getFullYear()).padStart(4, '0'),
		String(date.getMonth() + 1).padStart(2, '0'),
		String(date.getDate()).padStart(2, '0'),
	].join('-');
}

export function formatProfileTime(date: Date): string
{
	return [date.getHours(), date.getMinutes()]
		.map((part: number) => String(part).padStart(2, '0'))
		.join(':');
}
