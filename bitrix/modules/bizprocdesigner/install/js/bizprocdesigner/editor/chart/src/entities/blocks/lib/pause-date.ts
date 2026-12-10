/**
 * The pause (DelayActivity) and the date of its TimeoutTime as the settings dialog of the pause shows it:
 * the Unix timestamp shifted by the offset of the server time zone on the date of the value and written in
 * FORMAT_DATETIME of the page, as PHP gmdate would. Nothing here reads the store, uses the zone of the
 * browser, writes to the console or goes to the network.
 */

import { Type } from 'main.core';
import { DateTimeFormat, Timezone } from 'main.date';

import { getTimeZoneOffset } from './time-zone-offset.ts';

export const PAUSE_ACTIVITY_TYPE = 'delayactivity';
export const PAUSE_DATE_PROPERTY = 'TimeoutTime';
// 9999-12-31T23:59:59Z
export const PAUSE_TIMESTAMP_MAX = 253_402_300_799;

const TIMESTAMP_STRING_PATTERN = /^[1-9]\d*$/;

/**
 * @param {*} activity
 * @returns {boolean}
 */
export function isPauseActivity(activity)
{
	const type = activity?.Type;

	return Type.isString(type) && type.toLowerCase() === PAUSE_ACTIVITY_TYPE;
}

/**
 * @param {*} timestamp
 * @returns {boolean}
 */
function isPauseTimestampInRange(timestamp)
{
	return Number.isSafeInteger(timestamp) && timestamp > 0 && timestamp <= PAUSE_TIMESTAMP_MAX;
}

/**
 * The value of TimeoutTime as a number of Unix seconds, or null when it is not a positive integer written
 * plainly: an expression, a sign, a space, a leading zero, a fraction or an exponent give null.
 *
 * @param {*} value
 * @returns {?number}
 */
export function toPauseTimestamp(value)
{
	if (Type.isNumber(value))
	{
		return isPauseTimestampInRange(value) ? value : null;
	}

	if (Type.isString(value) && TIMESTAMP_STRING_PATTERN.test(value))
	{
		const timestamp = Number(value);

		return isPauseTimestampInRange(timestamp) ? timestamp : null;
	}

	return null;
}

/**
 * The date of the timestamp in the server time zone, or null when there is no date to show.
 *
 * @param {number} timestamp Unix seconds.
 * @param {*} timeZone The name of the server time zone.
 * @param {number} [fallbackOffset] Seconds; used when the zone has no name or an unknown one.
 * @returns {?string}
 */
export function formatPauseDate(timestamp, timeZone, fallbackOffset = Timezone.Offset.SERVER_TO_UTC)
{
	const offset = getTimeZoneOffset(timeZone, timestamp, fallbackOffset);
	if (offset === null)
	{
		return null;
	}

	try
	{
		const format = DateTimeFormat.getFormat('FORMAT_DATETIME');
		if (!Type.isStringFilled(format))
		{
			return null;
		}

		const date = DateTimeFormat.format(format, timestamp + offset, null, true);

		return Type.isString(date) && !date.includes('NaN') ? date : null;
	}
	catch
	{
		return null;
	}
}
