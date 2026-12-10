import { Dom, Type } from 'main.core';

import { isHourAvailable, isMinuteAvailable } from 'im.v2.lib.scheduled-message';

const UNAVAILABLE_CLASS = '--bx-im-unavailable';

type TimeColumns = {
	getHoursContainer: () => HTMLElement,
	getMinutesContainer: () => HTMLElement,
};

type TimePickerHost = {
	getCurrentView: () => string,
	getPicker: (pickerId: string) => unknown,
};

const markColumn = (column: HTMLElement, valueName: string, isAvailable: (value: number) => boolean): void => {
	[...column.children].forEach((item: Element) => {
		const timeItem = item as HTMLElement;
		const value = Number(timeItem.dataset[valueName]);
		if (!Number.isInteger(value))
		{
			return;
		}

		const unavailable = !isAvailable(value);
		Dom.toggleClass(timeItem, UNAVAILABLE_CLASS, unavailable);
		Dom.attr(timeItem, 'aria-disabled', unavailable ? 'true' : null);
	});
};

export const isUnavailableTime = (target: EventTarget | null): boolean => {
	return Type.isElementNode(target) && target.closest(`.${UNAVAILABLE_CLASS}`) !== null;
};

export const markUnavailableTimes = (datePicker: TimePickerHost | null, sendAt: number): void => {
	if (!datePicker || datePicker.getCurrentView() !== 'time')
	{
		return;
	}

	const columns = datePicker.getPicker('time') as TimeColumns | null;
	if (!columns)
	{
		return;
	}

	markColumn(columns.getHoursContainer(), 'hour', (hour: number) => isHourAvailable(sendAt, hour));
	markColumn(columns.getMinutesContainer(), 'minute', (minute: number) => isMinuteAvailable(sendAt, minute));
};
