/* eslint-disable no-underscore-dangle */

import { Dom, Event, Loc, Runtime, Tag, Text, Type } from 'main.core';

import './styles/description-option.css';

export const DESCRIPTION_OPTION_ID = 'crmSystemFieldDescription';

const MAX_DESCRIPTION_LENGTH = 250;

const LANGUAGE_PANEL_EXTENSION = 'crm.entity-editor.description-language-panel';
const LANGUAGE_PANEL_CLASS_NAME = 'SystemFieldDescriptionLanguagePanel';

const META_CLASS = 'crm-entity-new-field-description-meta';
const COUNTER_CLASS = 'crm-entity-new-field-description-counter';
const LANGUAGE_CLASS = 'crm-entity-new-field-description-language';
const LANGUAGE_LINK_CLASS = 'crm-entity-new-field-description-language-link';
const ARTICLE_CLASS = 'crm-entity-new-field-description-article';
const OVERFLOW_CLASS = '--overflow';
const WAIT_CLASS = '--wait';

/**
 * The marks the tests walk the item of the description by (`references/testid-canon.md`) - the markup
 * this item adds to the input of the hint of the module ui, and only it: the input itself and the form
 * around it belong to the module ui.
 */
const TestId = Object.freeze({
	Meta: 'crm-system-field-description-meta',
	Counter: 'crm-system-field-description-counter',
	Language: 'crm-system-field-description-language',
	LanguageLink: 'crm-system-field-description-language-link',
	Article: 'crm-system-field-description-article',
	ArticleInput: 'crm-system-field-description-article-input',
});

/**
 * The configurator of the hint of the module ui for a system field - or nothing at all.
 *
 * Three answers have to be yes at once, and a no of any of them means there is no item in the form
 * rather than a switched off one: the feature is on for this portal (TPL-03), the class of the module
 * ui did arrive on the page, and the product lets this very field carry a description - the stop list
 * of the descriptions (API-03), which reaches the form in the projection of the setting (DTO-01).
 *
 * The answer is asked once, here, and the item of the form is drawn by the same answer
 * ({@see SystemFieldConfigurator.isDescriptionConfigurable}): the base class validates and saves
 * through this configurator the moment it exists, so a configurator without an item would validate a
 * field that was never drawn.
 */
export function createDescriptionConfigurator(editor: Object, field: ?Object): ?Object
{
	if (Type.isUndefined(BX.UI.EntityEditorUfConfigurators?.TooltipConfigurator))
	{
		return null;
	}

	if (editor?._settings?.crmSystemFieldDescriptionEnabled !== true)
	{
		return null;
	}

	if (!field || !BX.prop.getBoolean(field.getData(), 'descriptionConfigurable', false))
	{
		return null;
	}

	return new BX.UI.EntityEditorUfConfigurators.TooltipConfigurator('', editor, field);
}

/**
 * The panel of all languages, the way the form reaches it (TPL-21): its extension is loaded by the
 * first use of the way into it and not with the card. The form stands on every card of every user, while
 * the panel is opened by an administrator now and then, so the card does not carry it.
 *
 * It is loaded into the window of the form and looked for there, not in the root one: the slider of the
 * panel belongs to the root window whichever frame opens it, because `BX.SidePanel.Instance` is a getter
 * answering with the manager of the top window (`main/install/js/main/sidepanel/src/get-instance.ts`), and
 * the panel hands its own extension to `Layout.createContent`, which loads it into that same top window
 * (`ui/install/js/ui/sidepanel/layout/src/index.js`). So a card living in a frame of its own opens the
 * panel over itself and not inside its frame - the same way `crm.field.list-editor` does.
 *
 * A load that brought no panel is refused the same way as a load that failed.
 */
function loadLanguagePanel(): Promise<Object>
{
	return Runtime.loadExtension(LANGUAGE_PANEL_EXTENSION).then(() => {
		const panel = BX.Crm?.[LANGUAGE_PANEL_CLASS_NAME];
		if (!Type.isFunction(panel?.open))
		{
			throw new TypeError(`${LANGUAGE_PANEL_EXTENSION} brought no ${LANGUAGE_PANEL_CLASS_NAME}`);
		}

		return panel;
	});
}

