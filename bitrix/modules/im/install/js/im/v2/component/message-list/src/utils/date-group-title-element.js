import { DateFormatter } from 'im.v2.lib.date-formatter';

// the divider is the only element of the list carrying a day
export const getDateGroupTitleElement = (container: HTMLElement, date: Date): ?HTMLElement => {
	return container.querySelector(`[data-date="${DateFormatter.formatDay(date)}"]`);
};
