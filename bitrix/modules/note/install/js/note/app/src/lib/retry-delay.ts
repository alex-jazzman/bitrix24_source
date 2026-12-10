const SECONDS_IN_MINUTE = 60;
const SECONDS_IN_HOUR = 3600;

function pad(value)
{
	return String(value).padStart(2, '0');
}

/**
 * The wait as the whole number of seconds everything downstream counts in: anything the server,
 * the route context or a stale timer cannot offer as a positive number is no wait at all.
 */
export function toWholeSeconds(value)
{
	const parsed = Number(value);
	if (!Number.isFinite(parsed) || parsed <= 0)
	{
		return 0;
	}

	return Math.ceil(parsed);
}

/**
 * The wait before a new access request is allowed, as a clock readout: `M:SS`, or `H:MM:SS` once the
 * server hands out an interval of an hour or more.
 *
 * Digits only, so the same string reads the same in every language and no plural forms are needed
 * for the steps the server picks (1/5/10/30/60 minutes, then hours).
 */
export function formatRetryDelay(seconds)
{
	const total = toWholeSeconds(seconds);
	const minutes = Math.floor((total % SECONDS_IN_HOUR) / SECONDS_IN_MINUTE);
	const restSeconds = total % SECONDS_IN_MINUTE;

	if (total < SECONDS_IN_HOUR)
	{
		return `${minutes}:${pad(restSeconds)}`;
	}

	return `${Math.floor(total / SECONDS_IN_HOUR)}:${pad(minutes)}:${pad(restSeconds)}`;
}