/**
 * A count of the projection of the setting as it really arrives (DTO-01) - the active languages of the
 * portal, and the ones the field is already described in.
 *
 * The descriptor of a field reaches the page through `CUtil::PhpToJSObject`
 * (`main/classes/general/util.php`), and that serialiser writes every number as a text: the count the
 * server counted as `17` arrives as `'17'`. Taking the type literally is what keeps the caption of the
 * count away for good, so the value is brought back to a number here - the one place it enters the item
 * from, the way the choice of the pipeline of the neighbouring setting does it
 * ({@see BX.Crm.EntityFieldCategoryScopeConfigurator.toCategoryId}).
 *
 * Both spellings are read by one and the same rule, and anything that is not a whole positive count is
 * nothing to count against - the row of the language then keeps its plain caption instead of counting
 * against nothing.
 */
function toLanguageCount(value: mixed): number
{
	const count = Number(value);

	return Number.isInteger(count) && count > 0 ? count : 0;
}

/**
 * What the item of the description adds to the input of the hint of the module ui: the counter of the
 * length, the row of the language with the way into the panel of all of them (TPL-21) and the optional
 * code of the article of the help. The module ui is reused as it is and is not edited, so the block
 * grows below its own markup.
 *
 * The keys of the save are the ones of TPL-20 and are collected here as well: the item owns both its
 * markup and its answer, and the ancestor keeps neither.
 */
export class DescriptionOption
{
	#configurator: Object;
	#field: Object;
	#initialText: string = '';
	#initialHelpArticleCode: string = '';
	#textArea: ?HTMLTextAreaElement = null;
	#counter: ?HTMLElement = null;
	#helpArticleInput: ?HTMLInputElement = null;
	#languagePanelLink: ?HTMLElement = null;
	#isLanguagePanelLoading: boolean = false;

	#languageCount: number = 0;

	// how many languages the field is described in, counted by the server, and whether the current one is
	// among them - the form counts that one by its own input and leaves the rest to the count
	#filledLanguageCount: number = 0;
	#currentLanguageFilled: boolean = false;

	// only the languages the panel of TPL-21 gave back; the language of the administrator is added to
	// them from the input of the form itself
	#changedLanguages: Object = {};

	// the reset the panel answered with and the form has not written yet: the hint goes in every language
	// of the field, and the removal itself is made by the server (API-21)
	#isReset: boolean = false;

	constructor(configurator: Object, field: Object)
	{
		this.#configurator = configurator;
		this.#field = field;

		const data = field.getData();
		this.#initialHelpArticleCode = BX.prop.getString(data, 'descriptionHelpArticleCode', '');

		this.#languageCount = toLanguageCount(data ? data.descriptionLanguageCount : null);
		this.#filledLanguageCount = toLanguageCount(data ? data.descriptionFilledLanguageCount : null);
		this.#currentLanguageFilled = BX.prop.getBoolean(data, 'descriptionCurrentLanguageFilled', false);
	}

