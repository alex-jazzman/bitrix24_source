// Cross-module contract: calendar and disk set and read __utc themselves, so renaming it here breaks both.
/* eslint-disable no-underscore-dangle, @bitrix24/bitrix24-rules/no-pseudo-private */

import { type UtcDate } from '../date-picker-options';

export function cloneDate(date: Date): Date
{
	const newDate = new Date(date.getTime());
	if ((date as UtcDate).__utc)
	{
		(newDate as UtcDate).__utc = true;
	}

	return newDate;
}
