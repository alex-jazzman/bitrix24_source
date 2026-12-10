import { Loc } from 'main.core';
import { DateTimeFormat } from 'main.date';

import { TimeStringConverter } from 'tasks.v2.lib.calendar';

import { AgendaGranularity, AgendaGrouping, AgendaScope, effStatus, isRealizedItem } from './agenda-const';

/**
 * Pure agenda helpers: normalization of the period window to unix in the viewer timezone, flat
 * merge of the groups and grouping by day/week. Lib layer: no domain or UI dependencies.
 */

const SECONDS_IN_DAY = 86400;
const SECONDS_IN_WEEK = SECONDS_IN_DAY * 7;

const MONTHS_GEN_SHORT = [
	'TASKS_V2_REPLICATION_AGENDA_MON_JAN',
	'TASKS_V2_REPLICATION_AGENDA_MON_FEB',
	'TASKS_V2_REPLICATION_AGENDA_MON_MAR',
	'TASKS_V2_REPLICATION_AGENDA_MON_APR',
	'TASKS_V2_REPLICATION_AGENDA_MON_MAY',
	'TASKS_V2_REPLICATION_AGENDA_MON_JUN',
	'TASKS_V2_REPLICATION_AGENDA_MON_JUL',
	'TASKS_V2_REPLICATION_AGENDA_MON_AUG',
	'TASKS_V2_REPLICATION_AGENDA_MON_SEP',
	'TASKS_V2_REPLICATION_AGENDA_MON_OCT',
	'TASKS_V2_REPLICATION_AGENDA_MON_NOV',
	'TASKS_V2_REPLICATION_AGENDA_MON_DEC',
];

const WEEKDAYS_CAP = [
	'TASKS_V2_REPLICATION_AGENDA_WD_SUN',
	'TASKS_V2_REPLICATION_AGENDA_WD_MON',
	'TASKS_V2_REPLICATION_AGENDA_WD_TUE',
	'TASKS_V2_REPLICATION_AGENDA_WD_WED',
	'TASKS_V2_REPLICATION_AGENDA_WD_THU',
	'TASKS_V2_REPLICATION_AGENDA_WD_FRI',
	'TASKS_V2_REPLICATION_AGENDA_WD_SAT',
];

/**
 * Civil parts of a unix time in the viewer timezone. Everything is counted on the UTC parts of the
 * time shifted by tzOffset (sec), so day and week bounds match what the user sees regardless of the
 * machine timezone.
 */
function shifted(when: number, tzOffset: number): Date
{
	return new Date((when + tzOffset) * 1000);
}

function startOfDayTs(when: number, tzOffset: number): number
{
	const d = shifted(when, tzOffset);
	const dayStartUtc = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());

	return Math.floor(dayStartUtc / 1000) - tzOffset;
}

function mondayTs(when: number, tzOffset: number): number
{
	const dayStart = startOfDayTs(when, tzOffset);
	const dow = (shifted(dayStart, tzOffset).getUTCDay() + 6) % 7; // 0 = Monday

	return dayStart - dow * SECONDS_IN_DAY;
}

function monthGenShort(monthIndex: number): string
{
	return Loc.getMessage(MONTHS_GEN_SHORT[monthIndex] ?? '');
}

function weekdayCap(dayIndex: number): string
{
	return Loc.getMessage(WEEKDAYS_CAP[dayIndex] ?? '');
}

/**
 * Item time in the viewer profile timezone, in the culture format, through the same path as the card
 * (TimeStringConverter -> SHORT_TIME_FORMAT), so the schedule time matches the repeat rule.
 * `when` is UTC unix (sec).
 */
export function timeLabel(when: number): string
{
	return TimeStringConverter.format(when * 1000);
}

/** Item date as a string in the viewer timezone, e.g. "Mon, 15 July". */
export function dateLabel(when: number, tzOffset: number): string
{
	const d = shifted(when, tzOffset);

	return `${weekdayCap(d.getUTCDay())}, ${d.getUTCDate()} ${monthGenShort(d.getUTCMonth())}`;
}

