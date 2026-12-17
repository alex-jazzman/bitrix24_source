/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, crm_entitySelector, main_core_events, ui_alerts, ui_notification) {
	'use strict';

	/* eslint-disable no-underscore-dangle */

	const DESCRIPTION_OPTION_ID = 'crmSystemFieldDescription';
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
		ArticleInput: 'crm-system-field-description-article-input'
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
	function createDescriptionConfigurator(editor, field) {
		if (main_core.Type.isUndefined(BX.UI.EntityEditorUfConfigurators?.TooltipConfigurator)) {
			return null;
		}
		if (editor?._settings?.crmSystemFieldDescriptionEnabled !== true) {
			return null;
		}
		if (!field || !BX.prop.getBoolean(field.getData(), 'descriptionConfigurable', false)) {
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
	function loadLanguagePanel() {
		return main_core.Runtime.loadExtension(LANGUAGE_PANEL_EXTENSION).then(() => {
			const panel = BX.Crm?.[LANGUAGE_PANEL_CLASS_NAME];
			if (!main_core.Type.isFunction(panel?.open)) {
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
	function toLanguageCount(value) {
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
	class DescriptionOption {
		#configurator;
		#field;
		#initialText = '';
		#initialHelpArticleCode = '';
		#textArea = null;
		#counter = null;
		#helpArticleInput = null;
		#languagePanelLink = null;
		#isLanguagePanelLoading = false;
		#languageCount = 0;

		// how many languages the field is described in, counted by the server, and whether the current one is
		// among them - the form counts that one by its own input and leaves the rest to the count
		#filledLanguageCount = 0;
		#currentLanguageFilled = false;

		// only the languages the panel of TPL-21 gave back; the language of the administrator is added to
		// them from the input of the form itself
		#changedLanguages = {};

		// the reset the panel answered with and the form has not written yet: the hint goes in every language
		// of the field, and the removal itself is made by the server (API-21)
		#isReset = false;
		constructor(configurator, field) {
			this.#configurator = configurator;
			this.#field = field;
			const data = field.getData();
			this.#initialHelpArticleCode = BX.prop.getString(data, 'descriptionHelpArticleCode', '');
			this.#languageCount = toLanguageCount(data ? data.descriptionLanguageCount : null);
			this.#filledLanguageCount = toLanguageCount(data ? data.descriptionFilledLanguageCount : null);
			this.#currentLanguageFilled = BX.prop.getBoolean(data, 'descriptionCurrentLanguageFilled', false);
		}
		prepareLayout() {
			const input = this.#configurator.getInput();
			const layout = input.prepareLayout();
			this.#textArea = layout.querySelector('textarea');

			// the text the parser of the textarea gave back is the one the administrator typed: the server
			// sends the description encoded (ALG-20), and the reading closes that circle. Kept as the state
			// the form started from, so a text nobody touched is not written back as a change
			this.#initialText = input.getInputText();
			main_core.Dom.append(this.#renderMeta(), layout);
			main_core.Dom.append(this.#renderHelpArticle(), layout);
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
		prepareSaveParams() {
			return {
				changedLanguages: this.#collectChangedLanguages(),
				helpArticleCode: this.#collectHelpArticleCode(),
				isEnabled: this.#configurator.isInputEnabled(),
				isReset: this.#isReset
			};
		}
		#collectChangedLanguages() {
			const changedLanguages = {
				...this.#changedLanguages
			};

			// the text of a switched off item is an empty one, and an emptied text is the removal of the
			// record rather than nothing to write
			const text = this.#configurator.getTooltip();
			const languageId = main_core.Loc.getMessage('LANGUAGE_ID');
			if (text !== this.#initialText && main_core.Type.isStringFilled(languageId)) {
				changedLanguages[languageId] = text;
			}
			return changedLanguages;
		}
		#collectHelpArticleCode() {
			const code = (this.#helpArticleInput?.value ?? '').trim();
			return code === this.#initialHelpArticleCode ? null : code;
		}
		#renderMeta() {
			this.#counter = main_core.Tag.render`<span class="${COUNTER_CLASS}" data-testid="${TestId.Counter}"></span>`;
			this.#adjustCounter();
			if (this.#textArea) {
				// the row of the language counts the current one by the input: a text typed here fills that
				// language, and an emptied one takes it out of the count the same moment
				main_core.Event.bind(this.#textArea, 'input', () => {
					this.#adjustCounter();
					this.#adjustLanguagePanelLink();
				});
			}
			return main_core.Tag.render`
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
		#renderLanguageRow() {
			const language = main_core.Loc.getMessage('CRM_SYSTEM_FIELD_CONFIGURATOR_DESCRIPTION_LANGUAGE');
			const allLanguages = main_core.Loc.getMessage('CRM_SYSTEM_FIELD_CONFIGURATOR_DESCRIPTION_LANGUAGE_ALL');
			if (!main_core.Type.isStringFilled(language) || !main_core.Type.isStringFilled(allLanguages)) {
				return main_core.Tag.render`<span class="${LANGUAGE_CLASS}" data-testid="${TestId.Language}"></span>`;
			}
			if (this.#languageCount === 1) {
				return main_core.Tag.render`
				<span class="${LANGUAGE_CLASS}" data-testid="${TestId.Language}">${main_core.Text.encode(language)}</span>
			`;
			}
			this.#languagePanelLink = main_core.Tag.render`
			<a class="ui-link ${LANGUAGE_LINK_CLASS}" data-testid="${TestId.LanguageLink}"></a>
		`;
			this.#adjustLanguagePanelLink();
			main_core.Event.bind(this.#languagePanelLink, 'click', () => this.#openLanguagePanel());
			return main_core.Tag.render`
			<span class="${LANGUAGE_CLASS}" data-testid="${TestId.Language}">
				${main_core.Text.encode(language)} &middot; ${this.#languagePanelLink}
			</span>
		`;
		}

		/**
		 * The caption of the way into the panel tells how much of the description is written: the languages
		 * filled against the active languages of the portal, counted by the server (DTO-01). A portal that
		 * answered nothing about its languages - the intranet is not installed there - keeps the plain
		 * caption instead of counting against nothing.
		 */
		#adjustLanguagePanelLink() {
			if (!this.#languagePanelLink) {
				return;
			}
			const filled = main_core.Loc.getMessage('CRM_SYSTEM_FIELD_CONFIGURATOR_DESCRIPTION_LANGUAGE_ALL_FILLED', {
				'#COUNT#': this.#filledCount(),
				'#TOTAL#': this.#languageCount
			});
			const caption = this.#languageCount > 0 && main_core.Type.isStringFilled(filled) ? filled : main_core.Loc.getMessage('CRM_SYSTEM_FIELD_CONFIGURATOR_DESCRIPTION_LANGUAGE_ALL');
			this.#languagePanelLink.textContent = main_core.Type.isStringFilled(caption) ? caption : '';
		}

		/**
		 * How many languages the field is described in right now: the count of the server (DTO-01), corrected
		 * by what the form has done since it arrived.
		 *
		 * The texts themselves never reach the form - the panel reads them on the server side of its own
		 * (API-40) - so the correction is made of the two things the form does know: the input it edits the
		 * current language by, and the languages the panel gave back.
		 */
		#filledCount() {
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
		#panelDelta() {
			return Object.values(this.#changedLanguages).reduce((delta, text) => delta + (main_core.Type.isStringFilled(text) ? 1 : -1), 0);
		}

		/**
		 * What the input of the form adds to the count of the server, or takes away from it: the current
		 * language is the one the item edits, and the server counted it as it was stored.
		 */
		#currentLanguageDelta() {
			const filledNow = main_core.Type.isStringFilled(this.#currentLanguageText());
			if (filledNow === this.#currentLanguageFilled) {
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
		#currentLanguageText() {
			const text = this.#configurator.getTooltip();
			return text === this.#initialText && !this.#currentLanguageFilled ? '' : text;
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
		#unsavedTexts() {
			const texts = {
				...this.#changedLanguages
			};
			const languageId = main_core.Loc.getMessage('LANGUAGE_ID');
			if (main_core.Type.isStringFilled(languageId)) {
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
		#openLanguagePanel() {
			if (this.#isLanguagePanelLoading) {
				return;
			}
			this.#setLanguagePanelLoading(true);
			loadLanguagePanel().finally(() => this.#setLanguagePanelLoading(false)).then(panel => this.#showLanguagePanel(panel)).catch(() => this.#dropLanguagePanelLink());
		}
		#setLanguagePanelLoading(isLoading) {
			this.#isLanguagePanelLoading = isLoading;
			main_core.Dom.toggleClass(this.#languagePanelLink, WAIT_CLASS, isLoading);
		}

		/**
		 * The panel did not arrive or would not open, and the way into it turns into the plain caption of the
		 * count: a link that opens nothing invites a click and answers it with silence. The loader keeps a
		 * failed extension failed for the rest of the page, so a second click could not do better. The count
		 * keeps counting, and the item keeps working with the one language it edits itself. A cancelled panel is
		 * none of this: its answer ends in {@see #showLanguagePanel}.
		 */
		#dropLanguagePanelLink() {
			const caption = main_core.Tag.render`<span class="${LANGUAGE_LINK_CLASS}" data-testid="${TestId.LanguageLink}"></span>`;
			main_core.Dom.replace(this.#languagePanelLink, caption);
			this.#languagePanelLink = caption;
			this.#adjustLanguagePanelLink();
		}

		/** A panel that answers with something other than a promise leaves the form exactly as it was. */
		#showLanguagePanel(panel) {
			const opened = panel.open(this.#panelOptions());
			if (!main_core.Type.isFunction(opened?.then)) {
				return;
			}

			// the answer is taken over by a native promise: a `BX.Promise` of somebody else's making carries no
			// `catch` of its own, and the way the panel was left - applied or cancelled - is read the same way
			// for both ({@see PanelDataService.load})
			Promise.resolve(opened).then(result => this.#applyPanelResult(result))
			// the panel was cancelled: the form is left as it was, and there is nothing to report
			.catch(() => {});
		}

		/**
		 * What the panel is opened with (TPL-21): the address of the field, the state of the form nobody
		 * saved yet and the code of the article, which the form owns itself.
		 *
		 * The pipeline is `null` and is not read from the card on purpose: a description is written for
		 * every pipeline at once (API-21), and a panel addressing one of them would show texts the save
		 * would then store somewhere else.
		 */
		#panelOptions() {
			const editor = main_core.Type.isFunction(this.#field.getEditor) ? this.#field.getEditor() : null;
			return {
				entityTypeId: main_core.Type.isFunction(editor?.getEntityTypeId) ? editor.getEntityTypeId() : 0,
				categoryId: null,
				fieldName: this.#field.getId(),
				fieldTitle: main_core.Type.isFunction(this.#field.getTitle) ? this.#field.getTitle() : '',
				currentLanguageId: main_core.Loc.getMessage('LANGUAGE_ID') ?? '',
				texts: this.#unsavedTexts(),
				helpArticleCode: this.#currentHelpArticleCode(),
				maxLength: MAX_DESCRIPTION_LENGTH,
				// a reset the form holds but has not written yet: the stored texts the panel reads itself are
				// the ones the very next save takes away, so it starts from none of them
				isReset: this.#isReset
			};
		}

		/**
		 * The code of the article as the form holds it now, and `null` where the input is empty: the panel
		 * shows "no article at all" rather than an empty code.
		 */
		#currentHelpArticleCode() {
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
		#applyPanelResult(result) {
			if (!main_core.Type.isPlainObject(result)) {
				return;
			}
			if (result.isReset === true) {
				this.#takeTheResetOver();
				this.#adjustLanguagePanelLink();
				return;
			}
			const changedLanguages = main_core.Type.isPlainObject(result.changedLanguages) ? result.changedLanguages : {};
			const currentLanguageId = main_core.Loc.getMessage('LANGUAGE_ID');
			Object.entries(changedLanguages).forEach(([languageId, text]) => {
				if (!main_core.Type.isString(text)) {
					return;
				}
				if (languageId === currentLanguageId) {
					this.#setCurrentText(text);
					return;
				}
				this.#changedLanguages[languageId] = text;
			});
			if (main_core.Type.isNull(result.helpArticleCode) && this.#helpArticleInput) {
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
		#takeTheResetOver() {
			this.#isReset = true;
			this.#changedLanguages = {};
			this.#filledLanguageCount = 0;
			this.#currentLanguageFilled = false;
			this.#setCurrentText('');
			this.#initialText = '';
			if (this.#helpArticleInput) {
				this.#helpArticleInput.value = '';
			}
			this.#initialHelpArticleCode = '';
		}
		#setCurrentText(text) {
			delete this.#changedLanguages[main_core.Loc.getMessage('LANGUAGE_ID')];
			if (!this.#textArea) {
				return;
			}
			this.#textArea.value = text;
			this.#adjustCounter();
		}
		#renderHelpArticle() {
			const caption = main_core.Loc.getMessage('CRM_SYSTEM_FIELD_CONFIGURATOR_DESCRIPTION_HELP_ARTICLE');
			const placeholder = main_core.Loc.getMessage('CRM_SYSTEM_FIELD_CONFIGURATOR_DESCRIPTION_HELP_ARTICLE_PLACEHOLDER');
			this.#helpArticleInput = main_core.Tag.render`
			<input
				class="ui-ctl-element"
				type="text"
				value="${main_core.Text.encode(this.#initialHelpArticleCode)}"
				placeholder="${main_core.Text.encode(placeholder ?? '')}"
				data-testid="${TestId.ArticleInput}"
			>
		`;
			return main_core.Tag.render`
			<div class="${ARTICLE_CLASS}" data-testid="${TestId.Article}">
				<label class="ui-entity-editor-block-title">${main_core.Text.encode(caption ?? '')}</label>
				<div class="ui-ctl ui-ctl-textbox ui-ctl-w100">${this.#helpArticleInput}</div>
			</div>
		`;
		}

		/**
		 * The limit is told, not enforced: `maxlength` would cut the text of the administrator silently,
		 * while the refusal of the save belongs to the check of the length (`validateInputText`) and to the
		 * server.
		 */
		#adjustCounter() {
			const length = (this.#textArea?.value ?? '').length;
			const text = main_core.Loc.getMessage('CRM_SYSTEM_FIELD_CONFIGURATOR_DESCRIPTION_COUNTER', {
				'#COUNT#': length,
				'#MAX#': MAX_DESCRIPTION_LENGTH
			});
			this.#counter.textContent = main_core.Type.isStringFilled(text) ? text : '';
			if (length > MAX_DESCRIPTION_LENGTH) {
				main_core.Dom.addClass(this.#counter, OVERFLOW_CLASS);
				return;
			}
			main_core.Dom.removeClass(this.#counter, OVERFLOW_CLASS);
		}
		#adjustPlaceholder() {
			const placeholder = main_core.Loc.getMessage('CRM_SYSTEM_FIELD_CONFIGURATOR_DESCRIPTION_TEXT_PLACEHOLDER', {
				'#MAX#': MAX_DESCRIPTION_LENGTH
			});
			if (this.#textArea && main_core.Type.isStringFilled(placeholder)) {
				this.#textArea.placeholder = placeholder;
			}
		}
	}

	/* eslint-disable no-underscore-dangle */

	const AVAILABILITY_OPTION_ID = 'crmSystemFieldAvailability';
	const AVAILABILITY_SAVE_ACTION = 'crm.v2.SystemFieldAvailability.saveConfiguration';
	const DESCRIPTION_SAVE_ACTION = 'crm.v2.SystemFieldDescription.save';
	const MARK_NEVER_CONFIGURABLE = 'neverConfigurable';
	const SCOPE_LEVEL_ALL = 'all';
	const SCOPE_LEVEL_CATEGORY = 'category';
	const NOTE_CLASS = 'crm-entity-new-field-availability-note';
	const registeredOptions = [];

	/**
	 * The refusal of the write is told where every other refusal of the editor is told. The item keeps the
	 * value the administrator left in it: one press of "save" starts several independent writes, and the
	 * form has no common success of its own to roll back to.
	 */
	function notifySaveError(response) {
		const errors = main_core.Type.isPlainObject(response) ? response.errors : null;
		const error = main_core.Type.isArrayFilled(errors) ? errors[0] : null;
		const message = main_core.Type.isStringFilled(error?.message) ? error.message : main_core.Loc.getMessage('UI_ENTITY_EDITOR_SAVE_ERROR_CONTENT');
		ui_notification.UI.Notification.Center.notify({
			content: main_core.Text.encode(message),
			position: 'top-center',
			autoHideDelay: 10000
		});
	}

	/**
	 * The descriptor reaches the page through CUtil::PhpToJSObject, which writes every number as a text. A missing
	 * value is sent as no category, and the server writes the setting of such a type in category 0. A value that
	 * arrived and is no category is sent as it came, so the server refuses it instead of writing the setting of
	 * the ordinary items in place of the ones of the card.
	 */
	function toCategoryId(value) {
		if (main_core.Type.isNil(value) || value === '') {
			return null;
		}
		if (main_core.Type.isInteger(value)) {
			return value;
		}
		const text = String(value);
		return /^\d+$/.test(text) ? Number(text) : text;
	}

	/**
	 * The common ancestor of the configurator of a system field (TPL-05).
	 *
	 * It owns the item "restrict the visibility of the field" and the registry every neighbouring block
	 * adds its own item to: an item reaches the markup through {@see SystemFieldConfigurator.registerOption}
	 * and nowhere else, so a block needs neither a file nor a method of its own here.
	 *
	 * @memberOf BX.Crm
	 */
	class SystemFieldConfigurator extends BX.UI.EntityEditorFieldConfigurator {
		#visibilityConfigurator = null;
		#categoryScopeConfigurator = null;
		#availabilityMark = '';
		#availabilityWarning = '';
		#availabilityScope = {};
		#exceptionsWarning = null;
		#descriptionOption = null;

		/**
		 * Registers one item of the form. The order of the items is the order of the registrations, and an
		 * id already registered is replaced instead of being added twice: the same bundle may be evaluated
		 * again, and a doubled item would draw itself twice.
		 */
		static registerOption(descriptor) {
			if (!main_core.Type.isPlainObject(descriptor) || !main_core.Type.isStringFilled(descriptor.id)) {
				throw new TypeError('SystemFieldConfigurator: an option must be an object with a filled "id".');
			}
			const index = registeredOptions.findIndex(option => option.id === descriptor.id);
			if (index === -1) {
				registeredOptions.push(descriptor);
				return;
			}
			registeredOptions[index] = descriptor;
		}
		static getOptions() {
			return [...registeredOptions];
		}

		/**
		 * The write of the availability (API-11) by what the form collected. Every value comes from the
		 * parameters of the event: by the time the handler runs, the section of the module ui has already
		 * removed the configurator and cleared its markup.
		 *
		 * The field is the one of the card the form was opened from. The next opening of the form is built from
		 * its data, so a successful write is put back there the way the card of a user field does it: without
		 * that, the form opened again without a reload shows the setting the page was loaded with.
		 */
		static saveAvailability(params, field = null) {
			const request = main_core.Type.isPlainObject(params) ? params[AVAILABILITY_OPTION_ID] : null;
			if (!main_core.Type.isPlainObject(request)) {
				return;
			}
			const data = {
				entityTypeId: request.entityTypeId,
				fieldName: request.fieldName,
				// an empty set is a reset, and the spelling of "nothing" is the one the editor already sends
				accessCodes: main_core.Type.isArrayFilled(request.accessCodes) ? request.accessCodes : false,
				scopeLevel: request.scopeLevel
			};
			if (main_core.Type.isNumber(request.categoryId) || main_core.Type.isStringFilled(request.categoryId)) {
				data.categoryId = request.categoryId;
			}
			main_core.ajax.runAction(AVAILABILITY_SAVE_ACTION, {
				data
			}).then(response => SystemFieldConfigurator.applyAvailability(field, request.scopeLevel, response?.data)).catch(notifySaveError);
		}

		/**
		 * Puts the answer of a successful write into the data of the field of the card: the addressees under
		 * `visibilityConfigs` and the pipeline the record in force belongs to under `availabilityScope`, the keys
		 * the server fills when it builds the card (`SurfaceAvailability::settingsProjections()`).
		 *
		 * The server answers with the addressees in force for the pipeline it wrote. The level of every pipeline
		 * is the whole setting of the field: its write takes off the records every pipeline held, so the card
		 * follows the level, and no other pipeline keeps a setting of its own any more.
		 */
		static applyAvailability(field, scopeLevel, answer) {
			const element = field?.getSchemeElement?.() ?? null;
			if (!element || !main_core.Type.isPlainObject(answer) || !main_core.Type.isPlainObject(answer.visibilityConfigs)) {
				return;
			}
			const scope = BX.prop.getObject(element.getData(), 'availabilityScope', {});
			const cardCategoryId = toCategoryId(scope.categoryId);
			const hasPipelines = scope.hasLevelAll !== false && main_core.Type.isNumber(cardCategoryId);
			const addressees = BX.prop.getObject(answer.visibilityConfigs, 'accessCodes', {});
			const hasAddressees = Object.keys(addressees).length > 0;
			if (!hasPipelines) {
				element.setDataParam('visibilityConfigs', answer.visibilityConfigs);
				return;
			}
			const isLevel = scopeLevel !== SCOPE_LEVEL_CATEGORY;
			const hasOwnRecord = !isLevel && answer.isReset !== true;
			element.setDataParam('visibilityConfigs', answer.visibilityConfigs);
			element.setDataParam('availabilityScope', {
				...scope,
				level: hasOwnRecord ? SCOPE_LEVEL_CATEGORY : SCOPE_LEVEL_ALL,
				inheritedFromAll: !hasOwnRecord && hasAddressees,
				hasOtherCategoryExceptions: isLevel ? false : scope.hasOtherCategoryExceptions === true
			});
		}

		/**
		 * The write of the description (API-21) by what the form collected. The address of the field arrives
		 * with the call rather than inside the parameters: the keys of the item are the ones of TPL-20 and
		 * carry the text alone, while the manager of the configurators holds the editor and the field at the
		 * moment it subscribes - that is, while both are still there.
		 *
		 * A refusal of this write is told on its own. One press of "save" starts several independent writes,
		 * and the success of a neighbouring one says nothing about this text.
		 *
		 * The reset of the panel is a write of its own for the same reason it is a flag rather than a set of
		 * emptied texts: it removes the hint of the field in every language of the field, and no client holds
		 * the languages of a portal to name them one by one.
		 *
		 * The field is the one of the card the form was opened from: the answer of the last write is put back
		 * into it ({@see SystemFieldConfigurator.applyDescription}).
		 */
		static saveDescription(params, address, field = null) {
			const request = main_core.Type.isPlainObject(params) ? params[DESCRIPTION_OPTION_ID] : null;
			if (!main_core.Type.isPlainObject(request)) {
				return;
			}
			const changedLanguages = main_core.Type.isPlainObject(request.changedLanguages) ? request.changedLanguages : {};
			const isReset = request.isReset === true;
			const hasSomethingToWrite = Object.keys(changedLanguages).length > 0 || main_core.Type.isString(request.helpArticleCode);

			// a form nobody touched writes nothing: the code of the article is `null` while its input was left
			// as it was, and an empty set of languages means the text was not edited either
			if (!isReset && !hasSomethingToWrite) {
				return;
			}
			const data = {
				entityTypeName: address.entityTypeName,
				fieldName: address.fieldName,
				changedLanguages,
				isEnabled: request.isEnabled
			};

			// the spelling of "leave the article as it is" is an absent parameter: a `null` of its own would
			// reach the server as the text `null` and be refused as an article code
			if (main_core.Type.isString(request.helpArticleCode)) {
				data.helpArticleCode = request.helpArticleCode;
			}
			const apply = response => SystemFieldConfigurator.applyDescription(field, response?.data);
			if (!isReset) {
				main_core.ajax.runAction(DESCRIPTION_SAVE_ACTION, {
					data
				}).then(apply).catch(notifySaveError);
				return;
			}

			// the reset takes the hint of the field away in every language of it, including the ones no client
			// can name - the server does the removal by this flag alone (API-21), so the request carries no
			// text at all. A description typed after the reset is a write of its own and follows it: sent
			// together, it would be dropped by the very removal it was meant to replace
			const reset = main_core.ajax.runAction(DESCRIPTION_SAVE_ACTION, {
				data: {
					entityTypeName: address.entityTypeName,
					fieldName: address.fieldName,
					isEnabled: request.isEnabled,
					isReset: true
				}
			});
			const write = hasSomethingToWrite ? reset.then(() => main_core.ajax.runAction(DESCRIPTION_SAVE_ACTION, {
				data
			})) : reset;
			write.then(apply).catch(notifySaveError);
		}

		/**
		 * Puts the state of the field the write answered with into the scheme element of the card: the hint the
		 * header of the field is drawn with and the configurator of the hint opens the form with, and the
		 * projection of the setting the item of the description reads (DTO-01). The shapes are the ones the
		 * card is built with, so the form opened again without a reload shows what a reload would.
		 *
		 * The element has no setter of the hint, so it is rebuilt from its settings with the new ones merged in -
		 * the way the card of a user field puts the answer of its write into the element
		 * (`BX.UI.EntityEditorUserFieldManager.updateSchemeElement`).
		 */
		static applyDescription(field, answer) {
			const element = field?.getSchemeElement?.() ?? null;
			const state = main_core.Type.isPlainObject(answer) ? answer.field : null;
			if (!main_core.Type.isFunction(element?.mergeSettings) || !main_core.Type.isPlainObject(state) || !main_core.Type.isString(state.hint)) {
				return;
			}
			element.mergeSettings(main_core.Type.isPlainObject(state.data) ? {
				hint: state.hint,
				data: state.data
			} : {
				hint: state.hint
			});
			if (main_core.Type.isFunction(field.refreshTitleLayout)) {
				field.refreshTitleLayout();
			}
		}
		static create(id, settings) {
			const self = new this();
			self.initialize(id, settings);
			return self;
		}

		// region overridden methods from BX.UI.EntityEditorFieldConfigurator ----------------------------------------------
		/**
		 * @override
		 */
		doInitialize() {
			super.doInitialize();
			this.#visibilityConfigurator = this._settings?.visibilityConfigurator ?? null;
			const data = this._field ? this._field.getData() : null;
			this.#availabilityMark = BX.prop.getString(data, 'availabilityMark', '');
			this.#availabilityWarning = BX.prop.getString(data, 'availabilityWarning', '');
			this.#availabilityScope = BX.prop.getObject(data, 'availabilityScope', {});
			this.#categoryScopeConfigurator = BX.Crm.EntityFieldCategoryScopeConfigurator.create('', {
				scope: this.#availabilityScope,
				onLevelChange: () => this.#adjustExceptionsWarning()
			});

			// the configurator of the hint is handed over by the manager of the form, which created it only
			// where the item is offered at all; the base class has just taken it out of the same settings
			this.#descriptionOption = this.tooltipConfigurator ? new DescriptionOption(this.tooltipConfigurator, this._field) : null;
		}

		/**
		 * @override
		 */
		getOptionContainer() {
			const container = super.getOptionContainer();
			SystemFieldConfigurator.getOptions().forEach(option => {
				if (option.isApplicable(this)) {
					option.render(this);
				}
			});
			return container;
		}

		/**
		 * @override
		 */
		prepareSaveParams(...args) {
			const params = super.prepareSaveParams(...args);
			SystemFieldConfigurator.getOptions().forEach(option => {
				if (option.isApplicable(this)) {
					option.collectSaveParams(this, params);
				}
			});
			return params;
		}
		// endregion -------------------------------------------------------------------------------------------------------

		/**
		 * The item of the description is offered exactly where the configurator of the hint was created
		 * ({@see createDescriptionConfigurator}): the base class validates the length through it and puts
		 * `HELP_MESSAGE` into the parameters the moment it exists, so the two answers may not diverge.
		 */
		isDescriptionConfigurable() {
			return this.#descriptionOption !== null;
		}
		renderDescriptionOption() {
			// the order is the one of the item of a user field and is obligatory: the input is handed over
			// with the item, and the switch is given its state afterwards
			const checkBox = this.createOption({
				caption: this.tooltipConfigurator.getCaption(),
				elements: [this.#descriptionOption.prepareLayout()]
			});
			this.tooltipConfigurator.getInput().adjustVisibility();
			this.tooltipConfigurator.setCheckBox(checkBox);
		}
		collectDescriptionSaveParams(params) {
			// the object of the save is what an item writes its own keys into (TPL-20); the text of the
			// language of the administrator is put next to it as `HELP_MESSAGE` by the base class
			// eslint-disable-next-line no-param-reassign
			params[DESCRIPTION_OPTION_ID] = this.#descriptionOption.prepareSaveParams();
		}

		/**
		 * The three states of the item by the mark of the registry: a field the product never lets an
		 * administrator configure, and a field the answer of the server says nothing about, have no item at
		 * all rather than a switched off one.
		 */
		isAvailabilityConfigurable() {
			return this.#visibilityConfigurator !== null && this._field !== null && main_core.Type.isStringFilled(this.#availabilityMark) && this.#availabilityMark !== MARK_NEVER_CONFIGURABLE;
		}
		renderAvailabilityOption() {
			const visibility = this.#visibilityConfigurator;
			const scope = this.#categoryScopeConfigurator;

			// the choice of the scope stands on a line of its own under the switch, above the block of the
			// addressees: the form is too narrow for both values next to the caption
			const elements = this.#hasScopeChoice() ? [...scope.prepareLayout(), ...visibility.getButton().prepareLayout()] : visibility.getButton().prepareLayout();

			// the order is the one of the item of a user field and is obligatory: the switch of the widget is
			// handed over before its state, and the markup of the addressees is adjusted last
			const checkBox = this.createOption({
				caption: visibility.getTitle(),
				containerSettings: {
					style: {
						alignItems: 'center'
					}
				},
				elements
			});
			checkBox.checked = visibility.isCustomized();
			visibility.setSwitchCheckBox(checkBox);
			visibility.setEnabled(checkBox.checked);
			visibility.adjust();
			this.#bindScopeToSwitch(checkBox);
			this.#layoutAvailabilityNotes();
		}

		/**
		 * The choice follows the switch of the item: an item switched off leaves the scope dimmed and disabled.
		 * The widget of the addressees keeps its own subscription on the same checkbox, and neither of the two
		 * replaces the other.
		 */
		#bindScopeToSwitch(checkBox) {
			const scope = this.#categoryScopeConfigurator;
			if (!this.#hasScopeChoice()) {
				return;
			}
			const follow = () => {
				scope.setEnabled(checkBox.checked);
				scope.adjust();
			};
			follow();
			main_core.Event.bind(checkBox, 'click', follow);
		}
		collectAvailabilitySaveParams(params) {
			const visibility = this.#visibilityConfigurator;
			const scope = this.#categoryScopeConfigurator;
			const hasLevelAll = this.#hasLevelAll();

			// the scope is a value of the item of its own: moving the setting from every pipeline to this one is
			// a change to write even when the addressees were left as they were
			if (!visibility.isChanged() && !(hasLevelAll && scope.isChanged())) {
				return;
			}
			const accessCodes = visibility.isEnabled() ? visibility.getItems().map(item => item.ID) : [];

			// a type without the level of every category (a contact, a company) is always written in the category
			// of the card; elsewhere an entity type without pipelines is written for every pipeline, and where the
			// choice is gone because a phrase has not arrived, the level saved for the field is the one written back
			let scopeLevel = SCOPE_LEVEL_CATEGORY;
			let categoryId = toCategoryId(this.#availabilityScope.categoryId);
			if (hasLevelAll) {
				scopeLevel = scope.getLevel();
				categoryId = scopeLevel === SCOPE_LEVEL_CATEGORY ? scope.getCategoryId() : null;
			}

			// the object of the save is what an item writes its own keys into: TPL-05 has no answer of its own
			// eslint-disable-next-line no-param-reassign
			params[AVAILABILITY_OPTION_ID] = {
				entityTypeId: this.getEditor().getEntityTypeId(),
				fieldName: this._field.getId(),
				accessCodes,
				scopeLevel,
				categoryId
			};
		}

		/**
		 * Only an explicit `false` takes the level away: a server that sends no flag keeps the choice it had.
		 */
		#hasLevelAll() {
			return this.#availabilityScope.hasLevelAll !== false;
		}
		#hasScopeChoice() {
			return this.#hasLevelAll() && this.#categoryScopeConfigurator.isApplicable();
		}

		/**
		 * The warning of the mark and the warning about the settings of other pipelines. A setting inherited
		 * from every pipeline gets no note: the choice of the scope already shows it. A text that did not
		 * arrive - an untranslated phrase, a mark carrying no warning - leaves the item working without it.
		 */
		#layoutAvailabilityNotes() {
			this.#appendNote(this.#availabilityWarning, ui_alerts.AlertColor.WARNING, ui_alerts.AlertIcon.WARNING);
			if (this.#availabilityScope.hasOtherCategoryExceptions === true) {
				this.#exceptionsWarning = this.#appendNote(main_core.Loc.getMessage('CRM_SYSTEM_FIELD_CONFIGURATOR_SCOPE_EXCEPTIONS_REPLACED'), ui_alerts.AlertColor.WARNING, ui_alerts.AlertIcon.WARNING);
				this.#adjustExceptionsWarning();
			}
		}

		/**
		 * The records of the other pipelines are replaced by a write of the level only, so the warning stands
		 * while "every pipeline" is chosen and follows the choice without a reload.
		 */
		#adjustExceptionsWarning() {
			if (this.#exceptionsWarning === null) {
				return;
			}
			const isLevel = this.#categoryScopeConfigurator.getLevel() !== SCOPE_LEVEL_CATEGORY;
			main_core.Dom.style(this.#exceptionsWarning, 'display', isLevel ? null : 'none');
		}
		#appendNote(text, color, icon) {
			if (!main_core.Type.isStringFilled(text)) {
				return null;
			}
			const note = new ui_alerts.Alert({
				text,
				color,
				icon,
				size: ui_alerts.AlertSize.XS,
				customClass: NOTE_CLASS
			});
			main_core.Dom.append(note.getContainer(), this._optionWrapper);
			return note.getContainer();
		}
	}

	// registered before the availability: the item of the hint stands right under "show always", the way
	// the mockup of the form and the order of the items of the product have it
	SystemFieldConfigurator.registerOption({
		id: DESCRIPTION_OPTION_ID,
		isApplicable: configurator => configurator.isDescriptionConfigurable(),
		render: configurator => configurator.renderDescriptionOption(),
		collectSaveParams: (configurator, params) => {
			configurator.collectDescriptionSaveParams(params);
		}
	});
	SystemFieldConfigurator.registerOption({
		id: AVAILABILITY_OPTION_ID,
		isApplicable: configurator => configurator.isAvailabilityConfigurable(),
		render: configurator => configurator.renderAvailabilityOption(),
		collectSaveParams: (configurator, params) => {
			configurator.collectAvailabilitySaveParams(params);
		}
	});

	/* eslint-disable no-underscore-dangle, @bitrix24/bitrix24-rules/no-pseudo-private */

	const DEFAULT_COUNTRY_CODE = 'XX';

	/**
	 * @memberOf BX.Crm
	 */
	class PhoneNumberInputFieldConfigurator extends SystemFieldConfigurator {
		#countrySelector = null;
		destroy() {
			if (this.#countrySelector) {
				this.#countrySelector.destroy();
			}
		}

		// region overridden methods from BX.UI.EntityEditorFieldConfigurator ----------------------------------------------
		/**
		 * @override
		 */
		layoutInternal() {
			main_core.Dom.append(this.getInputContainer(), this._wrapper);
			if (this._typeId === 'list') {
				this.layoutInnerConfigurator(this._field.getInnerConfig(), this._field.getItems());
			}
			main_core.Dom.append(this.getOptionContainer(), this._wrapper);
			if (this._typeId === 'multifield' || this._typeId === 'client_light') {
				main_core.Dom.append(this.getCountrySelectContent(), this._wrapper); // NEW: country selector added
			}
			main_core.Dom.append(main_core.Tag.render`<hr class="ui-entity-editor-line">`, this._wrapper);
			main_core.Dom.append(this.getButtonContainer(), this._wrapper);
		}
		prepareSaveParams(...args) {
			const params = super.prepareSaveParams(this, args);

			// add selected value
			if (this.#countrySelector) {
				const items = this.#countrySelector.getDialog().getSelectedItems();
				if (items.length <= 1) {
					params.defaultCountry = main_core.Type.isArrayFilled(items) ? items[0].id : DEFAULT_COUNTRY_CODE;
					this.#getSchemeElementOptions().defaultCountry = params.defaultCountry;
				}
			}
			return params;
		}
		// endregion -------------------------------------------------------------------------------------------------------

		getCountrySelectContent() {
			const wrapper = main_core.Tag.render`
			<div class="ui-entity-editor-content-block">
				<div class="ui-entity-editor-block-title">
					<span class="ui-entity-editor-block-title-text">
						${main_core.Loc.getMessage('CRM_PHONE_NUMBER_INPUT_FIELD_CONFIGURATOR_TITLE')}
					</span>
				</div>
			</div>
		`;
			main_core.Dom.append(this.#getSelectContainer(), wrapper);
			return wrapper;
		}
		#getSelectContainer() {
			const selectContainer = main_core.Tag.render`
			<div class="ui-entity-editor-content-block crm-entity-country-tag-selector"></div>
		`;
			this.#getCountrySelector().renderTo(selectContainer);
			return selectContainer;
		}
		#getCountrySelector() {
			if (!this.#countrySelector) {
				this.#countrySelector = new crm_entitySelector.TagSelector({
					textBoxWidth: '100%',
					tagMaxWidth: 270,
					placeholder: main_core.Loc.getMessage('CRM_PHONE_NUMBER_INPUT_FIELD_CONFIGURATOR_PLACEHOLDER'),
					multiple: false,
					dialogOptions: {
						width: 425,
						multiple: false,
						showAvatars: true,
						dropdownMode: true,
						preselectedItems: [['country', this.#getDefaultCountry()]],
						entities: [{
							id: 'country'
						}],
						events: {
							onFirstShow: event => {
								const popupContainer = event.getTarget().getPopup().getContentContainer();
								if (main_core.Type.isDomNode(popupContainer)) {
									main_core.Dom.addClass(popupContainer, 'crm-entity-country-tag-selector-popup');
								}
							}
						}
					}
				});
			}
			return this.#countrySelector;
		}
		#getDefaultCountry() {
			const {
				defaultCountry
			} = this.#getSchemeElementOptions();
			if (main_core.Type.isStringFilled(defaultCountry)) {
				return defaultCountry;
			}
			return DEFAULT_COUNTRY_CODE;
		}
		#getSchemeElementOptions() {
			return this?._field?.getSchemeElement()?._options;
		}
		static create(id, settings) {
			const self = new this();
			self.initialize(id, settings);
			return self;
		}
	}

	const DEFAULT_ADDRESS_TYPE_ID = '11'; // \Bitrix\Crm\EntityAddressType::Delivery

	class RequisiteAddressFieldConfigurator extends SystemFieldConfigurator {
		#addressTypeSelect = null;
		#allAddressTypes = null;
		#suitableAddressTypes = null;
		static create(id, settings) {
			const self = new this();
			self.initialize(id, settings);
			return self;
		}
		layoutInternal() {
			super.layoutInternal();

			// eslint-disable-next-line no-underscore-dangle
			const wrapper = this._wrapper;
			const hr = wrapper.querySelector('hr');
			main_core.Dom.insertBefore(this.#getDefaultAddressTypeSetterContainer(), hr);
		}
		prepareSaveParams(...args) {
			const params = super.prepareSaveParams(this, args);
			const newDefaultAddressTypeId = this.#getAddressTypeSelectValue();
			if (!this.#isValidAddressType(newDefaultAddressTypeId)) {
				return params;
			}
			this.#setDefaultAddressTypeToSchemeOptions(newDefaultAddressTypeId);
			params.defaultAddressType = newDefaultAddressTypeId;
			return params;
		}
		#setDefaultAddressTypeToSchemeOptions(defaultAddressTypeId) {
			const schemeOptions = this.#getSchemeOptions();
			if (schemeOptions) {
				schemeOptions.defaultAddressType = defaultAddressTypeId;
			}
		}
		#getDefaultAddressTypeSetterContainer() {
			const title = main_core.Loc.getMessage('CRM_REQUISITE_DEFAULT_ADDRESS_TYPE_TITLE');
			const wrapper = main_core.Tag.render`
			<div class="ui-entity-editor-content-block">
				<div class="ui-entity-editor-block-title">
					<span class="ui-entity-editor-block-title-text">
						${main_core.Text.encode(title)}
					</span>
				</div>
			</div>
		`;
			const selectContainer = main_core.Tag.render`<div class="ui-entity-editor-content-block crm-default-requisite-address-type"></div>`;
			main_core.Dom.append(this.#getAddressTypeSelect(), selectContainer);
			main_core.Dom.append(selectContainer, wrapper);
			return wrapper;
		}
		#getAddressTypeSelect() {
			if (!this.#addressTypeSelect) {
				this.#addressTypeSelect = main_core.Tag.render`<select class="main-ui-control main-enum-dialog-input" name="display"></select>`;
				this.#getPreparedAddressTypesForOptions().forEach(addressType => {
					const option = main_core.Tag.render`
					<option value="${main_core.Text.encode(addressType.value)}">
						${main_core.Text.encode(addressType.label)}
					</option>
				`;
					main_core.Dom.append(option, this.#addressTypeSelect);
				});
				this.#addressTypeSelect.value = this.#getDefaultAddressType();
			}
			return this.#addressTypeSelect;
		}
		#getDefaultAddressType() {
			const {
				defaultAddressType: optionAddressTypeId
			} = this.#getSchemeOptions() ?? {};
			if (this.#isValidAddressType(optionAddressTypeId)) {
				return optionAddressTypeId;
			}
			const {
				defaultAddressType: schemeDefaultAddressTypeId
			} = this.#getAddressZoneConfig() ?? {};
			if (this.#isValidAddressType(schemeDefaultAddressTypeId)) {
				return schemeDefaultAddressTypeId;
			}
			return DEFAULT_ADDRESS_TYPE_ID;
		}
		#getPreparedAddressTypesForOptions() {
			const options = [];
			const suitableAddressTypes = this.#getSuitableAddressTypes();
			suitableAddressTypes.forEach(addressType => {
				options.push({
					value: addressType.ID,
					label: addressType.DESCRIPTION
				});
			});
			return options;
		}
		#getAddressTypeSelectValue() {
			return this.#getAddressTypeSelect().value;
		}
		#isValidAddressType(addressTypeId) {
			return main_core.Type.isStringFilled(addressTypeId) && this.#getSuitableAddressTypes().has(addressTypeId);
		}
		#getAllAddressTypes() {
			if (!this.#allAddressTypes) {
				this.#allAddressTypes = new Map();
				const {
					types: allAddressTypes
				} = this.#getSchemeData() ?? {};
				if (allAddressTypes) {
					Object.values(allAddressTypes).forEach(addressType => {
						this.#allAddressTypes.set(addressType.ID, addressType);
					});
				}
			}
			return this.#allAddressTypes;
		}
		#getSuitableAddressTypes() {
			if (!this.#suitableAddressTypes) {
				this.#suitableAddressTypes = new Map();
				const {
					currentZoneAddressTypes
				} = this.#getAddressZoneConfig() ?? {};
				if (currentZoneAddressTypes) {
					currentZoneAddressTypes.forEach(addressTypeId => {
						const addressType = this.#getAllAddressTypes().get(addressTypeId);
						if (addressType) {
							this.#suitableAddressTypes.set(addressType.ID, addressType);
						}
					});
				}
			}
			return this.#suitableAddressTypes;
		}
		#getSchemeData() {
			return this.#getSchemeElement()?.getData();
		}
		#getSchemeOptions() {
			return this.#getSchemeElement()?.getOptions();
		}
		#getSchemeElement() {
			return this.getField()?.getSchemeElement();
		}
		#getAddressZoneConfig() {
			return this.#getSchemeData()?.addressZoneConfig;
		}
	}

	const PHONE_NUMBER_FIELDS = new Set(['PHONE', 'CLIENT', 'COMPANY', 'CONTACT', 'MYCOMPANY_ID']);
	const REQUISITE_ADDRESS_FIELDS = new Set(['ADDRESS']);

	/**
	 * Builds the form of the settings of a system field. Loaded on demand by the configuration manager of
	 * the card (crm.entity-editor.field-configurator) when the settings of a field are opened.
	 *
	 * @memberOf BX.Crm
	 */
	function createSystemFieldConfigurator(options) {
		const {
			editor,
			field: child,
			typeId
		} = options;
		const fieldConfiguratorOptions = {
			...options,
			// nothing where the item of the hint is not offered: the base class of the module ui
			// validates and saves through this configurator the moment it exists
			tooltipConfigurator: createDescriptionConfigurator(editor, child)
		};
		let configurator = null;

		// override for 'PHONE', 'CLIENT', 'COMPANY', 'CONTACT' fields:
		// add additional option to set up default country phone code
		if (PHONE_NUMBER_FIELDS.has(child.getId())) {
			configurator = PhoneNumberInputFieldConfigurator.create('', fieldConfiguratorOptions);
		} else if (REQUISITE_ADDRESS_FIELDS.has(child.getId()) && typeId === 'requisite_address') {
			configurator = RequisiteAddressFieldConfigurator.create('', fieldConfiguratorOptions);
		} else {
			configurator = SystemFieldConfigurator.create('', fieldConfiguratorOptions);
		}

		// the address of the field is read here and not in the handler: by the time the handler runs, the
		// configurator is gone, and the item of the description carries the text alone (TPL-20). The
		// dictionary of the entity types is a global of the module and no dependency of this extension,
		// so an address it cannot name is refused by the server rather than taking the form down with it
		const address = {
			entityTypeName: BX.CrmEntityType?.resolveName(editor.getEntityTypeId()) ?? '',
			fieldName: child.getId()
		};

		// the subscription is registered before the configurator is returned, that is earlier than the one
		// of the section: the handler of the module ui removes the configurator and clears its markup, so
		// every value of the write is taken from the parameters of the event and not from the form
		main_core.addCustomEvent(configurator, 'onSave', (sender, saveParams) => {
			SystemFieldConfigurator.saveAvailability(saveParams, child);
			SystemFieldConfigurator.saveDescription(saveParams, address, child);
		});
		return configurator;
	}

	exports.SystemFieldConfigurator = SystemFieldConfigurator;
	exports.createSystemFieldConfigurator = createSystemFieldConfigurator;

})(this.BX.Crm = this.BX.Crm || {}, BX, BX.Crm.EntitySelectorEx, BX.Event, BX.UI, BX.UI.Notification);
//# sourceMappingURL=system-field-configurator.bundle.js.map
