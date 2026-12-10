import { Event } from 'main.core';
import { NoteNativeSheet } from 'note.ui.mobile-bridge';

import type { ImportChoice } from './import-choice-dialog';

const CHOICES: Array<string> = ['append', 'replace'];

/**
 * The same question as `askImportChoice`, asked by the native menu of the app. Only an answer counts:
 * a swipe, a tap past the menu, the back press and aborting `signal` answer null.
 *
 * @param {{fileName: string, labels: Object}} options
 * @param {?AbortSignal} signal
 * @param {Object} sheet the facade of native sheets
 * @return {Promise<'append'|'replace'|null>}
 */
export async function askImportChoiceSheet(
	{ fileName, labels }: { fileName: string, labels: Object },
	signal: ?AbortSignal = null,
	sheet: Object = NoteNativeSheet,
): Promise<ImportChoice>
{
	if (signal?.aborted === true)
	{
		return null;
	}

	const text = (key: string): string => String(labels?.[key] || '');
	let settled = false;
	// Another sheet opened over this one has already answered it, so only an open question is closed.
	const dismiss = () => {
		if (!settled)
		{
			sheet.close();
		}
	};
	if (signal)
	{
		Event.bind(signal, 'abort', dismiss, { once: true });
	}

	try
	{
		// Replace is undone by the toast and the undo button, so it is not a destructive row.
		const choice = await sheet.open({
			kind: 'menu',
			title: text('sheetTitle'),
			// The whole name: the shell wraps a long one instead of cutting it.
			subtitle: text('sheetQuestion').replace('#NAME#', () => String(fileName ?? '')),
			sections: [{
				id: 'import',
				items: [
					{ id: 'append', title: text('sheetAppend'), icon: 'create' },
					{ id: 'replace', title: text('sheetReplace'), icon: 'replace' },
				],
			}],
		});
		const itemId = choice?.itemId;

		return CHOICES.includes(itemId) && signal?.aborted !== true ? itemId : null;
	}
	finally
	{
		settled = true;
		if (signal)
		{
			Event.unbind(signal, 'abort', dismiss);
		}
	}
}
