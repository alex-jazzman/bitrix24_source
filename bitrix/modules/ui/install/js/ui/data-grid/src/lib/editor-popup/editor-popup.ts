import { Type } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { type DatePicker } from 'ui.date-picker';
import { type Dialog as EntityDialog, type Item as EntityItem } from 'ui.entity-selector';

import { fromWallClock, toWallClock } from '../date-format/date-format';
import { type DatePickerExports, type EntitySelectorExports } from '../load-extension/load-extension';
import { type UserValue } from '../../model/grid/types';

export type DatePickerOptions = {
	/** The node the picker is bound to, such as the cell. */
	target: HTMLElement,
	/** The date chosen before, seconds, or none. */
	seconds: number | null,
	withTime: boolean,
	/** A day is picked, or a day and a time once the picker of both closes: seconds. */
	onPick: (seconds: number) => void,
	/** The picker closed with nothing picked. */
	onCancel: () => void,
};

/**
 * The picker of a date of the editors, shown at once. It works with the wall clock read in UTC: the day of the
 * server, the time of the user. A day alone goes as it is picked; a day with a time once the picker closes.
 */
export function showEditorDatePicker(
	{ DatePicker: Picker, DatePickerEvent, createUtcDate }: DatePickerExports,
	options: DatePickerOptions,
): DatePicker
{
	const { withTime, seconds } = options;
	const wall = Type.isNumber(seconds) ? new Date(toWallClock(seconds, withTime) * 1000) : null;
	let picked: Date | null = null;
	let isDone = false;
	const pick = (date: Date): void => {
		isDone = true;
		options.onPick(Math.floor(fromWallClock(date.getTime() / 1000, withTime)));
	};

	const picker = new Picker({
		targetNode: options.target,
		selectionMode: 'single',
		enableTime: withTime,
		selectedDates: wall ? [createUtcDate(
			wall.getUTCFullYear(),
			wall.getUTCMonth(),
			wall.getUTCDate(),
			wall.getUTCHours(),
			wall.getUTCMinutes(),
		)] : [],
		hideOnSelect: !withTime,
		autoHide: true,
		popupOptions: {
			events: {
				onClose: (): void => {
					if (isDone)
					{
						return;
					}

					if (withTime && picked)
					{
						pick(picked);

						return;
					}

					isDone = true;
					options.onCancel();
				},
			},
		},
	});
	picker.subscribe(DatePickerEvent.SELECT, (event: BaseEvent): void => {
		picked = event.getData().date;
		if (!withTime && picked)
		{
			pick(picked);
		}
	});
	picker.show();

	return picker;
}

export type UserDialogOptions = {
	target: HTMLElement,
	current: UserValue | null,
	onPick: (user: UserValue) => void,
	/** The dialog hid with nobody picked. */
	onCancel: () => void,
};

/** The selector of a person of the editors, of the people of the company only, shown at once. */
export function showEditorUserDialog(Dialog: EntitySelectorExports['Dialog'], options: UserDialogOptions): EntityDialog
{
	let isDone = false;
	const dialog = new Dialog({
		targetNode: options.target,
		multiple: false,
		dropdownMode: true,
		hideOnSelect: true,
		enableSearch: true,
		width: 360,
		height: 380,
		// The people of the company only, as the selectors of the group actions and of CRM offer.
		entities: [{ id: 'user', options: { intranetUsersOnly: true, inviteEmployeeLink: false } }],
		preselectedItems: options.current ? [['user', options.current.id]] : [],
		events: {
			'Item:onSelect': (event: BaseEvent): void => {
				const item: EntityItem = event.getData().item;
				isDone = true;
				options.onPick({
					id: Number(item.getId()),
					name: String(item.getTitle()),
					avatar: item.getAvatar() || undefined,
				});
			},
			onHide: (): void => {
				if (!isDone)
				{
					isDone = true;
					options.onCancel();
				}
			},
		},
	});
	dialog.show();

	return dialog;
}
