/* eslint-disable */
/**
 * What the form opens the panel with (TPL-21, TPL-40). The address of the field is required; the rest
 * is the unsaved state of the form and overrides the answer of API-40 where it is filled.
 *
 * `isReset` is part of that unsaved state: the form holds a reset it has not written yet, so the texts
 * the answer carries are the ones the very next save takes away and the panel starts from none of them.
 */
type PanelOptions = {
	entityTypeId: number;
	categoryId?: number | null;
	fieldName: string;
	fieldTitle?: string;
	currentLanguageId?: string;
	texts?: LanguageTexts;
	defaultTexts?: LanguageTexts;
	helpArticleCode?: string | null;
	maxLength?: number;
	isReset?: boolean;
};

type LanguageTexts = {
	[languageId: string]: string;
};

/**
 * What the form gets back: the languages that changed and nothing else.
 *
 * `isReset` is the answer of the reset and stands beside them rather than among them: it takes the hint
 * away on every language of the field, including the ones the panel was never drawn for, and the removal
 * is made by the server (API-21). A reset carries no changed language at all.
 */
type PanelResult = {
	changedLanguages: LanguageTexts;
	helpArticleCode: string | null;
	isReset: boolean;
};

/**
 * The answer of API-40. `texts` are the raw texts of the administrator, `defaultTexts` the phrases of
 * the product; both are sparse - a language with no record of its own is simply absent.
 */
type PanelData = {
	languages: PanelLanguage[];
	texts: LanguageTexts;
	defaultTexts: LanguageTexts;
	helpArticleCode: string | null;
	maxLength: number;
};

/**
 * A language of the portal as the panel shows it (API-40). The order is the one of the source: the
 * current language comes first, and the panel never sorts it again.
 */
type PanelLanguage = {
	id: string;
	name: string;
	isBeta: boolean;
	isCurrent: boolean;
};

declare namespace BX.Crm {
	/**
	 * The hint of a system field in every language of the portal (TPL-40).
	 *
	 * The panel saves nothing: it hands the languages that changed back to the form, and the form writes
	 * them when it is saved itself. So the promise is resolved by the button of the save of the panel and
	 * by nothing else - a cancelled panel, a closed slider and `Esc` reject it, and the form stays as it
	 * was.
	 */
	class SystemFieldDescriptionLanguagePanel {
		static open(options: PanelOptions): Promise<PanelResult>;
		constructor(options: PanelOptions);
	}
}
