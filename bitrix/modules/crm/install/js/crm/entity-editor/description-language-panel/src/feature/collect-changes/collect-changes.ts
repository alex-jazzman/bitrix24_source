import { type EditableRow, type LanguageTexts } from '../../types';

/**
 * The text every row started with, trimmed - the yardstick the collect of the changes measures by
 * (ALG-41). It is taken while the rows are built, so a language that arrives later starts from nothing.
 */
export function takeSnapshot(rows: EditableRow[]): LanguageTexts
{
	return Object.fromEntries(rows.map((row: EditableRow) => [row.lang.id, row.value.trim()]));
}

/**
 * The languages that changed and nothing else (ALG-41).
 *
 * A language whose text stands as it stood is absent from the answer rather than present and empty: the
 * form writes what it is handed, and an unchanged key coming back empty would wipe the language of
 * another administrator. An empty string on a language that did change is the signal to delete the
 * record of that language - the panel deletes nothing itself and adds no reading of its own to CMD-02.
 *
 * Both sides of the comparison are trimmed, so a space typed and taken back is not an edit; and the
 * phrase of the product never is one, because it lives in the placeholder and leaves the value empty.
 */
export function collectChanges(rows: EditableRow[], snapshot: LanguageTexts): LanguageTexts
{
	const changed: LanguageTexts = {};

	rows.forEach((row: EditableRow) => {
		const value = row.value.trim();

		if (value !== (snapshot[row.lang.id] ?? ''))
		{
			changed[row.lang.id] = value;
		}
	});

	return changed;
}

/**
 * Whether the reset has anything at all to take away - the answer the action of the reset is offered or
 * blocked by. It is counted over the very rows the panel shows, because that is what the question of the
 * reset is asked about: a panel showing nothing of the administrator has nothing to ask.
 */
export function hasOwnRecords(snapshot: LanguageTexts): boolean
{
	return ownRecordLanguages(snapshot).length > 0;
}

/**
 * The languages of the panel that carry a text of the administrator (ALG-41) - what the question of the
 * reset marks and names, and nothing more.
 *
 * The reset itself is a flag the form sends and the server acts on: the removal covers every language of
 * the level, including the ones this panel was never drawn for - a language switched off on the portal
 * or hidden from it keeps no row the interface could ever take away again.
 */
export function ownRecordLanguages(snapshot: LanguageTexts): string[]
{
	return Object.entries(snapshot)
		.filter(([, text]: [string, string]) => text !== '')
		.map(([languageId]: [string, string]) => languageId)
	;
}
