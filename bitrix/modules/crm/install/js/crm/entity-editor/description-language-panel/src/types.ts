export type LanguageTexts = {
	[languageId: string]: string,
};

/**
 * A language of the portal as the panel shows it (API-40). The order is the one of the source: the
 * current language comes first, and the panel never sorts it again.
 */
export type PanelLanguage = {
	id: string,
	name: string,
	isBeta: boolean,
	isCurrent: boolean,
};

/**
 * The answer of API-40. `texts` are the raw texts of the administrator, `defaultTexts` the phrases of
 * the product; both are sparse - a language with no record of its own is simply absent.
 */
export type PanelData = {
	languages: PanelLanguage[],
	texts: LanguageTexts,
	defaultTexts: LanguageTexts,
	helpArticleCode: string | null,
	maxLength: number,
};

/**
 * What the form opens the panel with (TPL-21, TPL-40). The address of the field is required; the rest
 * is the unsaved state of the form and overrides the answer of API-40 where it is filled.
 *
 * `isReset` is part of that unsaved state: the form holds a reset it has not written yet, so the texts
 * the answer carries are the ones the very next save takes away and the panel starts from none of them.
 */
export type PanelOptions = {
	entityTypeId: number,
	categoryId?: number | null,
	fieldName: string,
	fieldTitle?: string,
	currentLanguageId?: string,
	texts?: LanguageTexts,
	defaultTexts?: LanguageTexts,
	helpArticleCode?: string | null,
	maxLength?: number,
	isReset?: boolean,
};

/**
 * What the form gets back: the languages that changed and nothing else.
 *
 * `isReset` is the answer of the reset and stands beside them rather than among them: it takes the hint
 * away on every language of the field, including the ones the panel was never drawn for, and the removal
 * is made by the server (API-21). A reset carries no changed language at all.
 */
export type PanelResult = {
	changedLanguages: LanguageTexts,
	helpArticleCode: string | null,
	isReset: boolean,
};

/** The state a row of a language is in (ALG-40); the values are the ones of `RowState`. */
export type LanguageRowState = 'current' | 'filled' | 'productDefault' | 'empty';

/**
 * One row of the panel as ALG-40 builds it. `value` is the text of this language and of no other one;
 * the phrase of the product stands in `placeholder`, so it is shown and never written.
 */
export type LanguageRowModel = {
	lang: PanelLanguage,
	value: string,
	placeholder: string,
	state: LanguageRowState,
	filledElsewhere: boolean,
};

/**
 * The rows of the panel and the counter of its header, built in one pass (ALG-40). `restLanguages` are
 * the languages with no row yet - the ones the search of the panel offers to add.
 */
export type LanguageRowSet = {
	rows: LanguageRowModel[],
	restLanguages: PanelLanguage[],
	filledCount: number,
	totalCount: number,
	filledLanguageNames: string[],
};

/** What the collect of the changes reads of a row: its language and its text right now (ALG-41). */
export type EditableRow = {
	lang: PanelLanguage,
	value: string,
};