/**
 * Posting date in the culture format, e.g. "Mon, 13 July". The weekday and the month keep the case
 * of their culture phrases (in en/de both are capitalized), so the label is not post-processed.
 * The format is applied to the UTC parts of the shifted time - the date stays in the viewer's
 * timezone.
 */
export function fullDateLabel(when: number, tzOffset: number): string
{
	return DateTimeFormat.format('D, j F', shifted(when, tzOffset), null, true);
}

/**
 * Day title for grouping='day': today, tomorrow or the date label. `nowTs` is the current moment in
 * the same timezone.
 */
export function dayTitle(when: number, nowTs: number, tzOffset: number): string
{
	const day = startOfDayTs(when, tzOffset);
	const today = startOfDayTs(nowTs, tzOffset);

	if (day === today)
	{
		return Loc.getMessage('TASKS_V2_REPLICATION_AGENDA_DAY_TODAY');
	}

	if (day === today + SECONDS_IN_DAY)
	{
		return Loc.getMessage('TASKS_V2_REPLICATION_AGENDA_DAY_TOMORROW');
	}

	return dateLabel(when, tzOffset);
}

/** Human-readable week range label, e.g. "15-21 Jul" or "29 Jun - 5 Jul". */
export function rangeLabel(fromTs: number, toTs: number, tzOffset: number): string
{
	const from = shifted(fromTs, tzOffset);
	const to = shifted(toTs, tzOffset);

	if (from.getUTCMonth() === to.getUTCMonth() && from.getUTCFullYear() === to.getUTCFullYear())
	{
		return `${from.getUTCDate()}–${to.getUTCDate()} ${monthGenShort(to.getUTCMonth())}`;
	}

	return `${from.getUTCDate()} ${monthGenShort(from.getUTCMonth())} – ${to.getUTCDate()} ${monthGenShort(to.getUTCMonth())}`;
}

/**
 * Single day label, e.g. "20 Jul": the day-scale counterpart of {@see rangeLabel}, used as the popup
 * header.
 */
export function dayShortLabel(when: number, tzOffset: number): string
{
	const d = shifted(when, tzOffset);

	return `${d.getUTCDate()} ${monthGenShort(d.getUTCMonth())}`;
}

/**
 * Schedule bucket window for the popup range. The bucket key is `Y-m-d` of the bucket start in the
 * viewer timezone (PeriodBucketer), the granularity sets the window size:
 *   day   - the day itself;
 *   week  - ISO week, Mon 00:00 to Sun 23:59:59;
 *   month - calendar month.
 * Returns unix bounds in the viewer timezone.
 *
 * @param {string} bucketKey bucket key in the 'YYYY-MM-DD' form
 * @param {string} granularity window scale, an {@see AgendaGranularity} value
 * @param {number} tzOffset timezone offset, sec
 * @returns {?{from: number, to: number}} null for a malformed key
 */
export function bucketKeyToRange(bucketKey: string, granularity: string, tzOffset: number): ?Object
{
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(bucketKey ?? '');
	if (!match)
	{
		return null;
	}

	const [, y, m, d] = match.map(Number);

	if (granularity === AgendaGranularity.Day)
	{
		const dayStartUtc = Math.floor(Date.UTC(y, m - 1, d) / 1000);

		return { from: dayStartUtc - tzOffset, to: dayStartUtc + SECONDS_IN_DAY - 1 - tzOffset };
	}

	if (granularity === AgendaGranularity.Month)
	{
		const monthStartUtc = Math.floor(Date.UTC(y, m - 1, 1) / 1000);
		const nextMonthStartUtc = Math.floor(Date.UTC(y, m, 1) / 1000); // Date.UTC rolls December over into January

		return { from: monthStartUtc - tzOffset, to: nextMonthStartUtc - 1 - tzOffset };
	}

	const dayStartUtc = Math.floor(Date.UTC(y, m - 1, d) / 1000);
	const isoDow = (new Date(dayStartUtc * 1000).getUTCDay() + 6) % 7; // 0 = Monday
	const mondayLocal = dayStartUtc - isoDow * SECONDS_IN_DAY;

	return {
		from: mondayLocal - tzOffset,
		to: mondayLocal + SECONDS_IN_WEEK - 1 - tzOffset,
	};
}

