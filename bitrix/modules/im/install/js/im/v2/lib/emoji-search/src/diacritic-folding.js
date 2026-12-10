// CLDR spells emoji names with letters most people do not type: `Zurückspulen`, `straße`,
// `төрт жапырақты жоңышқа`. The tables below map those letters onto the ones a plain keyboard
// produces, so the folded form is built once — with the index and with the query — and the search
// loop keeps comparing strings with `===` and `startsWith` instead of calling into ICU.
//
// `Intl.Collator` with `sensitivity: 'base'` is the reference these tables are checked against in
// tests. It covers the German rows and `ё`, but identifies none of the Kazakh rows in any locale,
// `kk` included, which is why the table exists at all. The Kazakh rows are derived from the CLDR
// alphabet and are not proofread by a native speaker yet.
const FOLDING_TABLES = Object.freeze({
	en: {},
	de: {
		ä: 'a',
		ö: 'o',
		ü: 'u',
		ß: 'ss',
	},
	ru: {
		ё: 'е',
	},
	kk: {
		ә: 'а',
		ғ: 'г',
		қ: 'к',
		ң: 'н',
		ө: 'о',
		ұ: 'у',
		ү: 'у',
		һ: 'х',
		і: 'и',
		ё: 'е',
	},
});

export type FoldingTable = {[character: string]: string};

const keepAsIs = (text: string): string => text;

const createFolder = (table: FoldingTable): ((string) => string) => {
	const characters = Object.keys(table);
	if (characters.length === 0)
	{
		return keepAsIs;
	}

	const pattern = new RegExp(`[${characters.join('')}]`, 'gu');

	return (text: string) => text.replaceAll(pattern, (character) => table[character]);
};

const tablesByLocale: Map<string, FoldingTable> = new Map(Object.entries(FOLDING_TABLES));
const foldersByLocale: Map<string, (string) => string> = new Map(
	[...tablesByLocale].map(([locale, table]) => [locale, createFolder(table)]),
);

export const foldDiacritics = (text: string, locale: string): string => {
	return (foldersByLocale.get(locale) ?? keepAsIs)(text);
};

export const getFoldingTable = (locale: string): FoldingTable => {
	return tablesByLocale.get(locale) ?? {};
};

export const getFoldingLocales = (): string[] => {
	return [...tablesByLocale.keys()];
};
