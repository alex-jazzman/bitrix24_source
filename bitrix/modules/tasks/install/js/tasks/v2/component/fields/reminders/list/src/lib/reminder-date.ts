import { Loc } from 'main.core';
import { DateTimeFormat } from 'main.date';

import { timezone } from 'tasks.v2.lib.timezone';
import { type ReminderRecurrence } from 'tasks.v2.model.reminders';

import { getSeriesTimeZone } from './series-time-zone';

let reminderDateFormat: string | null = null;

function getReminderDateFormat(): string
{
	reminderDateFormat ??= Loc.getMessage('TASKS_V2_DATE_TIME_FORMAT', {
		'#DATE#': DateTimeFormat.getFormat('FORMAT_DATE') ?? '',
		'#TIME#': DateTimeFormat.getFormat('SHORT_TIME_FORMAT') ?? '',
	}) ?? '';

	return reminderDateFormat;
}

export function formatReminderDate(dateTs: number, timeZone: string = timezone.getTimezone()): string
{
	// The moment is read in the zone the card shows the deadline in, and from that zone alone:
	// getOffset() would route it through the browser zone as well, and gain an hour where that zone
	// has no such wall time to give.
	return DateTimeFormat.format(
		getReminderDateFormat(),
		(dateTs + timezone.getTimezoneOffset(dateTs, timeZone)) / 1000,
		null,
		true,
	);
}

export function getRecurringDraftStartTs(recurrence: ReminderRecurrence | null): number | null
{
	if (!recurrence)
	{
		return null;
	}

	const dateParts = recurrence.startDate?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
	const timeParts = recurrence.time?.match(/^(\d{2}):(\d{2})$/);
	if (!dateParts || !timeParts)
	{
		return null;
	}

	const [, year, month, day] = dateParts.map(Number);
	const [, hour, minute] = timeParts.map(Number);
	const wallTs = Date.UTC(year, month - 1, day, hour, minute);
	const wallDate = new Date(wallTs);
	if (
		wallDate.getUTCFullYear() !== year
		|| wallDate.getUTCMonth() !== month - 1
		|| wallDate.getUTCDate() !== day
		|| wallDate.getUTCHours() !== hour
		|| wallDate.getUTCMinutes() !== minute
	)
	{
		return null;
	}

	return timezone.getTimestampFromLocalTime(wallTs, getSeriesTimeZone(recurrence));
}