/** Compatibility wrapper for the ISO week window; delegates to {@see bucketKeyToRange}. */
export function bucketKeyToWeekRange(bucketKey: string, tzOffset: number): ?Object
{
	return bucketKeyToRange(bucketKey, AgendaGranularity.Week, tzOffset);
}

/**
 * Agenda request payload built from props. Pure: no transport, testable in isolation.
 *
 * Section scope adds filter, roleId, legacy replicateActive, and non-empty replicateStatus.
 *
 * @param {Object} props normalized component props
 * @param {Object} [extra] extra fields of a lazy load (group/cursor)
 * @returns {Object}
 */
export function buildAgendaPayload(props: Object, extra: Object = {}): Object
{
	const payload = {
		statusFilter: props.statusFilter,
		from: props.range?.from ?? null,
		to: props.range?.to ?? null,
		limit: props.limit,
		tzOffset: props.tzOffset,
		...extra,
	};

	if (props.scope === AgendaScope.Template)
	{
		payload.templateId = props.templateId;
	}
	else
	{
		payload.filter = props.filter ?? {};
		payload.roleId = props.roleId;
		payload.replicateActive = props.replicateActive;
		const replicateStatus = props.replicateStatus?.trim() ?? '';
		if (replicateStatus !== '')
		{
			payload.replicateStatus = replicateStatus;
		}

		const search = typeof props.search === 'string' ? props.search.trim() : '';
		if (search !== '')
		{
			payload.search = search;
		}
	}

	return payload;
}

/**
 * Flat merge of the response groups (today+past+future) sorted by when.
 *
 * @param {{ today: Object[], past: Object[], future: Object[] }} groups
 * @returns {Object[]}
 */
export function flattenGroups(groups: Object): Object[]
{
	const all = [
		...(groups?.past ?? []),
		...(groups?.today ?? []),
		...(groups?.future ?? []),
	];

	return all.slice().sort((a: Object, b: Object) => (a.when - b.when) || (a.templateId - b.templateId));
}

/**
 * Grouping by day (grouping='day').
 *
 * @returns {{ key: string, title: string, items: Object[] }[]}
 */
export function groupByDay(items: Object[], nowTs: number, tzOffset: number): Object[]
{
	const groups = [];
	const index = {};
	const today = startOfDayTs(nowTs, tzOffset);

	items.forEach((item: Object) => {
		const day = startOfDayTs(item.when, tzOffset);
		if (index[day] === undefined)
		{
			index[day] = groups.length;
			groups.push({
				key: `d${day}`,
				title: dayTitle(item.when, nowTs, tzOffset),
				isToday: day === today,
				isFuture: day > today,
				items: [],
			});
		}

		groups[index[day]].items.push(item);
	});

	return groups;
}

/**
 * Grouping by week (grouping='week'). The key is unique (prefix + index) because the same week can
 * appear both in the history and in the upcoming section.
 *
 * @returns {{ key: string, title: string, items: Object[] }[]}
 */
export function groupByWeek(items: Object[], tzOffset: number, prefix: string = 'w'): Object[]
{
	const groups = [];

	items.forEach((item: Object) => {
		const monday = mondayTs(item.when, tzOffset);
		const last = groups[groups.length - 1];

		if (last && last.monday === monday)
		{
			last.items.push(item);
		}
		else
		{
			groups.push({
				monday,
				key: `${prefix}-${groups.length}-${monday}`,
				title: rangeLabel(monday, monday + SECONDS_IN_WEEK - SECONDS_IN_DAY, tzOffset),
				items: [item],
			});
		}
	});

	return groups;
}

/**
 * Splits a flat list into history (realized items) and upcoming (planned ones), both sorted by when
 * so that top to bottom they read as one continuous timeline.
 */
export function splitHistoryUpcoming(items: Object[]): Object
{
	const past = items
		.filter((item: Object) => isRealizedItem(item) || effStatus(item) === 'error')
		.slice()
		.sort((a: Object, b: Object) => a.when - b.when);

	const upcoming = items
		.filter((item: Object) => item.status === 'plan')
		.slice()
		.sort((a: Object, b: Object) => a.when - b.when);

	return { past, upcoming };
}

export { AgendaGrouping };
