import { getProfileTimeZone, normalizeProfileTimeZone } from 'tasks.v2.component.fields.reminders';
import { timezone } from 'tasks.v2.lib.timezone';
import { type ReminderRecurrence } from 'tasks.v2.model.reminders';

const minuteDuration = 60 * 1000;

// A saved rule keeps the zone the server gave it; a draft gets the one the server is going to give.
export function getSeriesTimeZone(recurrence: ReminderRecurrence): string
{
	return normalizeProfileTimeZone(recurrence.timeZoneId ?? getProfileTimeZone());
}

// The rule is a calendar one of its own zone and is not recomputed into the zone the card shows moments
// in: where the two offsets part at the given moment, the rule names the offset it runs by.
export function formatSeriesTimeZoneLabel(
	seriesTimeZone: string,
	momentTs: number,
	shownTimeZone: string = timezone.getTimezone(),
): string
{
	const offset = timezone.getTimezoneOffset(momentTs, seriesTimeZone);
	if (offset === timezone.getTimezoneOffset(momentTs, shownTimeZone))
	{
		return '';
	}

	const minutes = Math.round(Math.abs(offset) / minuteDuration);
	const hours = String(Math.floor(minutes / 60)).padStart(2, '0');

	return `(UTC${offset < 0 ? '-' : '+'}${hours}:${String(minutes % 60).padStart(2, '0')})`;
}
