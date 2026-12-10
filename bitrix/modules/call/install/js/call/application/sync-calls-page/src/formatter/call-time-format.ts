import { DateTimeFormat } from 'main.date';

// The label on the right of a row: today it is the time, this week the day of the week, this year
// the day with a short month, older than that the date with a year. Formats come from the culture
// of the portal, so the function keeps no names of months or days of its own.

// DateTimeFormat.format() takes a format string in the PHP notation, not the name of a culture
// constant: the names are resolved by getFormat(), which reads the settings of main.date.
const SHORT_TIME = DateTimeFormat.getFormat('SHORT_TIME_FORMAT');
const DAY_SHORT_MONTH = DateTimeFormat.getFormat('DAY_SHORT_MONTH_FORMAT');
const MEDIUM_DATE = DateTimeFormat.getFormat('MEDIUM_DATE_FORMAT');

// A literal format code, the symbol of the day of the week in the PHP notation: the short name of
// the day still comes from the culture, format() puts it in.
const DAY_OF_WEEK = 'D';

const DAYS_IN_WEEK = 7;

// The bounds are counted from the start of a day and of a week rather than by subtracting a number
// of hours: "yesterday at 23:50" and "today at 00:10" differ by the date and not by twenty minutes.
function startOfDay(date: Date): Date
{
	const start = new Date(date.getTime());

	start.setHours(0, 0, 0, 0);

	return start;
}

function startOfWeek(date: Date): Date
{
	const start = startOfDay(date);
	// The week is taken to start on Monday: main.date carries no start of the week, and getDay()
	// counts from Sunday.
	const daysFromMonday = (start.getDay() + DAYS_IN_WEEK - 1) % DAYS_IN_WEEK;

	start.setDate(start.getDate() - daysFromMonday);

	return start;
}

function startOfYear(date: Date): Date
{
	const start = startOfDay(date);

	start.setMonth(0, 1);

	return start;
}

export function formatCallTime(date: Date | null, now: Date = new Date()): string
{
	// a row with an unreadable date is drawn without a time label instead of failing
	if (date === null)
	{
		return '';
	}

	if (date >= startOfDay(now))
	{
		return DateTimeFormat.format(SHORT_TIME, date);
	}

	if (date >= startOfWeek(now))
	{
		return DateTimeFormat.format(DAY_OF_WEEK, date);
	}

	if (date >= startOfYear(now))
	{
		return DateTimeFormat.format(DAY_SHORT_MONTH, date);
	}

	return DateTimeFormat.format(MEDIUM_DATE, date);
}
