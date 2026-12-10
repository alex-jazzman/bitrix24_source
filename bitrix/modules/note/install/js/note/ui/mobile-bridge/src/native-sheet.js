import { Type } from 'main.core';

import { NoteBridgeEvent } from './events';
import { NoteMobileBridge } from './bridge';
import { NoteShellFeatures } from './shell-features';
import { normalizeSheet } from './sheet-descriptor';
import { repaintPage } from './page-repaint';

const SHEET_ID_PREFIX = 'note-sheet-';

type NoteSheetChoice = {
	itemId: string,
	value?: boolean | string,
};

const INPUT_ITEM_ID = 'submit';

type NativeSheetSources = {
	getFeatures: () => { sheets: boolean, inputSheet?: boolean },
	send: (name: string, data: Object) => boolean,
	subscribe: (name: string, handler: (data: Object) => void) => () => void,
	repaint?: (isWanted: () => boolean) => void,
};

export function createNativeSheet(sources: NativeSheetSources): Object
{
	let lastNumber = 0;
	let current: { sheetId: string, resolve: Function } | null = null;

	function settle(choice: NoteSheetChoice | null): void
	{
		const settled = current;
		current = null;
		settled?.resolve(choice);
	}

	// The answer of the shell is the moment its sheet leaves the screen. A sheet opened on the answer, as the
	// field of the name after "Rename", is left alone: drawn again under it, its field gets no keyboard.
	function settleFromShell(choice: NoteSheetChoice | null): void
	{
		settle(choice);
		sources.repaint?.(() => current === null);
	}

	// A sheet closed and opened again under the same id would take the late answer of the old one for
	// its own, so every sheet gets an id never used before and answers for any other id are dropped.
	function isCurrent(data: Object): boolean
	{
		return current !== null && Type.isPlainObject(data) && data.sheetId === current.sheetId;
	}

	sources.subscribe(NoteBridgeEvent.SHEET_SELECT, (data: Object) => {
		if (!isCurrent(data) || !Type.isStringFilled(data.itemId))
		{
			return;
		}

		const hasValue = Type.isBoolean(data.value) || Type.isString(data.value);
		settleFromShell(hasValue ? { itemId: data.itemId, value: data.value } : { itemId: data.itemId });
	});
	sources.subscribe(NoteBridgeEvent.SHEET_CLOSED, (data: Object) => {
		if (isCurrent(data))
		{
			settleFromShell(null);
		}
	});

	/**
	 * @param kind of the sheet to show; a kind the shell has not confirmed is not available even with sheets.
	 */
	function isAvailable(kind: ?string = null): boolean
	{
		const features = sources.getFeatures();
		if (features.sheets !== true)
		{
			return false;
		}

		return kind !== 'input' || features.inputSheet === true;
	}

	return {
		isAvailable,

		/**
		 * @param descriptor sheet of the contract, see normalizeSheet().
		 * @returns the choice of the reader, or null when the sheet was closed, replaced by another one
		 *          or could not be shown at all. What the choice means is up to the caller.
		 */
		open(descriptor: Object): Promise<NoteSheetChoice | null>
		{
			const sheet = isAvailable(descriptor?.kind ?? null) ? normalizeSheet(descriptor) : null;
			if (sheet === null)
			{
				return Promise.resolve(null);
			}

			settle(null);
			lastNumber++;
			const sheetId = `${SHEET_ID_PREFIX}${lastNumber}`;

			return new Promise((resolve: Function) => {
				current = { sheetId, resolve };
				if (!sources.send(NoteBridgeEvent.SHEET_OPEN, { sheetId, ...sheet }))
				{
					settle(null);
				}
			});
		},

		/**
		 * Asks one line of text in a sheet of the app.
		 *
		 * @param {{title?: string, value?: string, placeholder?: string, submitLabel?: string, maxLength?: number}}
		 * @returns the text as given back, trimmed; null when the sheet was closed or the text is empty.
		 */
		async askText(
			{ title = '', value = '', placeholder = '', submitLabel = '', maxLength = undefined }: Object = {},
		): Promise<string | null>
		{
			const answer = await this.open({
				kind: 'input',
				title,
				input: { value, placeholder, submitLabel, maxLength },
			});
			const text = answer?.itemId === INPUT_ITEM_ID && Type.isString(answer.value) ? answer.value.trim() : '';

			return text === '' ? null : text;
		},

		close(): void
		{
			if (current === null)
			{
				return;
			}

			sources.send(NoteBridgeEvent.SHEET_CLOSE, { sheetId: current.sheetId });
			settle(null);
		},
	};
}

/**
 * The only way of the page to a native sheet: one sheet at a time, its id given here and nowhere else.
 */
export const NoteNativeSheet = createNativeSheet({
	getFeatures: () => NoteShellFeatures.get(),
	send: (name, data) => NoteMobileBridge.send(name, data),
	subscribe: (name, handler) => NoteMobileBridge.subscribe(name, handler),
	repaint: (isWanted) => repaintPage(window, isWanted),
});
