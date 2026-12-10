import { Type } from 'main.core';

const MS_IN_DAY = 24 * 60 * 60 * 1000;

const toLocalMidnight = (date: Date): Date => {
	return new Date(date.getFullYear(), date.getMonth(), date.getDate());
};

/**
 * Full days between the day of `date` and the day of `today`, counted in the user's own calendar:
 * both ends are reduced to local midnight, so a jump made a minute before midnight counts the same
 * as one made at noon of the same day, and rounding absorbs the 23/25-hour days of a DST switch.
 * An unusable date gives null - the caller drops its label instead of sending `daysCnt_NaN`.
 */
export function getDaysFromToday(date: Date, today: Date = new Date()): number | null
{
	if (!Type.isDate(date) || Number.isNaN(date.getTime()))
	{
		return null;
	}

	return Math.round((toLocalMidnight(today).getTime() - toLocalMidnight(date).getTime()) / MS_IN_DAY);
}
