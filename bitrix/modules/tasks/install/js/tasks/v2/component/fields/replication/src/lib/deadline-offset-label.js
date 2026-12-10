import { Loc, Type } from 'main.core';

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const WEEK_MS = 7 * DAY_MS;

/**
 * Deadline offset label. Same algorithm as ReplicationDeadline.deadlineLabel in the replication sheet,
 * but pure: the length of a day comes in as an argument instead of being read from task/DOM.
 *
 * @param {?number} offsetSec deadline offset in seconds; not a number means no deadline
 * @param {number} [dayMs] length of a day in ms (working day in the sheet, calendar day in the column)
 * @returns {string}
 */
export function formatDeadlineOffset(offsetSec: ?number, dayMs: number = DAY_MS): string
{
	if (!Type.isNumber(offsetSec))
	{
		return Loc.getMessage('TASKS_V2_REPLICATION_DEADLINE_NONE');
	}

	if (offsetSec === 0)
	{
		return Loc.getMessage('TASKS_V2_REPLICATION_DEADLINE_CREATION_DAY');
	}

	const ms = offsetSec * 1000;

	if (ms < HOUR_MS || ms % HOUR_MS !== 0)
	{
		const minutes = ms / MINUTE_MS;

		return Loc.getMessagePlural('TASKS_V2_REPLICATION_DEADLINE_IN_MINUTES', minutes, { '#TASK_DEADLINE#': minutes });
	}

	if (ms < dayMs || ms % dayMs !== 0)
	{
		const hours = ms / HOUR_MS;

		return Loc.getMessagePlural('TASKS_V2_REPLICATION_DEADLINE_IN_HOURS', hours, { '#TASK_DEADLINE#': hours });
	}

	if (ms % WEEK_MS === 0)
	{
		const weeks = ms / WEEK_MS;

		return Loc.getMessagePlural('TASKS_V2_REPLICATION_DEADLINE_IN_WEEKS', weeks, { '#TASK_DEADLINE#': weeks });
	}

	const days = ms / dayMs;

	return Loc.getMessagePlural('TASKS_V2_REPLICATION_DEADLINE_IN_DAYS', days, { '#TASK_DEADLINE#': days });
}
