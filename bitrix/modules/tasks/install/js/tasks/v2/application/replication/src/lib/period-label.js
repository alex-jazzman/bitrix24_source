import { Loc } from 'main.core';
import { DateTimeFormat } from 'main.date';

import { Period } from './period';

const DASH = '–'; // en dash

/**
 * Human-readable label for the schedule viewing window (ALG-F1).
 *
 * The window edges arrive as UTC unix timestamps where `fromTs` is 00:00 of the
 * first day in the viewer's timezone and `toTs` is the exclusive end (first
 * moment of the next window). We shift each edge by `tzOffset` and read the
 * shifted moment as UTC, so the calendar parts match the viewer's timezone -
 * the same dates the schedule columns render from their `Y-m-d` bucket keys.
 *
 * Localized parts (quarter, year) come from loc keys; day/month parts from
 * `main.date` tokens. Only the ru locale is authored; wording is provisional (D3),
 * the algorithm structure is not.
 *
 * @param {string} period one of {@see Period}
 * @param {number} fromTs inclusive window start, UTC unix seconds
 * @param {number} toTs exclusive window end, UTC unix seconds
 * @param {number} tzOffset viewer timezone offset in seconds
 * @returns {string}
 */
export function formatWindowLabel(period: string, fromTs: number, toTs: number, tzOffset: number): string
{
	const left = fromTs + tzOffset; // window start, local
	const right = (toTs - 1) + tzOffset; // last moment of the window, local (toTs is exclusive)

	switch (period)
	{
		case Period.Month:
			return `${token('f', left)} ${token('Y', left)}`;

		case Period.Quarter:
			return Loc.getMessage('TASKS_V2_REPLICATION_PERIOD_LABEL_QUARTER', {
				'#NUM#': quarterOf(left),
				'#YEAR#': token('Y', left),
			});

		case Period.Year:
			return Loc.getMessage('TASKS_V2_REPLICATION_PERIOD_LABEL_YEAR', {
				'#YEAR#': token('Y', left),
			});

		default:
			return formatWeekLabel(left, right);
	}
}

function formatWeekLabel(left: number, right: number): string
{
	if (token('n', left) === token('n', right))
	{
		// same month - "19-25 January" (F - genitive full month)
		return `${token('j', left)}${DASH}${token('j', right)} ${token('F', right)}`;
	}

	// month boundary, incl. a year crossing - "26 Jan - 1 Feb", "29 Dec - 4 Jan" (M - short month, no year)
	return `${token('j', left)} ${token('M', left)} ${DASH} ${token('j', right)} ${token('M', right)}`;
}

// Format a single main.date token reading the local moment as UTC (see header).
function token(format: string, localTs: number): string
{
	return DateTimeFormat.format(format, localTs, null, true);
}

function quarterOf(localTs: number): number
{
	return Math.floor((Number(token('n', localTs)) - 1) / 3) + 1;
}
