import { Loc } from 'main.core';
import { ARTICLE_IMPORT_FORMATS, articleImportLabel } from 'note.core';

const BYTES_IN_MEGABYTE = 1_048_576;

export type ImportRefusal = {
	reason: 'format' | 'size',
	format?: ?{ label: string, maxBytes: number },
};

/**
 * The words of a file refused by its format or its size: the same in the zone of the window and in the
 * toast after the picker of the app.
 */
export function importRefusalPhrase(
	{ reason, format = null }: ImportRefusal,
	formats: ReadonlyArray<Object> = ARTICLE_IMPORT_FORMATS,
): string
{
	if (reason === 'size' && format)
	{
		return Loc.getMessage('NOTE_EDITOR_IMPORT_DIALOG_REFUSE_SIZE_MSGVER_1', {
			'#FORMAT#': format.label,
			'#SIZE#': String(Math.round(format.maxBytes / BYTES_IN_MEGABYTE * 10) / 10),
		}) ?? '';
	}

	return Loc.getMessage('NOTE_EDITOR_IMPORT_DIALOG_REFUSE_FORMAT_MSGVER_1', {
		'#FORMAT#': articleImportLabel(formats),
	}) ?? '';
}
