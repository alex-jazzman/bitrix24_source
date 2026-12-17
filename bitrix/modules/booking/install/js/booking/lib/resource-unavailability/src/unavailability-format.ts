import { DateTimeFormat } from 'main.date';

import { Timezone } from 'booking.lib.timezone';

import { type ResourceUnavailabilityInput } from './types';

const millisecondsInSecond = 1000;

export function formatUnavailableUntil(resource: ResourceUnavailabilityInput, timeZone: string): string
{
	return formatMoment(resource.unavailableUntil, timeZone);
}

export function formatUnavailableFrom(resource: ResourceUnavailabilityInput, timeZone: string): string
{
	return formatMoment(resource.unavailableFrom, timeZone);
}

// Each moment is shifted by the offset of its own date: one offset for the day on screen breaks across DST.
function formatMoment(momentSeconds: number | null, timeZone: string): string
{
	if (momentSeconds === null)
	{
		return '';
	}

	const shownTs = Timezone.toShownTs(momentSeconds * millisecondsInSecond, timeZone);
	const shownNowTs = Timezone.toShownTs(Date.now(), timeZone);

	const seconds = shownTs / millisecondsInSecond;
	const isCurrentYear = new Date(shownTs).getFullYear() === new Date(shownNowTs).getFullYear();

	const dateFormat = DateTimeFormat.getFormat(isCurrentYear ? 'DAY_MONTH_FORMAT' : 'LONG_DATE_FORMAT');
	const date = DateTimeFormat.format(dateFormat, seconds);
	const time = DateTimeFormat.format(DateTimeFormat.getFormat('SHORT_TIME_FORMAT'), seconds);

	return `${date} ${time}`;
}
