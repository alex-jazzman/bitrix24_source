import { Type } from 'main.core';
import { DateTimeFormat } from 'main.date';

const MS_IN_SECOND = 1000;

/** A moment of the diagnostics (unix seconds) in the date and time format of the portal. */
export function formatRunTime(seconds: ?number): string
{
	if (!Type.isNumber(seconds))
	{
		return '';
	}

	return DateTimeFormat.format(DateTimeFormat.getFormat('FORMAT_DATETIME'), new Date(seconds * MS_IN_SECOND));
}
