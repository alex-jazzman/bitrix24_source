import { Loc, Type } from 'main.core';
import { DateTimeFormat, DurationFormat } from 'main.date';

import { ReplicationMonthlyType } from 'tasks.v2.const';
import { timezone } from 'tasks.v2.lib.timezone';
import { type ReminderRecurrence, type ReminderSeries } from 'tasks.v2.model.reminders';

const unitDurations = DurationFormat.getUnitDurations();
const dayUnit = { duration: unitDurations.d, message: 'TASKS_V2_REMINDERS_DEADLINE_INTERVAL_SUMMARY_DAY' };
const hourUnit = { duration: unitDurations.H, message: 'TASKS_V2_REMINDERS_DEADLINE_INTERVAL_SUMMARY_HOUR' };
const minuteUnit = { duration: unitDurations.i, message: 'TASKS_V2_REMINDERS_DEADLINE_INTERVAL_SUMMARY_MINUTE' };
// Largest first: the lookup below takes the first unit that divides the interval evenly.
const deadlineIntervalUnits = [dayUnit, hourUnit, minuteUnit];

const weekDayMessages: Record<ReminderRecurrence['weekDays'][number], string> = {
	mon: 'TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_WEEK_DAY_MON',
	tue: 'TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_WEEK_DAY_TUE',
	wed: 'TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_WEEK_DAY_WED',
	thu: 'TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_WEEK_DAY_THU',
	fri: 'TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_WEEK_DAY_FRI',
	sat: 'TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_WEEK_DAY_SAT',
	sun: 'TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_WEEK_DAY_SUN',
};
const monthlyWeekDayMessages = [
	'TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_MONTHLY_WEEK_DAY_MON',
	'TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_MONTHLY_WEEK_DAY_TUE',
	'TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_MONTHLY_WEEK_DAY_WED',
	'TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_MONTHLY_WEEK_DAY_THU',
	'TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_MONTHLY_WEEK_DAY_FRI',
	'TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_MONTHLY_WEEK_DAY_SAT',
	'TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_MONTHLY_WEEK_DAY_SUN',
];
const monthlyWeekNumberMessages = ['FIRST', 'SECOND', 'THIRD', 'FOURTH', 'LAST'];

export function formatDeadlineIntervalSummary(before: number): string
{
	// The row names the interval in the unit the editor shows for the same stored value: the
	// largest one the interval divides into evenly, and minutes for everything else.
	const unit = deadlineIntervalUnits.find(({ duration }) => before % duration === 0) ?? minuteUnit;
	const interval = Math.floor(before / unit.duration);
	if (interval <= 0)
	{
		return '';
	}

	return getSummaryMessage('TASKS_V2_REMINDERS_DEADLINE_INTERVAL_SUMMARY', {
		'#INTERVAL#': interval,
		'#UNIT#': getSummaryPlural(unit.message, interval),
	});
}

// A count-limited series reads as progress: the caption already names the next occurrence. Any
// other end of a saved series is worded by the server, the rule of a draft is worded here.
export function formatSeriesEndSummary(
	recurrence: ReminderRecurrence,
	series: ReminderSeries | null | undefined,
): string
{
	const end = recurrence.end as ReminderRecurrence['end'] | null | undefined;
	if (end?.type === 'count' && end.count)
	{
		const total = end.count;
		// The server counts the slots reserved by a skip, the counter of delivered ones does not.
		const remaining = series?.remainingCount;
		const left = Number.isFinite(remaining)
			? Math.max(0, remaining as number)
			: Math.max(0, total - (series?.consumedCount ?? 0));

		return getSummaryMessage('TASKS_V2_REMINDERS_LIST_END_COUNT_LEFT', {
			'#LEFT#': left,
			'#TOTAL#': total,
		});
	}

	return series ? (series.summaryParts?.end ?? '') : formatRecurringDraftEnd(recurrence);
}

export function formatRelativeSummary(
	remindTs: number,
	nowTs: number,
	timeZone: string = timezone.getTimezone(),
): string
{
	const left = remindTs - nowTs;
	if (left <= 0)
	{
		return '';
	}

	// A day away or more is counted between the local dates, so a date 50 days ahead reads
	// "in 50 days" at any hour of today.
	const unit = left >= dayUnit.duration ? dayUnit : (left >= hourUnit.duration ? hourUnit : minuteUnit);
	const interval = unit === dayUnit
		? (countLocalDaysBetween(nowTs, remindTs, timeZone) || Math.floor(left / dayUnit.duration))
		: Math.floor(left / unit.duration);
	if (interval <= 0)
	{
		return '';
	}

	return getSummaryMessage('TASKS_V2_REMINDERS_LIST_IN', {
		'#INTERVAL#': interval,
		'#UNIT#': getSummaryPlural(unit.message, interval),
	});
}

export function formatNextOccurrenceSummary(date: string): string
{
	return getSummaryMessage('TASKS_V2_REMINDERS_LIST_NEXT_AT', { '#DATE#': date });
}

export function formatRecurringDraftSummary(recurrence: ReminderRecurrence): string
{
	const schedule = formatRecurringDraftSchedule(recurrence);
	const end = formatRecurringDraftEnd(recurrence);

	return [schedule, end].filter((part: string) => Type.isStringFilled(part)).join('; ');
}

