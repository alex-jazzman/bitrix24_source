import { DateTimeFormat } from 'main.date';

import { type CalendarDay } from 'im.v2.provider.service.date-navigation';

// Passed as both parse formats: a day key carries no time.
const DAY_PARSE_FORMAT = 'YYYY-MM-DD';

/**
 * Read into local midnight: new Date(key) would read the key as UTC and name the previous day west of
 * Greenwich. An unreadable key gives null, and the analytics label is dropped instead of sent broken.
 */
export const parseCalendarDay = (day: CalendarDay): Date | null => {
	return DateTimeFormat.parse(day, false, DAY_PARSE_FORMAT, DAY_PARSE_FORMAT);
};
