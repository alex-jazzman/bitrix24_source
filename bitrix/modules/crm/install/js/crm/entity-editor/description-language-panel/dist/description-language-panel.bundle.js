/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, ui_buttons, ui_sidepanel_layout, ui_alerts, ui_forms, ui_system_label) {
	'use strict';

	const Panel = Object.freeze({
		ExtensionName: 'crm.entity-editor.description-language-panel',
		SliderUrl: 'crm:system-field-description-language-panel',
		SliderWidth: 700
	});
	const ClassName = Object.freeze({
		Content: 'crm-system-field-lang-panel',
		Confirming: 'crm-system-field-lang-panel--confirming',
		Header: 'crm-system-field-lang-panel__header',
		Warning: 'crm-system-field-lang-panel__warning',
		Rows: 'crm-system-field-lang-panel__rows',
		Row: 'crm-system-field-lang-panel__row',
		RowLabel: 'crm-system-field-lang-panel__row-label',
		RowError: 'crm-system-field-lang-panel__row-error',
		RowMeta: 'crm-system-field-lang-panel__row-meta',
		RowCounter: 'crm-system-field-lang-panel__row-counter',
		RowState: 'crm-system-field-lang-panel__row-state',
		RowNote: 'crm-system-field-lang-panel__row-note',
		Picker: 'crm-system-field-lang-panel__picker',
		PickerList: 'crm-system-field-lang-panel__picker-list',
		PickerEmpty: 'crm-system-field-lang-panel__picker-empty',
		FooterGap: 'crm-system-field-lang-panel__footer-gap',
		FooterReset: 'crm-system-field-lang-panel__footer-reset',
		FooterResetConfirm: 'crm-system-field-lang-panel__footer-reset-confirm',
		FooterResetCancel: 'crm-system-field-lang-panel__footer-reset-cancel'
	});
	const ProductClassName = Object.freeze({
		FieldError: 'ui-entity-editor-user-field-setting-error-text'
	});
	const RowState = Object.freeze({
		Current: 'current',
		Filled: 'filled',
		ProductDefault: 'productDefault',
		Empty: 'empty'
	});

	function phrase(code, replacements = {}) {
		return main_core.Loc.getMessage(code, replacements) ?? '';
	}
	function pluralPhrase(code, value, replacements = {}) {
		return main_core.Loc.getMessagePlural(code, value, replacements) ?? '';
	}

	const TITLE_PHRASE = 'CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_PICKER_TITLE';
	const PLACEHOLDER_PHRASE = 'CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_PICKER_PLACEHOLDER';
	const EMPTY_PHRASE = 'CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_PICKER_EMPTY';
	const TestId$2 = Object.freeze({
		Picker: 'crm-system-field-lang-panel-picker',
		Search: 'crm-system-field-lang-panel-picker-search',
		List: 'crm-system-field-lang-panel-picker-list',
		Empty: 'crm-system-field-lang-panel-picker-empty',
		Item: 'crm-system-field-lang-panel-picker-item'
	});
	class LanguagePicker {
		#rest;
		#onSelect;
		#node = null;
		#list = null;
		#search = null;
		constructor(options) {
			this.#rest = [...options.languages];
			this.#onSelect = options.onSelect;
		}
		render() {
			this.#search = main_core.Tag.render`
			<input class="ui-ctl-element" type="text" data-testid="${TestId$2.Search}">
		`;
			this.#search.placeholder = phrase(PLACEHOLDER_PHRASE);
			main_core.Event.bind(this.#search, 'input', () => this.#refresh());
			this.#list = main_core.Tag.render`<div class="${ClassName.PickerList}" data-testid="${TestId$2.List}"></div>`;
			const node = main_core.Tag.render`
			<div class="${ClassName.Picker}" data-testid="${TestId$2.Picker}">
				${this.#title()}
				<div class="ui-ctl ui-ctl-textbox ui-ctl-w100">${this.#search}</div>
				${this.#list}
			</div>
		`;
			this.#node = node;
			this.#refresh();
			return node;
		}
		#title() {
			const text = phrase(TITLE_PHRASE);
			return text === '' ? '' : main_core.Tag.render`<div class="ui-ctl-label-text">${main_core.Text.encode(text)}</div>`;
		}
		#matched() {
			const query = (this.#search?.value ?? '').trim().toLowerCase();
			return query === '' ? this.#rest : this.#rest.filter(lang => matches(lang, query));
		}
		#refresh() {
			if (!this.#list) {
				return;
			}
			main_core.Dom.clean(this.#list);
			if (this.#rest.length === 0) {
				main_core.Dom.hide(this.#node);
				return;
			}
			const matched = this.#matched();
			if (matched.length === 0) {
				this.#showNothingFound();
				return;
			}
			matched.forEach(lang => this.#list?.append(this.#link(lang)));
		}
		#showNothingFound() {
			const text = phrase(EMPTY_PHRASE);
			if (text === '') {
				return;
			}
			const note = main_core.Tag.render`<div class="${ClassName.PickerEmpty}" data-testid="${TestId$2.Empty}"></div>`;
			note.textContent = text;
			this.#list?.append(note);
		}
		#link(lang) {
			const link = main_core.Tag.render`
			<a class="ui-link" href="#" data-language="${lang.id}" data-testid="${TestId$2.Item}-${lang.id}"></a>
		`;
			link.textContent = lang.name;
			main_core.Event.bind(link, 'click', event => {
				event.preventDefault();
				this.#select(lang);
			});
			return link;
		}
		#select(lang) {
			this.#rest = this.#rest.filter(item => item.id !== lang.id);
			if (this.#search) {
				this.#search.value = '';
			}
			this.#refresh();
			this.#onSelect(lang);
		}
	}
	function matches(lang, query) {
		return lang.name.toLowerCase().includes(query) || lang.id.toLowerCase().includes(query);
	}

	const FIELD_ROWS = 3;
	const CAPTION_PHRASE = 'CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_ROW_LABEL';
	const BETA_PHRASE = 'CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_LANGUAGE_BETA';
	const NOTE_PHRASE = 'CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_FILLED_ELSEWHERE';
	const COUNTER_PHRASE$1 = 'CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_LENGTH_COUNTER';
	const REMOVAL_PHRASE = 'CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_RESET_MARK';
	const LENGTH_ERROR_PHRASE = 'UI_ENTITY_EDITOR_UF_CONFIGURATORS_TOOLTIP_LENGTH_VALIDATION_ERROR';
	const TestId$1 = Object.freeze({
		Row: 'crm-system-field-lang-panel-row',
		Label: 'crm-system-field-lang-panel-label',
		Text: 'crm-system-field-lang-panel-text',
		Length: 'crm-system-field-lang-panel-length',
		State: 'crm-system-field-lang-panel-state',
		Note: 'crm-system-field-lang-panel-note',
		Error: 'crm-system-field-lang-panel-error'
	});
	const StatePhrase = Object.freeze({
		[RowState.Current]: 'CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_STATE_CURRENT',
		[RowState.Filled]: 'CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_STATE_FILLED',
		[RowState.ProductDefault]: 'CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_STATE_PRODUCT_DEFAULT'
	});
	const StateStyle = Object.freeze({
		[RowState.Current]: ui_system_label.LabelStyle.TINTED,
		[RowState.Filled]: ui_system_label.LabelStyle.TINTED_SUCCESS,
		[RowState.ProductDefault]: ui_system_label.LabelStyle.TINTED_NO_ACCENT
	});
	class LanguageRow {
		#model;
		#filledLanguageNames;
		#maxLength;
		#onInput;
		#field = null;
		#fieldBox = null;
		#labelNode = null;
		#counter = null;
		#error = null;
		#removalMark = null;
		constructor(options) {
			this.#model = options.model;
			this.#filledLanguageNames = options.filledLanguageNames;
			this.#maxLength = options.maxLength ?? 0;
			this.#onInput = options.onInput ?? (() => {});
		}
		get lang() {
			return this.#model.lang;
		}
		get value() {
			return this.#field?.value ?? this.#model.value;
		}
		get isTooLong() {
			return this.#maxLength > 0 && this.value.length > this.#maxLength;
		}
		render() {
			this.#field = main_core.Tag.render`
			<textarea class="ui-ctl-element ui-ctl-w100" rows="${FIELD_ROWS}" data-testid="${TestId$1.Text}"></textarea>
		`;
			this.#field.value = this.#model.value;
			this.#field.placeholder = this.#model.placeholder;
			main_core.Event.bind(this.#field, 'input', () => this.#onFieldInput());
			this.#fieldBox = main_core.Tag.render`<div class="ui-ctl ui-ctl-textbox ui-ctl-w100">${this.#field}</div>`;
			this.#labelNode = main_core.Tag.render`
			<div class="ui-ctl-label-text ${ClassName.RowLabel}" data-testid="${TestId$1.Label}">
				${main_core.Text.encode(this.#caption())}${this.#betaLabel()}
			</div>
		`;
			const node = main_core.Tag.render`
			<div
				class="${ClassName.Row}"
				data-language="${this.#model.lang.id}"
				data-testid="${TestId$1.Row}-${this.#model.lang.id}"
			>
				${this.#labelNode}
				${this.#fieldBox}
				${this.#metaRow()}
				${this.#note()}
			</div>
		`;
			this.#refreshError();
			return node;
		}
		focus() {
			this.#field?.focus();
		}
		setEditable(isEditable) {
			if (this.#field) {
				this.#field.disabled = !isEditable;
			}
		}
		setRemovalMark(isMarked) {
			if (!isMarked) {
				this.#removalMark?.remove();
				this.#removalMark = null;
				return;
			}
			if (this.#removalMark) {
				return;
			}
			const mark = label(phrase(REMOVAL_PHRASE), ui_system_label.LabelStyle.TINTED_ALERT);
			if (main_core.Type.isString(mark)) {
				return;
			}
			this.#removalMark = mark;
			this.#labelNode?.append(mark);
		}
		#onFieldInput() {
			this.#refreshCounter();
			this.#refreshError();
			this.#onInput();
		}
		#metaRow() {
			const counter = this.#renderCounter();
			const states = this.#stateRow();
			return counter === '' && states === '' ? '' : main_core.Tag.render`<div class="${ClassName.RowMeta}">${counter}${states}</div>`;
		}
		#renderCounter() {
			if (this.#counterText() === '') {
				return '';
			}
			const counter = main_core.Tag.render`<div class="${ClassName.RowCounter}" data-testid="${TestId$1.Length}"></div>`;
			this.#counter = counter;
			this.#refreshCounter();
			return counter;
		}
		#refreshCounter() {
			if (this.#counter) {
				this.#counter.textContent = this.#counterText();
			}
		}
		#counterText() {
			return this.#maxLength > 0 ? phrase(COUNTER_PHRASE$1, {
				'#COUNT#': String(this.value.length),
				'#MAX#': String(this.#maxLength)
			}) : '';
		}
		#refreshError() {
			if (!this.isTooLong) {
				this.#error?.remove();
				this.#error = null;
				return;
			}
			if (this.#error) {
				return;
			}
			const text = phrase(LENGTH_ERROR_PHRASE, {
				'#MAX_LENGTH#': String(this.#maxLength)
			});
			if (text === '') {
				return;
			}
			const error = main_core.Tag.render`
			<label class="${ProductClassName.FieldError} ${ClassName.RowError}" data-testid="${TestId$1.Error}"></label>
		`;
			error.textContent = text;
			this.#error = error;
			main_core.Dom.insertAfter(error, this.#fieldBox);
		}
		#caption() {
			return phrase(CAPTION_PHRASE, {
				'#LANGUAGE#': this.#model.lang.name
			});
		}
		#betaLabel() {
			return this.#model.lang.isBeta ? label(phrase(BETA_PHRASE), ui_system_label.LabelStyle.TINTED_NO_ACCENT) : '';
		}
		#stateRow() {
			const labels = this.#states().map(state => label(phrase(StatePhrase[state] ?? ''), StateStyle[state])).filter(node => node !== '');
			return labels.length > 0 ? main_core.Tag.render`<div class="${ClassName.RowState}" data-testid="${TestId$1.State}">${labels}</div>` : '';
		}
		#states() {
			const held = contentState(this.#model.value, this.#model.placeholder);
			return this.#model.state === RowState.Current && held !== RowState.Empty ? [RowState.Current, held] : [this.#model.state];
		}
		#note() {
			if (!this.#model.filledElsewhere) {
				return '';
			}
			const text = phrase(NOTE_PHRASE, {
				'#LANGUAGES#': this.#filledLanguageNames.join(', ')
			});
			return text === '' ? '' : main_core.Tag.render`<div class="${ClassName.RowNote}" data-testid="${TestId$1.Note}">${main_core.Text.encode(text)}</div>`;
		}
	}
	function buildLanguageRows(data, options) {
		const texts = resolveTexts(data.languages, options.texts, options.isReset === true ? {} : data.texts);
		const phrases = resolveTexts(data.languages, options.defaultTexts, data.defaultTexts);
		const filledLanguages = data.languages.filter(lang => texts[lang.id] !== '');
		const hasSomethingToShow = lang => {
			return lang.isCurrent || texts[lang.id] !== '' || phrases[lang.id] !== '';
		};
		const rows = data.languages.filter(lang => hasSomethingToShow(lang)).map(lang => ({
			lang,
			value: texts[lang.id],
			placeholder: phrases[lang.id],
			state: rowState(lang, texts[lang.id], phrases[lang.id]),
			filledElsewhere: texts[lang.id] === '' && filledLanguages.length > 0
		}));
		return {
			rows,
			restLanguages: data.languages.filter(lang => !hasSomethingToShow(lang)),
			filledCount: filledLanguages.length,
			totalCount: data.languages.length,
			filledLanguageNames: filledLanguages.map(lang => lang.name)
		};
	}
	function addedLanguageRow(lang, rowSet) {
		return {
			lang,
			value: '',
			placeholder: '',
			state: RowState.Empty,
			filledElsewhere: rowSet.filledLanguageNames.length > 0
		};
	}
	function resolveTexts(languages, formTexts = {}, answerTexts = {}) {
		return Object.fromEntries(languages.map(lang => [lang.id, formTexts[lang.id] ?? answerTexts[lang.id] ?? '']));
	}
	function rowState(lang, text, productPhrase) {
		return lang.isCurrent ? RowState.Current : contentState(text, productPhrase);
	}
	function contentState(text, productPhrase) {
		if (text !== '') {
			return RowState.Filled;
		}
		return productPhrase === '' ? RowState.Empty : RowState.ProductDefault;
	}
	function label(value, style) {
		if (value === '') {
			return '';
		}
		return new ui_system_label.Label({
			value,
			style,
			size: ui_system_label.LabelSize.XS,
			border: false
		}).render();
	}

	function takeSnapshot(rows) {
		return Object.fromEntries(rows.map(row => [row.lang.id, row.value.trim()]));
	}
	function collectChanges(rows, snapshot) {
		const changed = {};
		rows.forEach(row => {
			const value = row.value.trim();
			if (value !== (snapshot[row.lang.id] ?? '')) {
				changed[row.lang.id] = value;
			}
		});
		return changed;
	}
	function hasOwnRecords(snapshot) {
		return ownRecordLanguages(snapshot).length > 0;
	}
	function ownRecordLanguages(snapshot) {
		return Object.entries(snapshot).filter(([, text]) => text !== '').map(([languageId]) => languageId);
	}

	const ACTION = 'crm.v2.SystemFieldDescription.getLanguagePanelData';
	class PanelDataService {
		load(request) {
			return Promise.resolve(main_core.ajax.runAction(ACTION, {
				data: request
			})).then(response => toPanelData(response?.data));
		}
	}
	function toPanelData(data) {
		return {
			languages: data?.languages ?? [],
			texts: data?.texts ?? {},
			defaultTexts: data?.defaultTexts ?? {},
			helpArticleCode: data?.helpArticleCode ?? null,
			maxLength: data?.maxLength ?? 0
		};
	}
	const panelData = new PanelDataService();

	const TestId = Object.freeze({
		Panel: 'crm-system-field-lang-panel',
		Counter: 'crm-system-field-lang-panel-counter',
		Rows: 'crm-system-field-lang-panel-rows',
		Warning: 'crm-system-field-lang-panel-warning',
		Apply: 'crm-system-field-lang-panel-apply',
		Reset: 'crm-system-field-lang-panel-reset',
		ResetConfirm: 'crm-system-field-lang-panel-reset-confirm',
		ResetCancel: 'crm-system-field-lang-panel-reset-cancel',
		Refusal: 'crm-system-field-lang-panel-refusal',
		RefusalText: 'crm-system-field-lang-panel-refusal-text'
	});
	const COUNTER_PHRASE = 'CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_FILLED_COUNTER';
	const RESET_PHRASE = 'CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_RESET';
	const RESET_CONFIRM_PHRASE = 'CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_RESET_CONFIRM';
	const RESET_CANCEL_PHRASE = 'CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_RESET_CANCEL';
	const RESET_WARNING_PHRASE = 'CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_RESET_WARNING';
	function errorMessage(response) {
		const message = response?.errors?.[0]?.message ?? '';
		return main_core.Type.isStringFilled(message) ? message : phrase('CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_ERROR_TEXT');
	}
	function limitOf(value) {
		return main_core.Type.isNumber(value) && value > 0 ? value : 0;
	}
	function buttonOptions(options) {
		return options;
	}
	function showNode(node, isShown) {
		if (node) {
			main_core.Dom.style(node, 'display', isShown ? null : 'none');
		}
	}
	function showButton(button, isShown) {
		showNode(button ? button.getContainer() : null, isShown);
	}
	class SystemFieldDescriptionLanguagePanel {
		static #current = null;
		static open(options) {
			if (!this.#current) {
				this.#current = new this(options);
				this.#current.#showSlider();
			}
			return this.#current.#promise;
		}
		#options;
		#data = null;
		#rows = [];
		#rowSet = null;
		#content = null;
		#rowList = null;
		#warning = null;
		#saveButton = null;
		#cancelButton = null;
		#footerGap = null;
		#resetButton = null;
		#confirmResetButton = null;
		#cancelResetButton = null;
		#maxLength = 0;
		#snapshot = {};
		#promise;
		#resolve = () => {};
		#reject = () => {};
		#isApplied = false;
		#isConfirmingReset = false;
		constructor(options) {
			this.#options = options;
			this.#promise = new Promise((resolve, reject) => {
				this.#resolve = resolve;
				this.#reject = reject;
			});
		}
		#showSlider() {
			BX.SidePanel.Instance.open(Panel.SliderUrl, {
				width: Panel.SliderWidth,
				cacheable: false,
				contentCallback: () => this.#createContent(),
				events: {
					onDestroy: () => this.#release()
				}
			});
		}
		#release() {
			SystemFieldDescriptionLanguagePanel.#current = null;
			if (!this.#isApplied) {
				this.#reject(new Error('The language panel of the description was cancelled'));
			}
		}
		#apply() {
			if (this.#hasTooLongText()) {
				return;
			}
			this.#isApplied = true;
			this.#resolve({
				changedLanguages: collectChanges(this.#rows, this.#snapshot),
				helpArticleCode: this.#helpArticleCode(),
				isReset: false
			});
			BX.SidePanel.Instance.close();
		}
		#startReset() {
			const removed = new Set(ownRecordLanguages(this.#snapshot));
			if (this.#isConfirmingReset || removed.size === 0) {
				return;
			}
			this.#isConfirmingReset = true;
			this.#rows.forEach(row => {
				row.setEditable(false);
				row.setRemovalMark(removed.has(row.lang.id));
			});
			main_core.Dom.addClass(this.#content, ClassName.Confirming);
			this.#showWarning(removed);
			this.#refreshFooter();
		}
		#stopReset() {
			this.#isConfirmingReset = false;
			this.#rows.forEach(row => {
				row.setEditable(true);
				row.setRemovalMark(false);
			});
			main_core.Dom.removeClass(this.#content, ClassName.Confirming);
			this.#warning?.remove();
			this.#warning = null;
			this.#refreshFooter();
		}
		#applyReset() {
			this.#isApplied = true;
			this.#resolve({
				changedLanguages: {},
				helpArticleCode: null,
				isReset: true
			});
			BX.SidePanel.Instance.close();
		}
		#showWarning(removed) {
			const names = this.#rows.filter(row => removed.has(row.lang.id)).map(row => row.lang.name);
			const text = phrase(RESET_WARNING_PHRASE, {
				'#LANGUAGES#': names.join(', ')
			});
			if (text === '' || !this.#content) {
				return;
			}
			const message = main_core.Tag.render`<span class="ui-alert-message"></span>`;
			message.textContent = text;
			this.#warning = main_core.Tag.render`
			<div
				class="ui-alert ui-alert-warning ui-alert-icon-warning ui-alert-xs ${ClassName.Warning}"
				data-testid="${TestId.Warning}"
			>
				${message}
			</div>
		`;
			main_core.Dom.prepend(this.#warning, this.#content);
		}
		#helpArticleCode() {
			return main_core.Type.isStringFilled(this.#options.helpArticleCode) ? this.#options.helpArticleCode : this.#data?.helpArticleCode ?? null;
		}
		#createContent() {
			return panelData.load({
				entityTypeId: this.#options.entityTypeId,
				categoryId: this.#options.categoryId ?? null,
				fieldName: this.#options.fieldName
			}).then(data => {
				this.#data = data;
				return this.#createPanelLayout(data);
			}).catch(response => this.#createErrorLayout(response));
		}
		#createPanelLayout(data) {
			const rowSet = buildLanguageRows(data, this.#options);
			this.#rowSet = rowSet;
			this.#maxLength = limitOf(this.#options.maxLength) || limitOf(data.maxLength);
			this.#rows = rowSet.rows.map(model => this.#createRow(model));
			this.#snapshot = takeSnapshot(rowSet.rows);
			return ui_sidepanel_layout.Layout.createContent({
				extensions: [Panel.ExtensionName],
				title: this.#title(),
				hint: null,
				toolbar: null,
				menu: null,
				design: {
					margin: true,
					section: true,
					alignButtonsLeft: false
				},
				content: () => this.#renderContent(rowSet),
				buttons: ({
					cancelButton
				}) => this.#createFooter(cancelButton)
			});
		}
		#createFooter(cancelButton) {
			this.#saveButton = new ui_buttons.SaveButton(buttonOptions({
				color: ui_buttons.ButtonColor.PRIMARY,
				dataset: {
					testid: TestId.Apply
				},
				onclick: () => {
					this.#apply();
					return {};
				}
			}));
			this.#cancelButton = cancelButton;
			this.#confirmResetButton = this.#button({
				code: RESET_CONFIRM_PHRASE,
				color: ui_buttons.ButtonColor.PRIMARY,
				className: ClassName.FooterResetConfirm,
				testId: TestId.ResetConfirm,
				action: () => this.#applyReset()
			});
			this.#cancelResetButton = this.#button({
				code: RESET_CANCEL_PHRASE,
				color: ui_buttons.ButtonColor.LIGHT_BORDER,
				className: ClassName.FooterResetCancel,
				testId: TestId.ResetCancel,
				action: () => this.#stopReset()
			});
			this.#resetButton = this.#button({
				code: RESET_PHRASE,
				color: ui_buttons.ButtonColor.LINK,
				className: ClassName.FooterReset,
				testId: TestId.Reset,
				action: () => this.#startReset()
			});
			this.#resetButton.setDisabled(!hasOwnRecords(this.#snapshot));
			const gap = main_core.Tag.render`<div class="${ClassName.FooterGap}"></div>`;
			this.#footerGap = gap;
			this.#refreshApplyState();
			this.#refreshFooter();
			return [this.#saveButton, cancelButton, this.#confirmResetButton, this.#cancelResetButton, gap, this.#resetButton];
		}
		#button(options) {
			return new ui_buttons.Button(buttonOptions({
				text: phrase(options.code),
				color: options.color,
				className: options.className,
				dataset: {
					testid: options.testId
				},
				onclick: () => {
					options.action();
					return {};
				}
			}));
		}
		#refreshFooter() {
			const isConfirming = this.#isConfirmingReset;
			showButton(this.#saveButton, !isConfirming);
			showButton(this.#cancelButton, !isConfirming);
			showButton(this.#resetButton, !isConfirming);
			showNode(this.#footerGap, !isConfirming);
			showButton(this.#confirmResetButton, isConfirming);
			showButton(this.#cancelResetButton, isConfirming);
		}
		#renderContent(rowSet) {
			this.#rowList = main_core.Tag.render`
			<div class="${ClassName.Rows}" data-testid="${TestId.Rows}">
				${this.#rows.map(row => row.render())}
			</div>
		`;
			const content = main_core.Tag.render`
			<div class="${ClassName.Content}" data-testid="${TestId.Panel}">
				${this.#renderCounter(rowSet)}
				${this.#rowList}
				${this.#renderPicker(rowSet)}
			</div>
		`;
			this.#content = content;
			return content;
		}
		#createRow(model) {
			return new LanguageRow({
				model,
				filledLanguageNames: this.#rowSet?.filledLanguageNames ?? [],
				maxLength: this.#maxLength,
				onInput: () => this.#refreshApplyState()
			});
		}
		#renderPicker(rowSet) {
			if (rowSet.restLanguages.length === 0) {
				return '';
			}
			return new LanguagePicker({
				languages: rowSet.restLanguages,
				onSelect: lang => this.#addLanguage(lang)
			}).render();
		}
		#addLanguage(lang) {
			if (!this.#rowSet || !this.#rowList) {
				return;
			}
			const row = this.#createRow(addedLanguageRow(lang, this.#rowSet));
			this.#rows.push(row);
			this.#rowList.append(row.render());
			row.focus();
		}
		#refreshApplyState() {
			this.#saveButton?.setDisabled(this.#hasTooLongText());
		}
		#hasTooLongText() {
			return this.#rows.some(row => row.isTooLong);
		}
		#renderCounter(rowSet) {
			const text = pluralPhrase(COUNTER_PHRASE, rowSet.filledCount, {
				'#FILLED#': String(rowSet.filledCount),
				'#TOTAL#': String(rowSet.totalCount)
			});
			return text === '' ? '' : main_core.Tag.render`
				<div class="${ClassName.Header}" data-testid="${TestId.Counter}">${main_core.Text.encode(text)}</div>
			`;
		}
		#createErrorLayout(response) {
			const title = phrase('CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_ERROR_TITLE');
			const message = errorMessage(response);
			return ui_sidepanel_layout.Layout.createContent({
				extensions: ['ui.sidepanel-content'],
				title: null,
				hint: null,
				toolbar: null,
				menu: null,
				design: {
					margin: true,
					section: false,
					alignButtonsLeft: false
				},
				content: () => main_core.Tag.render`
				<div class="ui-slider-no-access" data-testid="${TestId.Refusal}">
					<div class="ui-slider-no-access-inner">
						<div class="ui-slider-no-access-title">${main_core.Text.encode(title)}</div>
						<div class="ui-slider-no-access-subtitle" data-testid="${TestId.RefusalText}">
							${main_core.Text.encode(message)}
						</div>
						<div class="ui-slider-no-access-img">
							<div class="ui-slider-no-access-img-inner"></div>
						</div>
					</div>
				</div>
			`,
				buttons: ({
					closeButton
				}) => [closeButton]
			});
		}
		#title() {
			const fieldTitle = this.#options.fieldTitle;
			return main_core.Type.isStringFilled(fieldTitle) ? phrase('CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_TITLE_FIELD', {
				'#FIELD#': fieldTitle
			}) : phrase('CRM_SYSTEM_FIELD_DESCRIPTION_LANGUAGE_PANEL_TITLE');
		}
	}

	exports.SystemFieldDescriptionLanguagePanel = SystemFieldDescriptionLanguagePanel;

})(this.BX.Crm = this.BX.Crm || {}, BX, BX.UI, BX.UI.SidePanel, BX.UI, BX, BX.UI.System.Label);
//# sourceMappingURL=description-language-panel.bundle.js.map