	prepareLayout(): HTMLElement
	{
		const input = this.#configurator.getInput();
		const layout = input.prepareLayout();

		this.#textArea = layout.querySelector('textarea');

		// the text the parser of the textarea gave back is the one the administrator typed: the server
		// sends the description encoded (ALG-20), and the reading closes that circle. Kept as the state
		// the form started from, so a text nobody touched is not written back as a change
		this.#initialText = input.getInputText();

		Dom.append(this.#renderMeta(), layout);
		Dom.append(this.#renderHelpArticle(), layout);

		this.#adjustPlaceholder();

		return layout;
	}

	/**
	 * The keys of the item in the parameters of the event `onSave` (TPL-20). `null` for the code of the
	 * article means "leave it as it is": an input nobody touched is not a change, and an emptied one is
	 * the removal of the code.
	 *
	 * The reset travels beside them and not among them: the item stays switched on, and the languages it
	 * removes are every language of the field rather than the ones this form can name (API-21).
	 */
	prepareSaveParams(): Object
	{
		return {
			changedLanguages: this.#collectChangedLanguages(),
			helpArticleCode: this.#collectHelpArticleCode(),
			isEnabled: this.#configurator.isInputEnabled(),
			isReset: this.#isReset,
		};
	}

	#collectChangedLanguages(): Object
	{
		const changedLanguages = { ...this.#changedLanguages };

		// the text of a switched off item is an empty one, and an emptied text is the removal of the
		// record rather than nothing to write
		const text = this.#configurator.getTooltip();
		const languageId = Loc.getMessage('LANGUAGE_ID');

		if (text !== this.#initialText && Type.isStringFilled(languageId))
		{
			changedLanguages[languageId] = text;
		}

		return changedLanguages;
	}

	#collectHelpArticleCode(): ?string
	{
		const code = (this.#helpArticleInput?.value ?? '').trim();

		return code === this.#initialHelpArticleCode ? null : code;
	}

	#renderMeta(): HTMLElement
	{
		this.#counter = Tag.render`<span class="${COUNTER_CLASS}" data-testid="${TestId.Counter}"></span>`;
		this.#adjustCounter();

		if (this.#textArea)
		{
			// the row of the language counts the current one by the input: a text typed here fills that
			// language, and an emptied one takes it out of the count the same moment
			Event.bind(this.#textArea, 'input', () => {
				this.#adjustCounter();
				this.#adjustLanguagePanelLink();
			});
		}

		return Tag.render`
			<div class="${META_CLASS}" data-testid="${TestId.Meta}">
				${this.#counter}
				${this.#renderLanguageRow()}
			</div>
		`;
	}

	/**
	 * The language of the administrator is named by the phrase itself: the text is written in the
	 * language of the interface, and that is the language the description is saved for. Beside it stands
	 * the count of how much of the description is written already.
	 *
	 * That count is the link into the panel of all languages (TPL-21) wherever the item itself is drawn -
	 * the setting is on for the portal (TPL-03) and the field may carry a description (DTO-01). Whether the
	 * panel is on the page does not matter: its extension is loaded by the click ({@see loadLanguagePanel}).
	 *
	 * A portal with a single active language gets the name of the language alone: the panel would hold
	 * one row, the very input of this form, and add nothing to it. A portal that said nothing about its
	 * languages (the count is none) keeps the way in, as it cannot be told apart from one with many.
	 */
	#renderLanguageRow(): HTMLElement
	{
		const language = Loc.getMessage('CRM_SYSTEM_FIELD_CONFIGURATOR_DESCRIPTION_LANGUAGE');
		const allLanguages = Loc.getMessage('CRM_SYSTEM_FIELD_CONFIGURATOR_DESCRIPTION_LANGUAGE_ALL');

		if (!Type.isStringFilled(language) || !Type.isStringFilled(allLanguages))
		{
			return Tag.render`<span class="${LANGUAGE_CLASS}" data-testid="${TestId.Language}"></span>`;
		}

		if (this.#languageCount === 1)
		{
			return Tag.render`
				<span class="${LANGUAGE_CLASS}" data-testid="${TestId.Language}">${Text.encode(language)}</span>
			`;
		}

		this.#languagePanelLink = Tag.render`
			<a class="ui-link ${LANGUAGE_LINK_CLASS}" data-testid="${TestId.LanguageLink}"></a>
		`;
		this.#adjustLanguagePanelLink();

		Event.bind(this.#languagePanelLink, 'click', () => this.#openLanguagePanel());

		return Tag.render`
			<span class="${LANGUAGE_CLASS}" data-testid="${TestId.Language}">
				${Text.encode(language)} &middot; ${this.#languagePanelLink}
			</span>
		`;
	}

	/**
	 * The caption of the way into the panel tells how much of the description is written: the languages
	 * filled against the active languages of the portal, counted by the server (DTO-01). A portal that
	 * answered nothing about its languages - the intranet is not installed there - keeps the plain
	 * caption instead of counting against nothing.
	 */
	#adjustLanguagePanelLink(): void
	{
		if (!this.#languagePanelLink)
		{
			return;
		}

		const filled = Loc.getMessage('CRM_SYSTEM_FIELD_CONFIGURATOR_DESCRIPTION_LANGUAGE_ALL_FILLED', {
			'#COUNT#': this.#filledCount(),
			'#TOTAL#': this.#languageCount,
		});

		const caption = this.#languageCount > 0 && Type.isStringFilled(filled)
			? filled
			: Loc.getMessage('CRM_SYSTEM_FIELD_CONFIGURATOR_DESCRIPTION_LANGUAGE_ALL')
		;

		this.#languagePanelLink.textContent = Type.isStringFilled(caption) ? caption : '';
	}

	/**
	 * How many languages the field is described in right now: the count of the server (DTO-01), corrected
	 * by what the form has done since it arrived.
	 *
	 * The texts themselves never reach the form - the panel reads them on the server side of its own
	 * (API-40) - so the correction is made of the two things the form does know: the input it edits the
	 * current language by, and the languages the panel gave back.
	 */
	#filledCount(): number
	{
		const count = this.#filledLanguageCount + this.#currentLanguageDelta() + this.#panelDelta();

		return Math.min(Math.max(count, 0), this.#languageCount);
	}

	/**
	 * What the panel changed in the languages the form does not edit itself: a text that came back written
	 * adds its language to the count, an emptied one takes it away.
	 *
	 * A language the panel merely reworded was counted by the server already and is counted here once
	 * more - the form never held its previous text to tell the two apart. The save settles it: the server
	 * counts the languages again and the card is drawn by that count.
	 */
	#panelDelta(): number
	{
		return Object.values(this.#changedLanguages).reduce(
			(delta: number, text: string) => delta + (Type.isStringFilled(text) ? 1 : -1),
			0,
		);
	}

	/**
	 * What the input of the form adds to the count of the server, or takes away from it: the current
	 * language is the one the item edits, and the server counted it as it was stored.
	 */
	#currentLanguageDelta(): number
	{
		const filledNow = Type.isStringFilled(this.#currentLanguageText());
		if (filledNow === this.#currentLanguageFilled)
		{
			return 0;
		}

		return filledNow ? 1 : -1;
	}

	/**
	 * The text the current language owns, which is not the same as the text standing in the input.
	 *
	 * A field described in another language alone still reaches the card with a hint: the reading side
	 * walks a chain of languages for it (ALG-02), and the input of the item is filled from that hint.
	 * Such a text belongs to the language it was written in until the administrator edits it here - the
	 * write leaves it alone for exactly that reason ({@see #collectChangedLanguages}) - so counting it
	 * as a language written would promise a language the save does not write, and handing it to the
	 * panel would show it in the row of the administrator as his own (rule 1 of the mode of all
	 * languages).
	 *
	 * The server is what tells the two apart: it counted the languages of the field without any chain
	 * (DTO-01), so a current language it counted as empty holds nothing of its own until the input
	 * differs from the text the form was drawn with.
	 */
	#currentLanguageText(): string
	{
		const text = this.#configurator.getTooltip();

		return (text === this.#initialText && !this.#currentLanguageFilled) ? '' : text;
	}

	/**
	 * The state of the form nobody has saved yet, language by language (TPL-21): the languages the panel
	 * gave back, and the input of the current language over them - it is the one being edited here. The
	 * stored texts are not among them at all; the panel reads those itself (API-40) and lets these
	 * override them key by key.
	 *
	 * An emptied text travels as an empty string instead of being left out: left out, it would let the
	 * panel show the stored text of a language the administrator has just cleared in the form.
	 */
	#unsavedTexts(): Object
	{
		const texts = { ...this.#changedLanguages };

		const languageId = Loc.getMessage('LANGUAGE_ID');
		if (Type.isStringFilled(languageId))
		{
			texts[languageId] = this.#currentLanguageText();
		}

		return texts;
	}

	/**
	 * The way into the panel: the extension of the panel is loaded, and the panel is opened with what the
	 * form holds (TPL-21). The texts of every language are read by the panel itself, in the request it
	 * makes the moment its slider opens (API-40) - one read of them for one opening.
	 *
	 * While the extension is on its way the way in is marked as busy and a second click is left alone: two
	 * clicks must not open the panel twice.
	 */
	#openLanguagePanel(): void
	{
		if (this.#isLanguagePanelLoading)
		{
			return;
		}

		this.#setLanguagePanelLoading(true);

		loadLanguagePanel()
			.finally(() => this.#setLanguagePanelLoading(false))
			.then((panel) => this.#showLanguagePanel(panel))
			.catch(() => this.#dropLanguagePanelLink())
		;
	}

	#setLanguagePanelLoading(isLoading: boolean): void
	{
		this.#isLanguagePanelLoading = isLoading;
		Dom.toggleClass(this.#languagePanelLink, WAIT_CLASS, isLoading);
	}

	/**
	 * The panel did not arrive or would not open, and the way into it turns into the plain caption of the
	 * count: a link that opens nothing invites a click and answers it with silence. The loader keeps a
	 * failed extension failed for the rest of the page, so a second click could not do better. The count
	 * keeps counting, and the item keeps working with the one language it edits itself. A cancelled panel is
	 * none of this: its answer ends in {@see #showLanguagePanel}.
	 */
	#dropLanguagePanelLink(): void
	{
		const caption = Tag.render`<span class="${LANGUAGE_LINK_CLASS}" data-testid="${TestId.LanguageLink}"></span>`;

		Dom.replace(this.#languagePanelLink, caption);
		this.#languagePanelLink = caption;
		this.#adjustLanguagePanelLink();
	}

	/** A panel that answers with something other than a promise leaves the form exactly as it was. */
	#showLanguagePanel(panel: Object): void
	{
		const opened = panel.open(this.#panelOptions());
		if (!Type.isFunction(opened?.then))
		{
			return;
		}

		// the answer is taken over by a native promise: a `BX.Promise` of somebody else's making carries no
		// `catch` of its own, and the way the panel was left - applied or cancelled - is read the same way
		// for both ({@see PanelDataService.load})
		Promise.resolve(opened)
			.then((result) => this.#applyPanelResult(result))
			// the panel was cancelled: the form is left as it was, and there is nothing to report
			.catch(() => {})
		;
	}

	/**
	 * What the panel is opened with (TPL-21): the address of the field, the state of the form nobody
	 * saved yet and the code of the article, which the form owns itself.
	 *
	 * The pipeline is `null` and is not read from the card on purpose: a description is written for
	 * every pipeline at once (API-21), and a panel addressing one of them would show texts the save
	 * would then store somewhere else.
	 */
	#panelOptions(): Object
	{
		const editor = Type.isFunction(this.#field.getEditor) ? this.#field.getEditor() : null;

		return {
			entityTypeId: Type.isFunction(editor?.getEntityTypeId) ? editor.getEntityTypeId() : 0,
			categoryId: null,
			fieldName: this.#field.getId(),
			fieldTitle: Type.isFunction(this.#field.getTitle) ? this.#field.getTitle() : '',
			currentLanguageId: Loc.getMessage('LANGUAGE_ID') ?? '',
			texts: this.#unsavedTexts(),
			helpArticleCode: this.#currentHelpArticleCode(),
			maxLength: MAX_DESCRIPTION_LENGTH,
			// a reset the form holds but has not written yet: the stored texts the panel reads itself are
			// the ones the very next save takes away, so it starts from none of them
			isReset: this.#isReset,
		};
	}

	/**
	 * The code of the article as the form holds it now, and `null` where the input is empty: the panel
	 * shows "no article at all" rather than an empty code.
	 */
	#currentHelpArticleCode(): ?string
	{
		const code = (this.#helpArticleInput?.value ?? this.#initialHelpArticleCode).trim();

		return code === '' ? null : code;
	}

	/**
	 * What the panel gave back: the languages that changed and nothing else, plus the reset of the code of
	 * the article of the help. Nothing is saved here - the write happens when the form of the field is
	 * saved, by the keys the item collects (TPL-20).
	 *
	 * The text of the current language goes into the input rather than into the changed languages: the
	 * input is the single source of that text, and a copy kept beside it would travel to the server even
	 * after the administrator had typed the previous text back.
	 *
	 * A code of the article in the answer is never taken over: the form owns the code (TPL-21) and the
	 * panel does not edit it (TPL-40), so that code is either the one the form handed over or the stored
	 * one the panel falls back to while the form has just emptied its input. Only `null` - the answer of
	 * the reset, no article at all - empties the input.
	 */
	#applyPanelResult(result: Object): void
	{
		if (!Type.isPlainObject(result))
		{
			return;
		}

		if (result.isReset === true)
		{
			this.#takeTheResetOver();
			this.#adjustLanguagePanelLink();

			return;
		}

		const changedLanguages = Type.isPlainObject(result.changedLanguages) ? result.changedLanguages : {};
		const currentLanguageId = Loc.getMessage('LANGUAGE_ID');

		Object.entries(changedLanguages).forEach(([languageId, text]) => {
			if (!Type.isString(text))
			{
				return;
			}

			if (languageId === currentLanguageId)
			{
				this.#setCurrentText(text);

				return;
			}

			this.#changedLanguages[languageId] = text;
		});

		if (Type.isNull(result.helpArticleCode) && this.#helpArticleInput)
		{
			this.#helpArticleInput.value = '';
		}

		this.#adjustLanguagePanelLink();
	}

	/**
	 * The reset the panel answered with: the form holds nothing of the description any more - no language
	 * of the panel, no text in its own input, no code of an article and no language in the count. The
	 * removal is made by the server, by the flag this state travels to the save as (API-21), because the
	 * languages of a portal are not something the form can name: one switched off or hidden by the
	 * intranet has no row here and would keep its text for good.
	 *
	 * The state the form started from goes with it. What an administrator writes after the reset is a
	 * description written anew, and measuring it against a text that is about to be deleted would either
	 * pass it off as no change at all or write the emptied one back over it.
	 */
	#takeTheResetOver(): void
	{
		this.#isReset = true;
		this.#changedLanguages = {};
		this.#filledLanguageCount = 0;
		this.#currentLanguageFilled = false;

		this.#setCurrentText('');
		this.#initialText = '';

		if (this.#helpArticleInput)
		{
			this.#helpArticleInput.value = '';
		}

		this.#initialHelpArticleCode = '';
	}

	#setCurrentText(text: string): void
	{
		delete this.#changedLanguages[Loc.getMessage('LANGUAGE_ID')];

		if (!this.#textArea)
		{
			return;
		}

		this.#textArea.value = text;
		this.#adjustCounter();
	}

	#renderHelpArticle(): HTMLElement
	{
		const caption = Loc.getMessage('CRM_SYSTEM_FIELD_CONFIGURATOR_DESCRIPTION_HELP_ARTICLE');
		const placeholder = Loc.getMessage('CRM_SYSTEM_FIELD_CONFIGURATOR_DESCRIPTION_HELP_ARTICLE_PLACEHOLDER');

		this.#helpArticleInput = Tag.render`
			<input
				class="ui-ctl-element"
				type="text"
				value="${Text.encode(this.#initialHelpArticleCode)}"
				placeholder="${Text.encode(placeholder ?? '')}"
				data-testid="${TestId.ArticleInput}"
			>
		`;

		return Tag.render`
			<div class="${ARTICLE_CLASS}" data-testid="${TestId.Article}">
				<label class="ui-entity-editor-block-title">${Text.encode(caption ?? '')}</label>
				<div class="ui-ctl ui-ctl-textbox ui-ctl-w100">${this.#helpArticleInput}</div>
			</div>
		`;
	}

	/**
	 * The limit is told, not enforced: `maxlength` would cut the text of the administrator silently,
	 * while the refusal of the save belongs to the check of the length (`validateInputText`) and to the
	 * server.
	 */
	#adjustCounter(): void
	{
		const length = (this.#textArea?.value ?? '').length;
		const text = Loc.getMessage('CRM_SYSTEM_FIELD_CONFIGURATOR_DESCRIPTION_COUNTER', {
			'#COUNT#': length,
			'#MAX#': MAX_DESCRIPTION_LENGTH,
		});

		this.#counter.textContent = Type.isStringFilled(text) ? text : '';

		if (length > MAX_DESCRIPTION_LENGTH)
		{
			Dom.addClass(this.#counter, OVERFLOW_CLASS);

			return;
		}

		Dom.removeClass(this.#counter, OVERFLOW_CLASS);
	}

	#adjustPlaceholder(): void
	{
		const placeholder = Loc.getMessage('CRM_SYSTEM_FIELD_CONFIGURATOR_DESCRIPTION_TEXT_PLACEHOLDER', {
			'#MAX#': MAX_DESCRIPTION_LENGTH,
		});

		if (this.#textArea && Type.isStringFilled(placeholder))
		{
			this.#textArea.placeholder = placeholder;
		}
	}
}
