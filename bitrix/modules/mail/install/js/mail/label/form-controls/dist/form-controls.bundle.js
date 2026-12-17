/* eslint-disable */
this.BX = this.BX || {};
this.BX.Mail = this.BX.Mail || {};
this.BX.Mail.Label = this.BX.Mail.Label || {};
(function (exports, main_core, ui_a11y, main_popup, mail_label_core, ui_buttons, ui_iconSet_api_core, ui_iconSet_outline, ui_system_checkbox, ui_system_input, ui_system_menu) {
	'use strict';

	const COLORS_PER_ROW = 4;
	class ColorSelect {
		#value;
		#root;
		#trigger;
		#swatch;
		#valueElement;
		#popup = null;
		#swatches = new Map();
		#focusedCode = null;
		constructor(options) {
			this.#value = main_core.Type.isStringFilled(options.value) && mail_label_core.getLabelColorCodes().includes(options.value) ? options.value : mail_label_core.DEFAULT_LABEL_COLOR;
			this.#swatch = main_core.Tag.render`<span class="mail-label-color-select__swatch"></span>`;
			this.#valueElement = main_core.Tag.render`<span class="mail-label-color-select__value"></span>`;
			this.#trigger = main_core.Tag.render`
			<button
				type="button"
				class="mail-label-color-select__trigger"
				data-testid="label-form-color-trigger"
			>
				${this.#swatch}
				${this.#valueElement}
				<span class="mail-label-color-select__arrow" aria-hidden="true"></span>
			</button>
		`;
			this.#root = main_core.Tag.render`
			<div class="mail-label-color-select" data-testid="label-form-color">
				<span class="mail-label-color-select__label">
					${main_core.Text.encode(main_core.Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_COLOR_LABEL') ?? '')}
				</span>
				${this.#trigger}
			</div>
		`;
			this.#syncTrigger();
			main_core.Event.bind(this.#trigger, 'click', this.#handleTriggerClick);
			main_core.Event.bind(this.#trigger, 'keydown', this.#handleTriggerKeydown);
			main_core.Dom.append(this.#root, options.container);
		}
		getValue() {
			return this.#value;
		}
		destroy() {
			this.#popup?.destroy();
			this.#popup = null;
			this.#swatches.clear();
			main_core.Dom.remove(this.#root);
		}
		#handleTriggerClick = () => {
			this.#openPalette();
		};
		#handleTriggerKeydown = event => {
			if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
				event.preventDefault();
				this.#openPalette();
			}
		};
		#openPalette() {
			if (this.#popup === null) {
				this.#popup = new main_popup.Popup({
					bindElement: this.#trigger,
					content: this.#renderGrid(),
					autoHide: true,
					closeByEsc: true,
					angle: false,
					offsetTop: 4,
					className: 'mail-label-color-palette-popup',
					events: {
						onAfterShow: () => {
							this.#focusedCode = this.#value;
							(this.#swatches.get(this.#value) ?? this.#swatches.values().next().value)?.focus();
						},
						onAfterClose: () => {
							this.#trigger.focus();
						}
					}
				});
			}
			this.#syncSwatches();
			this.#popup.show();
		}
		#renderGrid() {
			const grid = main_core.Tag.render`
			<div
				class="mail-label-color-palette"
				role="radiogroup"
				aria-label="${main_core.Text.encode(main_core.Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_COLOR_MENU_ARIA') ?? '')}"
			></div>
		`;
			this.#swatches.clear();
			for (const code of mail_label_core.getLabelColorCodes()) {
				const name = this.#colorName(code);
				const button = main_core.Tag.render`
				<button
					type="button"
					class="mail-label-color-palette__item"
					role="radio"
					title="${main_core.Text.encode(name)}"
					aria-label="${main_core.Text.encode(name)}"
					data-testid="label-form-color-option-${main_core.Text.encode(code)}"
					style="--mail-label-swatch: ${mail_label_core.resolveLabelColor(code)}"
				></button>
			`;
				main_core.Event.bind(button, 'click', () => {
					this.#focusedCode = code;
					this.#select(code);
					this.#popup?.close();
				});
				main_core.Event.bind(button, 'keydown', event => this.#handleGridKeydown(event, code));
				this.#swatches.set(code, button);
				main_core.Dom.append(button, grid);
			}
			return grid;
		}
		#syncSwatches() {
			const stop = this.#focusedCode ?? this.#value;
			for (const [code, button] of this.#swatches) {
				const isSelected = code === this.#value;
				main_core.Dom.toggleClass(button, '--selected', isSelected);
				main_core.Dom.attr(button, {
					'aria-checked': isSelected ? 'true' : 'false',
					tabindex: code === stop ? '0' : '-1'
				});
			}
		}
		#handleGridKeydown(event, code) {
			const step = {
				ArrowLeft: -1,
				ArrowRight: 1,
				ArrowUp: -COLORS_PER_ROW,
				ArrowDown: COLORS_PER_ROW
			}[event.key];
			if (step === undefined) {
				return;
			}
			event.preventDefault();
			const codes = [...this.#swatches.keys()];
			const index = codes.indexOf(code) + step;
			if (index < 0 || index >= codes.length) {
				return;
			}
			this.#focusedCode = codes[index];
			this.#syncSwatches();
			this.#swatches.get(this.#focusedCode)?.focus();
		}
		#select(code) {
			if (code === this.#value) {
				return;
			}
			this.#value = code;
			this.#syncTrigger();
			ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_COLOR_ANNOUNCE', {
				'#COLOR#': this.#colorName(code)
			}) ?? '');
		}
		#syncTrigger() {
			const name = this.#colorName(this.#value);
			main_core.Dom.style(this.#swatch, 'background-color', mail_label_core.resolveLabelColor(this.#value));
			this.#valueElement.textContent = name;
			main_core.Dom.attr(this.#trigger, {
				'aria-label': main_core.Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_COLOR_TRIGGER_ARIA', {
					'#COLOR#': name
				})
			});
		}
		#colorName(code) {
			return main_core.Loc.getMessage(mail_label_core.getLabelColorPhraseKey(code)) ?? code;
		}
	}

	function formatRuleNumber(value) {
		const languageId = main_core.Loc.getMessage('LANGUAGE_ID');
		if (!languageId) {
			return String(value);
		}
		const locale = {
			kz: 'kk',
			ua: 'uk'
		}[languageId] ?? languageId;
		try {
			return new Intl.NumberFormat(locale).format(value);
		} catch (error) {
			if (error instanceof RangeError) {
				return String(value);
			}
			throw error;
		}
	}

	const BOOL_YES = 'Y';
	const BOOL_NO = 'N';
	let rowCounter = 0;
	class ConditionRow {
		#types;
		#type;
		#value;
		#onChange;
		#onEnter;
		#onRemove;
		#ruleKey;
		#position;
		#id;
		#root;
		#trigger;
		#triggerValue;
		#valueSlot;
		#hintElement;
		#errorElement;
		#removeButton;
		#menu = null;
		#input = null;
		#checkbox = null;
		#boolState = null;
		#invalidControl = null;
		constructor(options) {
			this.#types = options.types;
			this.#onChange = options.onChange;
			this.#onEnter = options.onEnter;
			this.#onRemove = options.onRemove;
			this.#ruleKey = options.ruleKey;
			this.#position = options.position;
			this.#id = `mail-label-rule-condition-${++rowCounter}`;
			this.#type = this.#resolveType(options.condition?.type ?? null);
			this.#value = this.#initialValue(options.condition?.value ?? null);
			this.#triggerValue = main_core.Tag.render`<span class="mail-label-rule-condition__trigger-value"></span>`;
			this.#trigger = main_core.Tag.render`
			<button type="button" class="mail-label-rule-condition__trigger">
				${this.#triggerValue}
				<span class="mail-label-rule-condition__arrow" aria-hidden="true"></span>
			</button>
		`;
			this.#valueSlot = main_core.Tag.render`<div class="mail-label-rule-condition__value"></div>`;
			this.#hintElement = main_core.Tag.render`
			<div class="mail-label-rule-condition__hint" id="${this.#id}-hint"></div>
		`;
			this.#errorElement = main_core.Tag.render`
			<div class="mail-label-rule-condition__error" id="${this.#id}-error" role="alert"></div>
		`;
			this.#removeButton = new ui_buttons.Button({
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.PLAIN,
				size: ui_buttons.ButtonSize.SMALL,
				icon: ui_iconSet_api_core.Outline.CROSS_M,
				props: {
					'aria-label': main_core.Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_CONDITION_REMOVE') ?? ''
				}
			});
			main_core.Event.bind(this.#removeButton.getContainer(), 'click', () => this.#onRemove(this));
			this.#root = main_core.Tag.render`
			<div class="mail-label-rule-condition">
				<div class="mail-label-rule-condition__controls">
					${this.#trigger}
					${this.#valueSlot}
					${this.#removeButton.render()}
				</div>
				${this.#hintElement}
				${this.#errorElement}
			</div>
		`;
			main_core.Event.bind(this.#trigger, 'click', this.#handleTriggerClick);
			main_core.Event.bind(this.#trigger, 'keydown', this.#handleTriggerKeydown);
			main_core.Event.bind(this.#valueSlot, 'keydown', this.#handleValueKeydown);
			this.#renderValueControl();
			this.#syncTrigger();
		}
		getElement() {
			return this.#root;
		}
		getCondition() {
			return {
				type: this.#type.type,
				value: this.#readValue()
			};
		}
		getTypeTitle() {
			return this.#type.title;
		}
		setKey(ruleKey, position) {
			this.#ruleKey = ruleKey;
			this.#position = position;
			this.#applyTestIds();
		}
		focus() {
			this.#trigger.focus();
		}
		focusValue() {
			if (this.#checkbox) {
				this.#valueSlot.querySelector('input')?.focus();
				return;
			}
			this.#input?.focus();
		}
		getRemoveButtonNode() {
			return this.#removeButton.getContainer();
		}
		clearValue() {
			if (this.#isBooleanValue()) {
				this.#value = '';
				this.#checkbox?.setChecked(false).setIndeterminate(true);
				this.#syncBoolState();
			} else {
				this.#value = '';
				this.#input?.setValue('');
			}
			this.clearError();
			this.#onChange();
		}
		setRemoveMode(isClear) {
			const phraseId = isClear ? 'MAIL_LABEL_FORM_CONTROLS_RULE_CONDITION_CLEAR' : 'MAIL_LABEL_FORM_CONTROLS_RULE_CONDITION_REMOVE';
			main_core.Dom.attr(this.#removeButton.getContainer(), 'aria-label', main_core.Loc.getMessage(phraseId) ?? '');
		}
		isBlank() {
			return this.#readValue() === '';
		}
		setError(message) {
			this.#showError(message, this.#valueControl());
		}
		setTypeError(message) {
			this.#showError(message, this.#trigger);
		}
		clearError() {
			this.#showError('', null);
		}
		destroy() {
			this.#menu?.destroy();
			this.#menu = null;
			this.#checkbox?.destroy();
			this.#checkbox = null;
			main_core.Dom.remove(this.#root);
		}
		#handleTriggerClick = () => {
			this.#openMenu();
		};
		#handleTriggerKeydown = event => {
			if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
				event.preventDefault();
				this.#openMenu();
			}
		};
		#handleValueKeydown = event => {
			if (event.key !== 'Enter' || event.target !== this.#valueControl()) {
				return;
			}
			event.preventDefault();
			this.#onEnter(this);
		};
		#openMenu() {
			if (this.#menu === null) {
				this.#menu = new ui_system_menu.Menu({
					bindElement: this.#trigger,
					items: this.#buildMenuItems()
				});
			} else {
				this.#menu.updateItems(this.#buildMenuItems());
			}
			this.#menu.show(this.#trigger);
		}
		#buildMenuItems() {
			return this.#types.map(type => ({
				id: type.type,
				title: type.title,
				isSelected: type.type === this.#type.type,
				dataset: {
					testid: `label-form-condition-type-option-${type.type}`
				},
				onClick: () => this.#selectType(type)
			}));
		}
		#selectType(type) {
			if (type.type === this.#type.type) {
				return;
			}
			const wasBoolean = this.#isBooleanValue();
			const keptValue = this.#readValue();
			this.#type = type;
			this.#value = keptValue;
			if (wasBoolean !== this.#isBooleanValue()) {
				this.#value = this.#isBooleanValue() ? BOOL_YES : '';
			}
			this.#renderValueControl();
			this.#syncTrigger();
			this.clearError();
			this.#onChange();
		}
		#renderValueControl() {
			this.#checkbox?.destroy();
			this.#checkbox = null;
			this.#boolState = null;
			this.#input = null;
			main_core.Dom.clean(this.#valueSlot);
			this.#syncHint();
			if (this.#isBooleanValue()) {
				this.#renderBooleanControl();
			} else {
				this.#input = new ui_system_input.Input({
					value: this.#value,
					placeholder: this.#placeholder(),
					ariaLabel: this.#valueAriaLabel(),
					onInput: () => {
						this.clearError();
						this.#onChange();
					}
				});
				main_core.Dom.append(this.#input.render(), this.#valueSlot);
				this.#applyTestIds();
			}
			this.#syncDescriptions();
		}
		#syncHint() {
			this.#hintElement.textContent = this.#type.hint ?? '';
		}
		#renderBooleanControl() {
			this.#boolState = main_core.Tag.render`<span class="mail-label-rule-condition__bool-state" aria-hidden="true"></span>`;
			this.#checkbox = new ui_system_checkbox.Checkbox({
				checked: this.#value === BOOL_YES,
				indeterminate: this.#value === '',
				attributes: {
					'aria-label': this.#valueAriaLabel()
				},
				onChange: state => {
					this.#value = state.checked ? BOOL_YES : BOOL_NO;
					this.#syncBoolState();
					this.clearError();
					this.#onChange();
				}
			});
			main_core.Dom.append(main_core.Tag.render`
				<div class="mail-label-rule-condition__bool">
					${this.#checkbox.render()}
					${this.#boolState}
				</div>
			`, this.#valueSlot);
			this.#syncBoolState();
			this.#applyTestIds();
		}
		#syncBoolState() {
			if (!this.#boolState) {
				return;
			}
			if (this.#value === '') {
				this.#boolState.textContent = '';
				return;
			}
			const phraseId = this.#value === BOOL_YES ? 'MAIL_LABEL_FORM_CONTROLS_RULE_CONDITION_BOOL_YES' : 'MAIL_LABEL_FORM_CONTROLS_RULE_CONDITION_BOOL_NO';
			this.#boolState.textContent = main_core.Loc.getMessage(phraseId) ?? '';
		}
		#syncTrigger() {
			this.#triggerValue.textContent = this.#type.title;
			main_core.Dom.attr(this.#trigger, {
				'aria-label': main_core.Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_CONDITION_TYPE_ARIA', {
					'#TYPE#': this.#type.title
				})
			});
		}
		#readValue() {
			if (this.#isBooleanValue()) {
				return this.#value;
			}
			return (this.#input?.getValue() ?? this.#value).trim();
		}
		#isBooleanValue() {
			return this.#type.valueType === 'bool';
		}
		#placeholder() {
			switch (this.#type.valueType) {
				case 'email':
					return main_core.Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_CONDITION_PLACEHOLDER_EMAIL') ?? '';
				case 'domain':
					return main_core.Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_CONDITION_PLACEHOLDER_DOMAIN') ?? '';
				case 'string':
					return main_core.Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_CONDITION_PLACEHOLDER_STRING') ?? '';
				default:
					return main_core.Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_CONDITION_PLACEHOLDER_DEFAULT') ?? '';
			}
		}
		#valueAriaLabel() {
			return main_core.Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_CONDITION_VALUE_ARIA', {
				'#TYPE#': this.#type.title
			}) ?? '';
		}
		#applyTestIds() {
			main_core.Dom.attr(this.#root, 'data-testid', this.#testId(null));
			main_core.Dom.attr(this.#trigger, 'data-testid', this.#testId('type'));
			main_core.Dom.attr(this.#hintElement, 'data-testid', this.#testId('hint'));
			main_core.Dom.attr(this.#errorElement, 'data-testid', this.#testId('error'));
			main_core.Dom.attr(this.#removeButton.getContainer(), 'data-testid', this.#testId('remove'));
			if (this.#boolState) {
				main_core.Dom.attr(this.#boolState, 'data-testid', this.#testId('bool-state'));
			}
			const valueTestId = this.#testId(this.#checkbox ? 'bool' : 'value');
			const valueNode = this.#checkbox ? this.#valueSlot.querySelector('input') : this.#valueSlot.firstElementChild;
			if (valueNode) {
				main_core.Dom.attr(valueNode, 'data-testid', valueTestId);
			}
		}
		#testId(element) {
			const base = `label-form-condition-${this.#ruleKey}-${this.#position}`;
			return element === null ? base : `${base}-${element}`;
		}
		#showError(message, control) {
			this.#errorElement.textContent = message;
			main_core.Dom.toggleClass(this.#root, '--error', message !== '');
			if (this.#invalidControl) {
				main_core.Dom.attr(this.#invalidControl, 'aria-invalid', null);
			}
			this.#invalidControl = message === '' ? null : control;
			if (this.#invalidControl) {
				main_core.Dom.attr(this.#invalidControl, 'aria-invalid', 'true');
			}
			this.#syncDescriptions();
		}
		#syncDescriptions() {
			const value = this.#valueControl();
			if (value) {
				const described = [this.#hintElement.textContent === '' ? '' : `${this.#id}-hint`, this.#invalidControl === value ? `${this.#id}-error` : ''].filter(id => id !== '');
				main_core.Dom.attr(value, 'aria-describedby', described.length > 0 ? described.join(' ') : null);
			}
			main_core.Dom.attr(this.#trigger, 'aria-describedby', this.#invalidControl === this.#trigger ? `${this.#id}-error` : null);
		}
		#valueControl() {
			return this.#valueSlot.querySelector('input, textarea');
		}
		#resolveType(code) {
			const known = this.#types.find(type => type.type === code);
			if (known) {
				return known;
			}
			if (main_core.Type.isStringFilled(code)) {
				const unknown = {
					type: code,
					valueType: 'string',
					title: code,
					hint: ''
				};
				this.#types = [unknown, ...this.#types];
				return unknown;
			}
			return this.#types[0];
		}
		#initialValue(value) {
			if (this.#type.valueType === 'bool') {
				return value === BOOL_NO ? BOOL_NO : BOOL_YES;
			}
			return value ?? '';
		}
	}

	let ruleCounter = 0;
	class RuleRow {
		#id;
		#types;
		#rows = [];
		#position;
		#isDirty;
		#isDraft;
		#domId;
		#heldFocus = false;
		#onSave;
		#onRemove;
		#root;
		#title;
		#dirtyMark;
		#conditionsContainer;
		#errorElement;
		#addConditionButton;
		#saveButton = null;
		#removeButton;
		constructor(options) {
			this.#types = options.types;
			this.#id = options.rule?.id ?? 0;
			this.#position = options.position;
			this.#isDraft = options.isDraft === true;
			this.#onSave = options.onSave;
			this.#onRemove = options.onRemove;
			this.#isDirty = !options.rule;
			this.#domId = `mail-label-rule-${++ruleCounter}`;
			this.#title = main_core.Tag.render`<h4 class="mail-label-rule__title" id="${this.#domId}-title"></h4>`;
			this.#dirtyMark = main_core.Tag.render`<span class="mail-label-rule__dirty"></span>`;
			this.#conditionsContainer = main_core.Tag.render`<div class="mail-label-rule__conditions"></div>`;
			this.#errorElement = main_core.Tag.render`
			<div class="mail-label-rule__error" id="${this.#domId}-error" role="alert"></div>
		`;
			this.#removeButton = new ui_buttons.Button({
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.PLAIN_NO_ACCENT,
				text: main_core.Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_REMOVE') ?? ''
			});
			main_core.Event.bind(this.#removeButton.getContainer(), 'click', () => this.#onRemove(this));
			this.#addConditionButton = new ui_buttons.Button({
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.PLAIN,
				icon: ui_iconSet_api_core.Outline.PLUS_M,
				text: main_core.Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_CONDITION_ADD') ?? ''
			});
			main_core.Event.bind(this.#addConditionButton.getContainer(), 'click', () => this.#addCondition());
			if (!this.#isDraft) {
				this.#saveButton = new ui_buttons.Button({
					useAirDesign: true,
					style: ui_buttons.AirButtonStyle.OUTLINE_ACCENT_1,
					text: main_core.Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_SAVE') ?? ''
				});
				main_core.Event.bind(this.#saveButton.getContainer(), 'click', () => this.#onSave(this));
			}
			this.#root = main_core.Tag.render`
			<div class="mail-label-rule" role="group" aria-labelledby="${this.#domId}-title">
				<div class="mail-label-rule__header">
					${this.#title}
					${this.#dirtyMark}
				</div>
				${this.#conditionsContainer}
				${this.#errorElement}
				<div class="mail-label-rule__footer">
					${this.#addConditionButton.render()}
					${this.#saveButton ? this.#saveButton.render() : ''}
					${this.#removeButton.render()}
				</div>
			</div>
		`;
			const conditions = options.rule ? options.rule.conditions : [null];
			for (const condition of conditions) {
				this.#rows.push(this.#createConditionRow(condition));
			}
			this.#renderConditions();
			this.#syncHeader();
		}
		getElement() {
			return this.#root;
		}
		getRuleId() {
			return this.#id;
		}
		getConditions() {
			return this.#rows.map(row => row.getCondition());
		}
		getConditionRows() {
			return [...this.#rows];
		}
		setPosition(position) {
			this.#position = position;
			this.#syncHeader();
			this.#applyTestIds();
		}
		isDirty() {
			return this.#isDirty && !this.isEmptyDraft();
		}
		isEmptyDraft() {
			return this.#id === 0 && this.#rows.every(row => row.isBlank());
		}
		markSaved(id, sent) {
			this.#id = id;
			this.#isDirty = !this.#holdsConditions(sent);
			this.#syncHeader();
			this.#applyTestIds();
		}
		setBusy(isBusy) {
			if (isBusy) {
				this.#heldFocus = this.#root.contains(document.activeElement);
			}
			this.#saveButton?.setState(isBusy ? ui_buttons.ButtonState.WAITING : null);
			this.#saveButton?.setDisabled(isBusy);
			this.#removeButton.setDisabled(isBusy);
			if (!isBusy && this.#heldFocus && !this.#root.contains(document.activeElement)) {
				this.#saveButton?.getContainer().focus();
			}
		}
		setError(message) {
			this.#errorElement.textContent = message;
			main_core.Dom.toggleClass(this.#root, '--error', message !== '');
		}
		clearError() {
			this.setError('');
			this.#rows.forEach(row => row.clearError());
		}
		getRemoveButtonNode() {
			return this.#removeButton.getContainer();
		}
		validate() {
			if (this.#rows.length === 0) {
				this.setError(main_core.Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_ERROR_EMPTY') ?? '');
				this.#addConditionButton.getContainer().focus();
				return false;
			}
			const empty = this.#rows.find(row => row.getCondition().value === '');
			if (empty) {
				empty.setError(main_core.Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_CONDITION_ERROR_EMPTY') ?? '');
				empty.focusValue();
				return false;
			}
			return true;
		}
		destroy() {
			this.#rows.forEach(row => row.destroy());
			this.#rows = [];
			main_core.Dom.remove(this.#root);
		}
		#addCondition() {
			const row = this.#createConditionRow(null);
			this.#rows.push(row);
			this.#renderConditions();
			this.#markDirty();
			row.focus();
			ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_CONDITION_ADDED') ?? '');
		}
		#createConditionRow(condition) {
			return new ConditionRow({
				types: this.#types,
				condition,
				ruleKey: this.#testKey(),
				position: this.#rows.length,
				onChange: () => this.#markDirty(),
				onEnter: this.#focusNextCondition,
				onRemove: this.#handleConditionRemove
			});
		}
		#focusNextCondition = row => {
			const index = this.#rows.indexOf(row);
			if (index === -1) {
				return;
			}
			const next = this.#rows[index + 1];
			if (next) {
				next.focusValue();
				return;
			}
			this.#addCondition();
		};
		#handleConditionRemove = row => {
			const index = this.#rows.indexOf(row);
			if (index === -1) {
				return;
			}
			if (this.#rows.length === 1) {
				row.clearValue();
				row.focusValue();
				ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_CONDITION_CLEARED') ?? '');
				return;
			}
			const title = row.getTypeTitle();
			this.#rows.splice(index, 1);
			row.destroy();
			this.#renderConditions();
			this.#markDirty();
			this.#focusAfterConditionRemoval(index);
			ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_CONDITION_REMOVED', {
				'#TYPE#': title
			}) ?? '');
		};
		#focusAfterConditionRemoval(index) {
			const neighbour = this.#rows[index] ?? this.#rows[index - 1] ?? null;
			if (neighbour) {
				neighbour.getRemoveButtonNode().focus();
				return;
			}
			this.#addConditionButton.getContainer().focus();
		}
		#renderConditions() {
			main_core.Dom.clean(this.#conditionsContainer);
			this.#rows.forEach((row, index) => {
				if (index > 0) {
					main_core.Dom.append(this.#renderSeparator(), this.#conditionsContainer);
				}
				main_core.Dom.append(row.getElement(), this.#conditionsContainer);
			});
			this.#syncRemoveMode();
			this.#applyTestIds();
		}
		#syncRemoveMode() {
			const isClear = this.#rows.length === 1;
			this.#rows.forEach(row => row.setRemoveMode(isClear));
		}
		#renderSeparator() {
			return main_core.Tag.render`
			<div class="mail-label-rule__separator" aria-hidden="true">
				${main_core.Text.encode(main_core.Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_AND') ?? '')}
			</div>
		`;
		}
		#holdsConditions(conditions) {
			const current = this.getConditions();
			return current.length === conditions.length && current.every((condition, index) => {
				return condition.type === conditions[index].type && condition.value === conditions[index].value;
			});
		}
		#markDirty() {
			this.#isDirty = true;
			this.#syncHeader();
		}
		#syncHeader() {
			this.#title.textContent = main_core.Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_TITLE', {
				'#NUMBER#': formatRuleNumber(this.#position + 1)
			}) ?? '';
			this.#dirtyMark.textContent = this.isDirty() && !this.#isDraft ? main_core.Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_UNSAVED') ?? '' : '';
		}
		#testKey() {
			return this.#id > 0 ? `id-${this.#id}` : String(this.#position);
		}
		#applyTestIds() {
			const key = this.#testKey();
			main_core.Dom.attr(this.#root, 'data-testid', `label-form-rule-${key}`);
			main_core.Dom.attr(this.#title, 'data-testid', `label-form-rule-${key}-title`);
			main_core.Dom.attr(this.#dirtyMark, 'data-testid', `label-form-rule-${key}-unsaved`);
			main_core.Dom.attr(this.#errorElement, 'data-testid', `label-form-rule-${key}-error`);
			main_core.Dom.attr(this.#removeButton.getContainer(), 'data-testid', `label-form-rule-${key}-remove`);
			if (this.#saveButton) {
				main_core.Dom.attr(this.#saveButton.getContainer(), 'data-testid', `label-form-rule-${key}-save`);
			}
			main_core.Dom.attr(this.#addConditionButton.getContainer(), 'data-testid', `label-form-rule-${key}-condition-add`);
			this.#rows.forEach((row, index) => row.setKey(key, index));
		}
	}

	const ERROR_ACCESS_DENIED = 'ACCESS_DENIED';
	const ERROR_CONDITION_UNKNOWN = 'RULE_CONDITION_UNKNOWN';
	const ERROR_CONDITION_INVALID = 'RULE_CONDITION_INVALID';
	class RuleList {
		#labelId;
		#isDraft;
		#types = [];
		#rows = [];
		#isLoading = false;
		#isLoadFailed = false;
		#retryHeldFocus = false;
		#onRulesLoaded = null;
		#root;
		#itemsContainer;
		#logicElement;
		#stateElement;
		#errorElement;
		#retryContainer;
		#footer;
		#addButton;
		#retryButton;
		constructor(options) {
			this.#labelId = options.labelId;
			this.#isDraft = options.labelId <= 0;
			this.#onRulesLoaded = main_core.Type.isFunction(options.onRulesLoaded) ? options.onRulesLoaded : null;
			this.#logicElement = main_core.Tag.render`<div class="mail-label-rule-list__logic"></div>`;
			this.#stateElement = main_core.Tag.render`
			<div class="mail-label-rule-list__state" data-testid="label-form-rules-state"></div>
		`;
			this.#itemsContainer = main_core.Tag.render`<div class="mail-label-rule-list__items"></div>`;
			this.#errorElement = main_core.Tag.render`
			<div class="mail-label-rule-list__error" role="alert" data-testid="label-form-rules-error"></div>
		`;
			this.#retryContainer = main_core.Tag.render`<div class="mail-label-rule-list__retry"></div>`;
			this.#addButton = new ui_buttons.Button({
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.OUTLINE,
				text: main_core.Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_ADD') ?? '',
				dataset: {
					testid: 'label-form-rules-add'
				}
			});
			this.#addButton.setDisabled(true);
			main_core.Event.bind(this.#addButton.getContainer(), 'click', () => this.#addRule());
			this.#retryButton = new ui_buttons.Button({
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.OUTLINE_ACCENT_1,
				text: main_core.Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULES_RETRY') ?? '',
				dataset: {
					testid: 'label-form-rules-retry'
				}
			});
			main_core.Event.bind(this.#retryButton.getContainer(), 'click', () => this.#load(true));
			this.#footer = main_core.Tag.render`
			<div class="mail-label-rule-list__footer">
				${this.#addButton.render()}
			</div>
		`;
			this.#root = main_core.Tag.render`
			<div class="mail-label-rule-list" data-testid="label-form-rules">
				<h3 class="mail-label-rule-list__title">
					${main_core.Text.encode(main_core.Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULES_TITLE') ?? '')}
				</h3>
				${this.#logicElement}
				${this.#stateElement}
				${this.#errorElement}
				${this.#retryContainer}
				${this.#itemsContainer}
			</div>
		`;
			main_core.Dom.append(this.#root, options.container);
			main_core.Dom.append(this.#footer, this.#root);
			this.#load();
		}
		getDraftRules() {
			return this.#sentRows().map(row => row.getConditions());
		}
		hasRules() {
			return this.#sentRows().length > 0;
		}
		resetDraftRules() {
			if (this.#hasSavedRules()) {
				return;
			}
			this.clearError();
			this.#rows.forEach(row => {
				row.destroy();
			});
			this.#rows = [];
			this.#ensureRow();
			this.#renderRows();
			this.#syncState();
		}
		validateDraftRules() {
			this.clearError();
			return this.#rows.every(row => {
				row.clearError();
				return row.isEmptyDraft() || row.validate();
			});
		}
		showServerError(response) {
			const index = response?.errors?.[0]?.customData?.ruleIndex;
			const row = main_core.Type.isNumber(index) ? this.#sentRows()[index] : undefined;
			if (!row) {
				return false;
			}
			this.#showError(row, response);
			return true;
		}
		hasUnsavedRules() {
			return this.#rows.some(row => row.isDirty());
		}
		#sentRows() {
			return this.#rows.filter(row => !row.isEmptyDraft());
		}
		#hasSavedRules() {
			return this.#rows.some(row => row.getRuleId() > 0);
		}
		setError(message) {
			if (this.#isLoadFailed) {
				return;
			}
			this.#setErrorText(message);
		}
		clearError() {
			this.setError('');
		}
		destroy() {
			this.#rows.forEach(row => row.destroy());
			this.#rows = [];
			main_core.Dom.remove(this.#root);
		}
		#load(isRetry = false) {
			if (this.#isLoading) {
				return;
			}
			this.#isLoading = true;
			this.#isLoadFailed = false;
			this.#setErrorText('');
			this.#retryHeldFocus = isRetry && this.#retryButton.getContainer().contains(document.activeElement);
			this.#retryButton.setState(isRetry ? ui_buttons.ButtonState.WAITING : null);
			this.#retryButton.setDisabled(isRetry);
			this.#stateElement.textContent = main_core.Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULES_LOADING') ?? '';
			if (isRetry) {
				ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULES_LOADING') ?? '');
			}
			const rulesRequest = this.#isDraft ? Promise.resolve([]) : mail_label_core.apiClient.rules(this.#labelId);
			Promise.all([mail_label_core.apiClient.ruleConditionTypes(), rulesRequest]).then(([types, rules]) => {
				this.#types = types;
				rules.forEach(rule => {
					this.#appendRow(rule);
				});
				this.#ensureRow();
				this.#showRetry(false);
				this.#onRulesLoaded?.(this.#hasSavedRules());
				if (isRetry) {
					ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULES_LOADED') ?? '');
				}
			}).catch(response => {
				this.#isLoadFailed = true;
				this.#setErrorText(this.#extractError(response));
				this.#showRetry(true);
			}).finally(() => {
				this.#isLoading = false;
				this.#retryButton.setState(null);
				this.#retryButton.setDisabled(false);
				this.#syncState();
				if (isRetry) {
					this.#focusAfterRetry();
				}
			});
		}
		#setErrorText(message) {
			this.#errorElement.textContent = message;
			main_core.Dom.toggleClass(this.#root, '--error', message !== '');
		}
		#showRetry(isVisible) {
			if (isVisible) {
				main_core.Dom.append(this.#retryButton.getContainer(), this.#retryContainer);
				return;
			}
			main_core.Dom.remove(this.#retryButton.getContainer());
		}
		#focusAfterRetry() {
			const active = document.activeElement;
			if (!this.#retryHeldFocus || active !== null && active !== document.body) {
				return;
			}
			const retry = this.#retryButton.getContainer();
			if (retry.isConnected) {
				retry.focus();
				return;
			}
			this.#addButton.getContainer().focus();
		}
		#ensureRow() {
			if (this.#rows.length === 0) {
				this.#appendRow(null);
			}
		}
		#addRule() {
			this.clearError();
			const row = this.#appendRow(null);
			this.#syncState();
			row.getConditionRows()[0]?.focus();
			ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_ADDED', {
				'#NUMBER#': formatRuleNumber(this.#rows.length)
			}) ?? '');
		}
		#appendRow(rule) {
			const row = new RuleRow({
				types: this.#types,
				rule,
				position: this.#rows.length,
				isDraft: this.#isDraft,
				onSave: this.#handleSave,
				onRemove: this.#handleRemove
			});
			this.#rows.push(row);
			this.#renderRows();
			return row;
		}
		#handleSave = row => {
			this.clearError();
			row.clearError();
			if (!row.validate()) {
				return;
			}
			row.setBusy(true);
			const sent = row.getConditions();
			mail_label_core.apiClient.saveRule(this.#labelId, sent, row.getRuleId()).then(rule => {
				row.markSaved(rule.id, sent);
				this.#onRulesLoaded?.(this.#hasSavedRules());
				ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_SAVED') ?? '');
			}).catch(response => {
				this.#showError(row, response);
			}).finally(() => {
				row.setBusy(false);
			});
		};
		#handleRemove = row => {
			this.clearError();
			row.clearError();
			const ruleId = row.getRuleId();
			if (ruleId === 0) {
				this.#dropRow(row);
				return;
			}
			row.setBusy(true);
			mail_label_core.apiClient.deleteRule(ruleId).then(() => {
				this.#dropRow(row);
			}).catch(response => {
				this.#showError(row, response);
				row.setBusy(false);
			});
		};
		#dropRow(row) {
			const index = this.#rows.indexOf(row);
			if (index === -1) {
				return;
			}
			this.#rows.splice(index, 1);
			row.destroy();
			this.#rows.forEach((rest, position) => rest.setPosition(position));
			const wasLast = this.#rows.length === 0;
			this.#ensureRow();
			this.#renderRows();
			if (wasLast) {
				this.#rows[0]?.getConditionRows()[0]?.focus();
			} else {
				this.#focusAfterRemoval(index);
			}
			this.#syncState();
			this.#onRulesLoaded?.(this.#hasSavedRules());
			ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_REMOVED') ?? '');
		}
		#focusAfterRemoval(index) {
			const neighbour = this.#rows[index] ?? this.#rows[index - 1] ?? null;
			if (neighbour) {
				neighbour.getRemoveButtonNode().focus();
				return;
			}
			this.#addButton.getContainer().focus();
		}
		#renderRows() {
			main_core.Dom.clean(this.#itemsContainer);
			this.#rows.forEach((row, index) => {
				main_core.Dom.append(row.getElement(), this.#itemsContainer);
			});
			this.#syncLogic();
		}
		#syncLogic() {
			const lines = [];
			if (this.#rows.length > 0) {
				const allLogic = main_core.Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULES_LOGIC_ALL') ?? '';
				const needsSeparator = this.#rows.length > 1 && !/[.!?…]$/u.test(allLogic);
				lines.push(needsSeparator ? `${allLogic}.` : allLogic);
			}
			if (this.#rows.length > 1) {
				lines.push(main_core.Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULES_LOGIC_ANY') ?? '');
			}
			this.#logicElement.textContent = lines.join(' ');
		}
		#syncState() {
			const hasTypes = this.#types.length > 0;
			this.#addButton.setDisabled(!hasTypes);
			this.#stateElement.textContent = '';
			this.#syncLogic();
		}
		#showError(row, response) {
			const message = this.#extractError(response);
			const code = response?.errors?.[0]?.code ?? '';
			if (code === ERROR_ACCESS_DENIED) {
				this.setError(message);
				return;
			}
			const suspect = this.#suspectCondition(row, code);
			if (suspect === null) {
				row.setError(message);
				return;
			}
			if (code === ERROR_CONDITION_UNKNOWN) {
				suspect.setTypeError(message);
				suspect.focus();
				return;
			}
			suspect.setError(message);
			suspect.focusValue();
		}
		#suspectCondition(row, code) {
			const rows = row.getConditionRows();
			if (code === ERROR_CONDITION_UNKNOWN) {
				return rows.find(condition => !this.#isKnownType(condition)) ?? null;
			}
			return code === ERROR_CONDITION_INVALID && rows.length === 1 ? rows[0] : null;
		}
		#isKnownType(condition) {
			const code = condition.getCondition().type;
			return this.#types.some(type => type.type === code);
		}
		#extractError(response) {
			return response?.errors?.[0]?.message || (main_core.Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULES_ERROR_GENERIC') ?? '');
		}
	}

	exports.ColorSelect = ColorSelect;
	exports.RuleList = RuleList;

})(this.BX.Mail.Label.FormControls = this.BX.Mail.Label.FormControls || {}, BX, BX.UI.Accessibility, BX.Main, BX.Mail.Label.Core, BX.UI, BX.UI.IconSet, window, BX.UI.System.Checkbox, BX.UI.System.Input, BX.UI.System);
//# sourceMappingURL=form-controls.bundle.js.map
