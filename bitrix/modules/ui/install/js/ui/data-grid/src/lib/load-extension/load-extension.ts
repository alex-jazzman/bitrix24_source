import { Loc, Runtime, Text } from 'main.core';
import { Center } from 'ui.notification';
import { type createUtcDate, type DatePicker, type DatePickerEvent } from 'ui.date-picker';
import { type CheckboxList } from 'ui.dialogs.checkbox-list';
import { type MessageBox } from 'ui.dialogs.messagebox';
import { type Dialog } from 'ui.entity-selector';
import { type ProgressBar } from 'ui.progressbar';

export type DatePickerExports = {
	DatePicker: typeof DatePicker,
	DatePickerEvent: typeof DatePickerEvent,
	createUtcDate: typeof createUtcDate,
};

export type EntitySelectorExports = {
	Dialog: typeof Dialog,
};

export type CheckboxListExports = {
	CheckboxList: typeof CheckboxList,
};

export type MessageBoxExports = {
	MessageBox: typeof MessageBox,
};

export type ProgressBarExports = {
	ProgressBar: typeof ProgressBar,
};

/** Says that what a click asked for did not come: an extension or the data of a popup. */
export function notifyLoadError(): void
{
	Center.notify({ content: Text.encode(Loc.getMessage('UI_DATA_GRID_LOAD_ERROR') ?? ''), autoHideDelay: 4000 });
}

/**
 * The popups of the editors, of the bulk panel and of the column settings come with heavy extensions of their
 * own that the first render of a grid does not need: each one is loaded when its popup is first opened, and
 * main.core keeps it for the next one. A load that failed says so; the caller drops what it was opening.
 */
export function loadExtension<T>(name: string): Promise<T>
{
	return (Runtime.loadExtension(name) as unknown as Promise<T>).catch((error: unknown): never => {
		notifyLoadError();

		throw error;
	});
}
