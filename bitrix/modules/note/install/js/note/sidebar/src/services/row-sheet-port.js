import { NoteNativeSheet } from 'note.ui.mobile-bridge';

export type RowSheetChoice = { itemId: string, value?: boolean };

export type RowSheetPort = {
	isNative: () => boolean,
	open: (spec: Object) => Promise<RowSheetChoice | null>,
	close: () => void,
	canAskText: () => boolean,
	askText: (spec: Object) => Promise<string | null>,
};

/**
 * The way of the sidebar to the native sheets. The facade owns the protocol - the sheet id, foreign
 * answers, one sheet at a time - so nothing of it is kept here.
 */
export function createRowSheetPort(sheet: Object = NoteNativeSheet): RowSheetPort
{
	return {
		isNative: (): boolean => sheet.isAvailable() === true,
		open: (spec: Object): Promise<RowSheetChoice | null> => sheet.open(spec),
		close: (): void => {
			sheet.close();
		},
		// The field of the app: after a native sheet the page gets no keyboard of its own.
		canAskText: (): boolean => sheet.isAvailable('input') === true,
		askText: (spec: Object): Promise<string | null> => sheet.askText(spec),
	};
}