export function formatRecurringDraftSchedule(recurrence: ReminderRecurrence): string
{
	if (recurrence.frequency === 'weekly')
	{
		return formatRecurringDraftWeekly(recurrence);
	}

	if (recurrence.frequency === 'monthly')
	{
		return formatRecurringDraftMonthly(recurrence);
	}

	const interval = getRecurringDraftInterval(recurrence);
	if (interval === 1)
	{
		return getSummaryMessage('TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_DAILY', {
			'#TIME#': recurrence.time,
		});
	}

	return getSummaryMessage('TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_EVERY', {
		'#INTERVAL#': interval,
		'#UNIT#': getSummaryPlural('TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_DAY', interval),
		'#TIME#': recurrence.time,
	});
}

function countLocalDaysBetween(fromTs: number, toTs: number, timeZone: string): number
{
	const day = unitDurations.d;
	// The number of a calendar day needs the zone's own offset: getOffset() carries the browser
	// zone as well and would move the midnight the count is taken across.
	const zoneDay = (ts: number): number => Math.floor((ts + timezone.getTimezoneOffset(ts, timeZone)) / day);

	return zoneDay(toTs) - zoneDay(fromTs);
}

function formatRecurringDraftWeekly(recurrence: ReminderRecurrence): string
{
	const interval = getRecurringDraftInterval(recurrence);
	const days = (recurrence.weekDays ?? [])
		.map((day) => getSummaryMessage(weekDayMessages[day]))
		.join(', ');
	const replace = {
		'#DAYS#': days,
		'#TIME#': recurrence.time,
	};

	if (interval === 1)
	{
		return getSummaryMessage('TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_WEEKLY', replace);
	}

	return getSummaryMessage('TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_EVERY_WEEK', {
		...replace,
		'#INTERVAL#': interval,
		'#UNIT#': getSummaryPlural('TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_WEEK', interval),
	});
}

function formatRecurringDraftMonthly(recurrence: ReminderRecurrence): string
{
	const interval = getRecurringDraftInterval(recurrence);
	if ((recurrence.monthlyType ?? ReplicationMonthlyType.Absolute) === ReplicationMonthlyType.Relative)
	{
		return formatRecurringDraftMonthlyRelative(recurrence, interval);
	}

	const replace = {
		'#DAY#': recurrence.monthDay ?? 1,
		'#TIME#': recurrence.time,
	};
	if (interval === 1)
	{
		return getSummaryMessage('TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_MONTHLY', replace);
	}

	return getSummaryMessage('TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_EVERY_MONTH', {
		...replace,
		'#INTERVAL#': interval,
		'#UNIT#': getSummaryPlural('TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_MONTH', interval),
	});
}

function formatRecurringDraftMonthlyRelative(recurrence: ReminderRecurrence, interval: number): string
{
	const weekDay = recurrence.monthlyWeekDay ?? 0;
	const gender = [2, 4, 5].includes(weekDay) ? 'F' : (weekDay === 6 ? 'N' : 'M');
	const ordinal = monthlyWeekNumberMessages[recurrence.monthlyWeekDayNum ?? 0] ?? monthlyWeekNumberMessages[0];
	const replace = {
		'#ORDINAL#': getSummaryMessage(`TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_MONTHLY_WEEK_${ordinal}_${gender}`),
		'#WEEK_DAY#': getSummaryMessage(monthlyWeekDayMessages[weekDay] ?? monthlyWeekDayMessages[0]),
		'#TIME#': recurrence.time,
	};
	if (interval === 1)
	{
		return getSummaryMessage(`TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_MONTHLY_RELATIVE_${gender}`, replace);
	}

	return getSummaryMessage(`TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_EVERY_MONTH_RELATIVE_${gender}`, {
		...replace,
		'#INTERVAL#': interval,
		'#UNIT#': getSummaryPlural('TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_MONTH', interval),
	});
}

export function formatRecurringDraftEnd(recurrence: ReminderRecurrence): string
{
	const end = recurrence.end as ReminderRecurrence['end'] | null | undefined;
	if (!end || (end.type as string) === 'none')
	{
		return '';
	}

	if (end.type === 'date' && end.date)
	{
		const dateTs = Date.parse(`${end.date}T00:00:00Z`);
		if (!Type.isNumber(dateTs))
		{
			// An unreadable date says nothing: the formatter would fall back to the current moment
			// and name today as the end of the series.
			return '';
		}

		// The end of a series is a calendar date, so it is read back in the zone it was parsed in:
		// browser fields would name the day before it everywhere west of UTC.
		const date = DateTimeFormat.format(DateTimeFormat.getFormat('FORMAT_DATE') ?? '', dateTs / 1000, null, true);

		return getSummaryMessage('TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_END_DATE', { '#DATE#': date });
	}

	if (end.type === 'count' && end.count)
	{
		return getSummaryMessage('TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_END_COUNT', {
			'#COUNT#': end.count,
			'#UNIT#': getSummaryPlural('TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_TIME', end.count),
		});
	}

	return getSummaryMessage('TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_END_DEADLINE');
}

function getRecurringDraftInterval(recurrence: ReminderRecurrence): number
{
	return Number.isSafeInteger(recurrence.interval) && recurrence.interval > 0 ? recurrence.interval : 1;
}

function getSummaryMessage(code: string, replace: Record<string, string | number> = {}): string
{
	const stringReplace = Object.fromEntries(
		Object.entries(replace).map(([key, value]) => [key, String(value)]),
	);

	return Loc.getMessage(code, stringReplace) ?? '';
}

function getSummaryPlural(code: string, count: number): string
{
	return Loc.getMessagePlural(code, count) ?? '';
}
