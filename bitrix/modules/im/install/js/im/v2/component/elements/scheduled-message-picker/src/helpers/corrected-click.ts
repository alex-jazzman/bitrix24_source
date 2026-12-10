import { Type } from 'main.core';

import { correctedSendAtInHour, correctedSendAtOnDay, type CalendarDay } from 'im.v2.lib.scheduled-message';

const HOUR_SELECTOR = '[data-hour]';
const DAY_SELECTOR = '[data-day][data-month][data-year]';

const getClickedHour = (target: Element): number | null => {
	const hourItem = target.closest<HTMLElement>(HOUR_SELECTOR);

	return hourItem ? Number(hourItem.dataset.hour) : null;
};

const getClickedDay = (target: Element): CalendarDay | null => {
	const dayItem = target.closest<HTMLElement>(DAY_SELECTOR);
	if (!dayItem)
	{
		return null;
	}

	const { year, month, day } = dayItem.dataset;

	return { year: Number(year), month: Number(month), day: Number(day) };
};

export const correctedSendAtOfClick = (target: EventTarget | null, sendAt: number): number | null => {
	if (!Type.isElementNode(target))
	{
		return null;
	}

	const hour = getClickedHour(target);
	if (hour !== null)
	{
		return correctedSendAtInHour(sendAt, hour);
	}

	const calendarDay = getClickedDay(target);

	return calendarDay ? correctedSendAtOnDay(sendAt, calendarDay) : null;
};
