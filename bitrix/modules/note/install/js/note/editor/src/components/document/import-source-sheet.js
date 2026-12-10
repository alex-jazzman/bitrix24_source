import { Event, Loc } from 'main.core';
import { articleImportLabel } from 'note.core';
import { NoteNativeSheet } from 'note.ui.mobile-bridge';

export type ImportSource = 'files' | 'disk' | null;

const SOURCES: Set<string> = new Set(['files', 'disk']);

/**
 * The menu «Импорт в статью» of the app: the help with the formats under the title and where the file comes
 * from. Only a row counts: a swipe, a tap past the menu, the back press and aborting `signal` answer null.
 */
export async function askImportSource(
	{ signal = null }: { signal?: ?AbortSignal } = {},
	sheet: Object = NoteNativeSheet,
): Promise<ImportSource>
{
	if (signal?.aborted === true)
	{
		return null;
	}

	let settled = false;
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

	const formats = articleImportLabel();
	try
	{
		const choice = await sheet.open({
			kind: 'menu',
			title: Loc.getMessage('NOTE_EDITOR_IMPORT_DIALOG_TITLE') ?? '',
			info: { text: Loc.getMessage('NOTE_EDITOR_IMPORT_DIALOG_HINT_MSGVER_1', { '#FORMAT#': formats }) ?? '' },
			sections: [{
				id: 'source',
				items: [
					{ id: 'files', title: Loc.getMessage('NOTE_EDITOR_IMPORT_SOURCE_DEVICE') ?? '', icon: 'device' },
					{ id: 'disk', title: Loc.getMessage('NOTE_EDITOR_IMPORT_SOURCE_DISK') ?? '', icon: 'disk' },
				],
			}],
		});
		const itemId = choice?.itemId;

		return SOURCES.has(itemId) && signal?.aborted !== true ? itemId : null;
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
