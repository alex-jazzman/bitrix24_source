/**
 * The offset of a named time zone from UTC at a moment, daylight saving time included, as the zone had it
 * on that date. The zone of the browser takes no part. Nothing here reads the store, writes to the console
 * or goes to the network.
 */

import { Type } from 'main.core';

const FORMATTER_PART_TYPES = ['year', 'month', 'day', 'hour', 'minute', 'second'];

/**
 * A formatter per zone name, or null when the name could not make one; kept for the life of the page.
 *
 * @type {Map<string, ?Intl.DateTimeFormat>}
 */
const formatters = new Map();

/**
 * @param {string} timeZone
 * @returns {?Intl.DateTimeFormat}
 */
function getFormatter(timeZone)
{
	if (formatters.has(timeZone))
	{
		return formatters.get(timeZone);
	}

	let formatter = null;
	try
	{
		formatter = new Intl.DateTimeFormat('en-US', {
			timeZone,
			hourCycle: 'h23',
			numberingSystem: 'latn',
			year: 'numeric',
			month: '2-digit',
			day: '2-digit',
			hour: '2-digit',
			minute: '2-digit',
			second: '2-digit',
		});
	}
	catch
	{
		formatter = null;
	}

	formatters.set(timeZone, formatter);

	return formatter;
}

/**
 * The offset of the zone from UTC at the moment, in seconds. A zone without a name or with a name the
 * browser does not know gives the fallback offset; a failure to split the moment into parts gives null.
 *
 * @param {*} timeZone
 * @param {number} timestamp Unix seconds.
 * @param {number} fallbackOffset Seconds.
 * @returns {?number}
 */
export function getTimeZoneOffset(timeZone, timestamp, fallbackOffset)
{
	if (!Type.isStringFilled(timeZone))
	{
		return fallbackOffset;
	}

	const formatter = getFormatter(timeZone);
	if (formatter === null)
	{
		return fallbackOffset;
	}

	let parts = null;
	try
	{
		parts = formatter.formatToParts(timestamp * 1000);
	}
	catch
	{
		return null;
	}

	const values = new Map();
	(Type.isArray(parts) ? parts : []).forEach((part) => {
		if (FORMATTER_PART_TYPES.includes(part?.type))
		{
			values.set(part.type, Number(part.value));
		}
	});

	const complete = FORMATTER_PART_TYPES.every((type) => Number.isInteger(values.get(type)));
	if (!complete)
	{
		return null;
	}

	const zoneWallClock = Date.UTC(
		values.get('year'),
		values.get('month') - 1,
		values.get('day'),
		values.get('hour'),
		values.get('minute'),
		values.get('second'),
	) / 1000;

	return zoneWallClock - timestamp;
}
