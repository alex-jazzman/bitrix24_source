import { Type } from 'main.core';
import { DateTimeFormat, DurationFormat, Timezone } from 'main.date';

export function resetTimestamp(resetAt: string | null): number | null
{
	if (!Type.isStringFilled(resetAt))
	{
		return null;
	}

	const timestamp = Date.parse(resetAt);

	return Number.isFinite(timestamp) ? timestamp : null;
}

export function formatResetDate(timestamp: number): string
{
	return DateTimeFormat.format(
		DateTimeFormat.getFormat('FORMAT_DATETIME'),
		Timezone.UserTime.getDate(timestamp / 1000),
	);
}

export function formatResetDuration(timestamp: number, now: number): string
{
	return new DurationFormat(Math.ceil((timestamp - now) / 60000) * 60000)
		.format({ format: 'd H i', style: 'short' });
}

export function formatTileResetDuration(timestamp: number, now: number): string
{
	const milliseconds = Math.max(0, Math.ceil((timestamp - now) / 60000) * 60000);

	return new DurationFormat(milliseconds)
		.format({ format: milliseconds >= 86400000 ? 'd H' : 'H i', style: 'short' });
}
