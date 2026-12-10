import { Loc } from 'main.core';
import { DateFormatter, DateCode } from 'im.v2.lib.date-formatter';

import { getMessageWithCount } from './helpers';

export type HeaderLabel = {
	key: string,
	text: string,
	ariaLabel: string,
};

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export const formatDeadline = (deadline: Date, now: Date): string => {
	const remaining = deadline.getTime() - now.getTime();

	if (remaining > DAY_MS || remaining <= 0)
	{
		const date = DateFormatter.formatByTemplate(deadline, {
			year: `${DateCode.dayMonthFormat}, ${DateCode.shortTimeFormat}`,
			olderThanYear: `${DateCode.longDateFormat}, ${DateCode.shortTimeFormat}`,
		}, now);

		return Loc.getMessage('VOTE_HEADER_DEADLINE_DATE', { '#DATE#': date });
	}

	if (remaining >= HOUR_MS)
	{
		return getMessageWithCount('VOTE_HEADER_DEADLINE_HOURS', Math.floor(remaining / HOUR_MS));
	}

	return getMessageWithCount('VOTE_HEADER_DEADLINE_MINUTES', Math.max(1, Math.floor(remaining / MINUTE_MS)));
};

export const getDeadlineHeaderLabel = (text: string): HeaderLabel => ({
	key: 'deadline',
	text,
	ariaLabel: Loc.getMessage('VOTE_HEADER_DEADLINE_ARIA', { '#DEADLINE#': text }),
});

export const getHeaderLabels = (
	{ isCompleted, deadline }: { isCompleted: boolean, deadline: ?string },
	now: number,
): HeaderLabel[] => {
	if (isCompleted)
	{
		return [{
			key: 'completed',
			text: Loc.getMessage('VOTE_HEADER_COMPLETED'),
			ariaLabel: Loc.getMessage('VOTE_HEADER_COMPLETED_ARIA'),
		}];
	}

	if (deadline)
	{
		return [getDeadlineHeaderLabel(formatDeadline(new Date(deadline), new Date(now)))];
	}

	return [];
};
