/* eslint-disable */
this.BX = this.BX || {};
this.BX.Bizproc = this.BX.Bizproc || {};
this.BX.Bizproc.Fields = this.BX.Bizproc.Fields || {};
(function (exports, ui_designTokens, ui_iconSet_outline, ui_forms, ui_system_tooltip, main_core, bizproc_fields) {
	'use strict';

	const BOX_CLASS = 'bizproc-fields-select';
	const LIST_CLASS = `${BOX_CLASS}__list`;
	const LIST_SELECTOR = `.${LIST_CLASS}`;
	const OPTION_INPUT_SELECTOR = `.${BOX_CLASS}__option`;
	const DROPDOWN_CLASS = 'bizproc-fields-select-dropdown';
	const DROPDOWN_SELECTOR = `.${DROPDOWN_CLASS}`;
	const DROPDOWN_TRIGGER_SELECTOR = `.${DROPDOWN_CLASS}__trigger`;
	const DROPDOWN_TEXT_SELECTOR = `.${DROPDOWN_CLASS}__text`;
	const FIELD_LABEL_SELECTOR = '[data-testid="bizproc-field-label"]';
	const OPERABLE_ATTRIBUTE = 'data-bizproc-field-operable';
	const CHIPS_CLASS = 'bizproc-fields-select-chips';
	const CHIPS_VALUES_SELECTOR = `.${CHIPS_CLASS}__values`;
	const CHIPS_CLEAR_SELECTOR = `.${CHIPS_CLASS}__clear`;
	const PLACEHOLDER_MODIFIER = '--placeholder';
	const OPTION_ENTITY_ID = 'bizproc-select-option';
	const OPTION_TAB_ID = 'recents';
	const SEARCH_TAB_ID = 'search';
	const OPTION_KEY = 'key';
	const ENTITY_SELECTOR_EXTENSION = 'ui.entity-selector';
	const ENTITY_SELECTOR_TIMEOUT = 20000;
	const loadEntitySelector = async () => {
		let timer = null;
		try {
			const loaded = await Promise.race([main_core.Runtime.loadExtension(ENTITY_SELECTOR_EXTENSION), new Promise((resolve, reject) => {
				timer = setTimeout(() => reject(new Error(`${ENTITY_SELECTOR_EXTENSION} was not loaded in ${ENTITY_SELECTOR_TIMEOUT} ms`)), ENTITY_SELECTOR_TIMEOUT);
			})]);
			if (!main_core.Type.isFunction(loaded?.Dialog) || !main_core.Type.isFunction(loaded?.TagSelector)) {
				throw new TypeError(`${ENTITY_SELECTOR_EXTENSION} is loaded but exports no Dialog or TagSelector`);
			}
			return loaded;
		} finally {
			if (!main_core.Type.isNull(timer)) {
				clearTimeout(timer);
			}
		}
	};
	class SelectField extends bizproc_fields.BaseField {
		#dialog = null;
		#dropdownKey = '';
		#tagSelector = null;
		#chipOptions = [];
		#chipsHost = null;
		#chipKeys = [];
		#suppressChipsChange = false;
		rendersGroup() {
			return !this.#showsDropdown();
		}
		rendersOwnMultiple() {
			return true;
		}
		supportsExpressionMode() {
			return true;
		}
		onValueModeChanged() {
			this.#applySubmitState();
		}
		setValueMode(mode) {
			super.setValueMode(mode);
			this.#applySubmitState();
		}
		#applySubmitState() {
			if (!this.#showsDropdown()) {
				const disabled = this.#optionsDisabled();
				this.#getInputs().forEach(input => input.toggleAttribute('disabled', disabled));
				return;
			}
			if (this.isMultiple()) {
				this.#applyChipsSubmitState();
				return;
			}
			this.#applyDropdownSubmitState();
		}
		release() {
			this.#dialog?.destroy();
			this.#dialog = null;
			this.#tagSelector?.unsubscribeAll();
			this.#tagSelector?.getDialog()?.destroy();
			this.#tagSelector = null;
			this.#chipOptions = [];
			this.#chipsHost = null;
			this.#chipKeys = [];
		}
		static #reportSelectorFailure(error) {
			console.error(`[bizproc.fields.select] ${ENTITY_SELECTOR_EXTENSION} is not available`, error);
		}
		namedNodeCarriesRequired() {
			return !(this.#showsDropdown() && this.isMultiple());
		}
		getGroupRequiredNodes(root) {
			return [...root.querySelectorAll(OPTION_INPUT_SELECTOR)];
		}
		resolveOptions() {
			const property = this.getProperty();
			const groups = property.Settings?.Groups;
			if (main_core.Type.isArrayFilled(groups)) {
				const result = [];
				groups.forEach(group => {
					if (!main_core.Type.isObjectLike(group) || main_core.Type.isArray(group)) {
						return;
					}
					const name = main_core.Type.isNil(group.name) ? '' : String(group.name);
					result.push(...SelectField.#normalizeOptions(group.items, name === '' ? undefined : name));
				});
				return result;
			}
			return SelectField.#normalizeOptions(property.Options);
		}
		static #normalizeOptions(options, group) {
			if (!main_core.Type.isObjectLike(options)) {
				return [];
			}
			const makeOption = (key, label) => main_core.Type.isUndefined(group) ? {
				key,
				label
			} : {
				key,
				label,
				group
			};
			if (main_core.Type.isArray(options)) {
				return options.filter(option => !main_core.Type.isNil(option) && !main_core.Type.isNil(option.value)).map(option => makeOption(String(option.value), String(option.name ?? option.value)));
			}
			return Object.entries(options).map(([key, label]) => makeOption(String(key), String(label)));
		}
		showEmptyOption() {
			const setting = this.getProperty().Settings?.ShowEmptyValue;
			if (main_core.Type.isNil(setting)) {
				return !this.isMultiple();
			}
			return SelectField.#toBool(setting);
		}
		static #toBool(value) {
			if (main_core.Type.isNil(value) || value === false || value === 0 || value === '' || value === '0' || value === 'false' || main_core.Type.isString(value) && value.toUpperCase() === 'N' || main_core.Type.isArray(value) && value.length === 0) {
				return false;
			}
			return Boolean(value);
		}
		render() {
			const root = super.render();
			this.#nameDropdownTrigger(root);
			return root;
		}
		#nameDropdownTrigger(root) {
			if (!this.#showsDropdown() || this.isMultiple()) {
				return;
			}
			const trigger = this.#getDropdownTrigger();
			if (main_core.Type.isNull(trigger)) {
				return;
			}
			const label = root.querySelector(FIELD_LABEL_SELECTOR);
			if (main_core.Type.isNull(label)) {
				main_core.Dom.attr(trigger, 'aria-label', this.accessibleName());
				return;
			}
			const labelId = `${this.getControlId()}-label`;
			main_core.Dom.attr(label, 'id', labelId);
			main_core.Dom.attr(trigger, 'aria-labelledby', labelId);
		}
		renderControl(value) {
			if (!this.#showsDropdown()) {
				return this.#renderListControl(value);
			}
			return this.isMultiple() ? this.#renderChipsControl(value) : this.#renderDropdownControl(value);
		}
		#renderListControl(value) {
			const readOnly = this.isReadOnly();
			const fieldName = this.getFieldName();
			const options = this.#optionsWithEmpty();
			const incoming = this.#splitIncomingValue(value);
			const expression = this.renderExpressionControl({
				value: incoming.expression,
				writeOver: true
			});
			const split = main_core.Type.isNull(expression) ? SelectField.#withoutCompanion(incoming) : incoming;
			const selected = new Set(split.selected);
			const list = main_core.Tag.render`
			<div
				class="${LIST_CLASS}"
				data-testid="${main_core.Text.encode(`bizproc-field-list-${fieldName}`)}"
			></div>
		`;
			let currentGroup;
			options.forEach((option, index) => {
				if (!main_core.Type.isUndefined(option.group) && option.group !== currentGroup) {
					const groupTitle = main_core.Tag.render`
					<div class="bizproc-fields-select__group-title">${main_core.Text.encode(option.group)}</div>
				`;
					main_core.Dom.append(groupTitle, list);
				}
				currentGroup = option.group;
				main_core.Dom.append(this.#renderOptionRow(option, index, selected.has(option.key)), list);
			});
			split.stale.forEach((key, index) => {
				main_core.Dom.append(this.#renderOptionRow({
					key,
					label: key
				}, options.length + index, true), list);
			});
			main_core.Event.bind(list, 'pointerover', this.#markTruncatedOption);
			main_core.Event.bind(list, 'focusin', this.#markTruncatedOption);
			if (!this.isMultiple()) {
				main_core.Event.bind(list, 'change', this.#dropStaleOptions);
			}
			if (options.length === 0 && split.stale.length === 0) {
				const emptyNode = main_core.Tag.render`
				<div
					class="bizproc-fields-select__empty"
					data-testid="${main_core.Text.encode(`bizproc-field-empty-${fieldName}`)}"
				>
					${main_core.Text.encode(main_core.Loc.getMessage('BIZPROC_FIELDS_SELECT_EMPTY') ?? '')}
				</div>
			`;
				main_core.Dom.append(emptyNode, list);
			}
			const box = main_core.Tag.render`
			<div class="${BOX_CLASS}${readOnly ? ` ${BOX_CLASS}--readonly` : ''}">
				${list}
			</div>
		`;
			if (!main_core.Type.isNull(expression)) {
				main_core.Dom.append(expression.node, box);
			}
			return {
				root: box,
				valueNode: box,
				namedNode: list,
				expressionNode: expression?.input
			};
		}
		#renderOptionRow(option, index, checked) {
			const multiple = this.isMultiple();
			const input = main_core.Tag.render`
			<input
				type="${multiple ? 'checkbox' : 'radio'}"
				class="ui-ctl-element bizproc-fields-select__option"
				name="${main_core.Text.encode(this.getControlName())}"
				value="${main_core.Text.encode(option.key)}"
				data-testid="${main_core.Text.encode(`bizproc-field-control-${this.getFieldName()}-${index}`)}"
			/>
		`;
			if (checked) {
				main_core.Dom.attr(input, 'checked', 'checked');
			}
			if (this.#optionsDisabled()) {
				input.disabled = true;
			}
			return main_core.Tag.render`
			<label class="ui-ctl ${multiple ? 'ui-ctl-checkbox' : 'ui-ctl-radio'}">
				${input}
				<div class="ui-ctl-label-text">${main_core.Text.encode(option.label)}</div>
			</label>
		`;
		}
		#markTruncatedOption = event => {
			const row = event.target.closest?.('.ui-ctl');
			const caption = row?.querySelector('.ui-ctl-label-text');
			if (main_core.Type.isNil(row) || main_core.Type.isNil(caption)) {
				return;
			}
			const tooltip = caption.scrollWidth > caption.clientWidth ? caption.textContent : null;
			[row, row.querySelector('input')].forEach(node => {
				if (node) {
					main_core.Dom.attr(node, 'data-ui-tooltip', tooltip);
				}
			});
		};
		#dropStaleOptions = () => {
			const known = new Set(this.#optionsWithEmpty().map(option => option.key));
			this.#getInputs().filter(input => !input.checked && !known.has(input.value)).forEach(input => main_core.Dom.remove(input.closest('label') ?? input));
		};
		getValue() {
			if (!this.#controlCarriesValue()) {
				return this.isMultiple() ? [] : '';
			}
			if (this.#showsDropdown()) {
				return this.isMultiple() ? this.#getChipsValue() : this.#getDropdownValue();
			}
			const checked = this.#getInputs().filter(input => input.checked).map(input => input.value);
			return this.isMultiple() ? checked : checked[0] ?? '';
		}
		setValue(value) {
			this.setValueState({
				value,
				expression: '',
				mode: bizproc_fields.ValueMode.Value
			});
		}
		applyValue(value) {
			const incoming = this.#splitIncomingValue(value);
			const split = this.getExpressionNodes().length > 0 ? incoming : SelectField.#withoutCompanion(incoming);
			if (!this.#showsDropdown()) {
				this.#applyListValue(split);
				return;
			}
			if (this.isMultiple()) {
				this.#applyChipsValue(split);
				return;
			}
			this.#applyDropdownValue(split);
		}
		setValueState(state) {
			const filledByCompanion = state.mode === bizproc_fields.ValueMode.Expression && bizproc_fields.isExpressionValue(state.expression);
			if (filledByCompanion && !this.offersExpressionMode()) {
				const value = this.isMultiple() ? [state.expression] : state.expression;
				super.setValueState({
					...state,
					value,
					expression: ''
				});
				return;
			}
			const {
				expression
			} = this.#splitIncomingValue(state.value);
			super.setValueState(expression === '' ? state : {
				...state,
				expression,
				mode: bizproc_fields.ValueMode.Expression
			});
		}
		#applyListValue(split) {
			const wanted = new Set([...split.selected, ...split.stale]);
			const inputs = this.#getInputs();
			for (const input of inputs) {
				input.checked = wanted.has(input.value);
			}
			const list = this.#getList();
			if (main_core.Type.isNull(list)) {
				return;
			}
			const rendered = new Set(inputs.map(input => input.value));
			split.stale.filter(key => !rendered.has(key)).forEach((key, index) => {
				main_core.Dom.append(this.#renderOptionRow({
					key,
					label: key
				}, inputs.length + index, true), list);
			});
			if (!this.isMultiple()) {
				this.#dropStaleOptions();
			}
		}
		#getList() {
			const [valueNode] = this.getValueNodes();
			return main_core.Type.isUndefined(valueNode) ? null : valueNode.querySelector(LIST_SELECTOR);
		}
		#getInputs() {
			const list = this.#getList();
			return main_core.Type.isNull(list) ? [] : [...list.querySelectorAll(OPTION_INPUT_SELECTOR)];
		}
		#controlCarriesValue() {
			return this.getValueMode() === bizproc_fields.ValueMode.Value;
		}
		#optionsDisabled() {
			return this.isReadOnly() || !this.#controlCarriesValue();
		}
		#splitIncomingValue(value) {
			const known = new Set(this.#optionsWithEmpty().map(option => option.key));
			if (main_core.Type.isNull(value)) {
				return {
					selected: this.#preselectedKeys(known),
					stale: [],
					expression: ''
				};
			}
			const selected = [];
			const stale = [];
			const expressions = [];
			this.#normalizeToKeys(value).forEach(key => {
				if (known.has(key)) {
					selected.push(key);
				} else if (bizproc_fields.isExpressionValue(key)) {
					expressions.push(key);
				} else if (key !== '') {
					stale.push(key);
				}
			});
			const carriedAlone = selected.length === 0 && stale.length === 0 && expressions.length === 1;
			return {
				selected,
				stale: carriedAlone ? stale : [...stale, ...expressions],
				expression: carriedAlone ? expressions[0] : ''
			};
		}
		static #withoutCompanion(split) {
			if (split.expression === '') {
				return split;
			}
			return {
				...split,
				stale: [...split.stale, split.expression],
				expression: ''
			};
		}
		#preselectedKeys(known) {
			const property = this.getProperty();
			return this.#normalizeToKeys(property.Default ?? null).filter(key => known.has(key));
		}
		#normalizeToKeys(value) {
			if (this.isMultiple()) {
				const list = main_core.Type.isArray(value) ? value : main_core.Type.isStringFilled(value) ? [value] : [];
				return list.map(item => String(item));
			}
			const single = main_core.Type.isArray(value) ? value[0] ?? '' : value ?? '';
			return [String(single)];
		}
		#showsDropdown() {
			return bizproc_fields.readSelectView(this.getProperty()) === bizproc_fields.SelectView.Dropdown;
		}
		#optionsWithEmpty() {
			const options = this.resolveOptions();
			return this.showEmptyOption() ? [{
				key: '',
				label: SelectField.#emptyOptionLabel()
			}, ...options] : options;
		}
		static #emptyOptionLabel() {
			return main_core.Loc.getMessage('BIZPROC_FIELDS_SELECT_NOT_SET') ?? '';
		}
		#renderDropdownControl(value) {
			const readOnly = this.isReadOnly();
			const fieldName = this.getFieldName();
			const options = this.#optionsWithEmpty();
			const incoming = this.#splitIncomingValue(value);
			const expression = this.renderExpressionControl({
				value: incoming.expression,
				writeOver: true
			});
			const split = main_core.Type.isNull(expression) ? SelectField.#withoutCompanion(incoming) : incoming;
			const stored = split.selected[0] ?? split.stale[0] ?? '';
			this.#dropdownKey = stored;
			const trigger = main_core.Tag.render`
			<button
				type="button"
				class="${DROPDOWN_CLASS}__trigger"
				role="combobox"
				aria-haspopup="dialog"
				aria-expanded="false"
				data-testid="${main_core.Text.encode(`bizproc-field-dropdown-toggle-${fieldName}`)}"
			>
				<span
					class="${DROPDOWN_CLASS}__text"
					data-testid="${main_core.Text.encode(`bizproc-field-dropdown-caption-${fieldName}`)}"
				></span>
				<div class="ui-icon-set --chevron-down-m" aria-hidden="true"></div>
			</button>
		`;
			const hidden = main_core.Tag.render`
			<input
				type="hidden"
				class="${DROPDOWN_CLASS}__value"
				name="${main_core.Text.encode(this.getControlName())}"
				value="${main_core.Text.encode(stored)}"
				data-testid="${main_core.Text.encode(`bizproc-field-control-${fieldName}`)}"
			/>
		`;
			hidden.disabled = !this.#controlCarriesValue();
			const dropdown = main_core.Tag.render`
			<div
				class="${DROPDOWN_CLASS}"
				data-testid="${main_core.Text.encode(`bizproc-field-dropdown-${fieldName}`)}"
			>
				${trigger}
				${hidden}
			</div>
		`;
			main_core.Dom.attr(trigger, OPERABLE_ATTRIBUTE, fieldName);
			SelectField.#showCaption(trigger, SelectField.#visibleText(options, stored), this.getPlaceholder());
			if (readOnly) {
				trigger.disabled = true;
			} else {
				main_core.Event.bind(trigger, 'click', () => {
					this.#toggleDialog(trigger).catch(SelectField.#reportSelectorFailure);
				});
			}
			const box = main_core.Tag.render`<div class="${BOX_CLASS}">${dropdown}</div>`;
			if (!main_core.Type.isNull(expression)) {
				main_core.Dom.append(expression.node, box);
			}
			return {
				root: box,
				valueNode: hidden,
				namedNode: trigger,
				expressionNode: expression?.input
			};
		}
		static #showCaption(trigger, caption, placeholder) {
			const text = trigger.querySelector(DROPDOWN_TEXT_SELECTOR);
			if (main_core.Type.isNull(text)) {
				return;
			}
			text.textContent = caption === '' ? placeholder : caption;
			main_core.Dom.attr(text, 'title', caption === '' ? null : caption);
			if (caption === '') {
				main_core.Dom.addClass(text, PLACEHOLDER_MODIFIER);
				return;
			}
			main_core.Dom.removeClass(text, PLACEHOLDER_MODIFIER);
		}
		async #toggleDialog(trigger) {
			const open = this.#dialog;
			if (!main_core.Type.isNull(open) && open.isOpen()) {
				open.hide();
				SelectField.#announceDialogClosed(trigger);
				return;
			}
			const dialog = await this.#getDialog(trigger);
			if (main_core.Type.isNull(dialog)) {
				return;
			}
			this.#syncDialogSelection(dialog);
			dialog.show();
			main_core.Dom.attr(trigger, 'aria-expanded', 'true');
			main_core.Dom.attr(trigger, 'aria-controls', dialog.getPopup().getId());
		}
		static #announceDialogClosed(trigger) {
			main_core.Dom.attr(trigger, 'aria-expanded', 'false');
			main_core.Dom.attr(trigger, 'aria-controls', null);
		}
		async #getDialog(trigger) {
			const dialog = this.#dialog;
			if (!main_core.Type.isNull(dialog)) {
				return dialog;
			}
			const {
				Dialog: DialogClass
			} = await loadEntitySelector();
			if (trigger !== this.#getDropdownTrigger()) {
				return null;
			}
			const raced = this.#dialog;
			if (!main_core.Type.isNull(raced)) {
				return raced;
			}
			const built = new DialogClass(this.#buildDialogOptions(trigger));
			this.#dialog = built;
			return built;
		}
		#buildDialogOptions(trigger) {
			return {
				targetNode: trigger,
				multiple: false,
				dropdownMode: true,
				enableSearch: true,
				showAvatars: false,
				entities: [SelectField.#optionEntity()],
				items: this.#buildDialogItems(),
				searchTabOptions: SelectField.#searchTabOptions(),
				events: {
					'Item:onSelect': event => {
						this.#pickDropdownItem(event.getData().item);
					},
					onHide: () => {
						SelectField.#announceDialogClosed(trigger);
					}
				}
			};
		}
		static #optionEntity() {
			return {
				id: OPTION_ENTITY_ID,
				dynamicLoad: false,
				dynamicSearch: false,
				fillRecentItems: false
			};
		}
		static #searchTabOptions() {
			return {
				id: SEARCH_TAB_ID,
				stubOptions: {
					title: main_core.Loc.getMessage('BIZPROC_FIELDS_SELECT_SEARCH_EMPTY_TITLE') ?? '',
					subtitle: main_core.Loc.getMessage('BIZPROC_FIELDS_SELECT_SEARCH_EMPTY_SUBTITLE') ?? ''
				}
			};
		}
		#buildDialogItems() {
			const hidden = this.#getDropdownValueInput();
			const current = main_core.Type.isNull(hidden) ? '' : hidden.value;
			return this.#optionsWithEmpty().map((option, index) => ({
				id: index,
				entityId: OPTION_ENTITY_ID,
				title: option.label,
				tabs: OPTION_TAB_ID,
				selected: option.key === current,
				deselectable: false,
				customData: {
					[OPTION_KEY]: option.key
				}
			}));
		}
		#syncDialogSelection(dialog) {
			const hidden = this.#getDropdownValueInput();
			const current = main_core.Type.isNull(hidden) ? '' : hidden.value;
			const index = this.#optionsWithEmpty().findIndex(option => option.key === current);
			const item = index < 0 ? null : dialog.getItem([OPTION_ENTITY_ID, index]);
			if (main_core.Type.isNull(item)) {
				dialog.deselectAll();
				return;
			}
			item.select({
				emitEvents: false
			});
		}
		#pickDropdownItem(item) {
			const trigger = this.#getDropdownTrigger();
			const hidden = this.#getDropdownValueInput();
			if (main_core.Type.isNull(trigger) || main_core.Type.isNull(hidden)) {
				return;
			}
			const key = String(item.getCustomData().get(OPTION_KEY) ?? '');
			this.#dropdownKey = key;
			hidden.value = key;
			SelectField.#showCaption(trigger, SelectField.#visibleText(this.#optionsWithEmpty(), key), this.getPlaceholder());
			this.checkExpressionCarrier();
			hidden.dispatchEvent(new globalThis.Event('change', {
				bubbles: true
			}));
		}
		#getDropdownValue() {
			const hidden = this.#getDropdownValueInput();
			return main_core.Type.isNull(hidden) ? '' : hidden.value;
		}
		#applyDropdownValue(split) {
			const trigger = this.#getDropdownTrigger();
			const hidden = this.#getDropdownValueInput();
			if (main_core.Type.isNull(trigger) || main_core.Type.isNull(hidden)) {
				return;
			}
			const key = split.selected[0] ?? split.stale[0] ?? '';
			this.#dropdownKey = key;
			hidden.value = key;
			SelectField.#showCaption(trigger, SelectField.#visibleText(this.#optionsWithEmpty(), key), this.getPlaceholder());
		}
		#applyDropdownSubmitState() {
			const hidden = this.#getDropdownValueInput();
			if (main_core.Type.isNull(hidden)) {
				return;
			}
			hidden.value = this.#dropdownKey;
			hidden.disabled = !this.#controlCarriesValue();
		}
		#getDropdownValueInput() {
			const [valueNode] = this.getValueNodes();
			return main_core.Type.isUndefined(valueNode) ? null : valueNode;
		}
		#getDropdownTrigger() {
			const hidden = this.#getDropdownValueInput();
			const root = main_core.Type.isNull(hidden) ? null : hidden.closest(DROPDOWN_SELECTOR);
			return main_core.Type.isNull(root) ? null : root.querySelector(DROPDOWN_TRIGGER_SELECTOR);
		}
		static #visibleText(options, key) {
			const option = options.find(item => item.key === key);
			return main_core.Type.isUndefined(option) ? key : option.label;
		}
		#renderChipsControl(value) {
			const readOnly = this.isReadOnly();
			const incoming = this.#splitIncomingValue(value);
			const expression = this.renderExpressionControl({
				value: incoming.expression,
				writeOver: true
			});
			const split = main_core.Type.isNull(expression) ? SelectField.#withoutCompanion(incoming) : incoming;
			this.#chipOptions = [...this.#optionsWithEmpty(), ...split.stale.map(key => ({
				key,
				label: key
			}))];
			const fieldName = this.getFieldName();
			const host = main_core.Tag.render`<div class="${CHIPS_CLASS}__selector"></div>`;
			const values = main_core.Tag.render`
			<fieldset
				class="${CHIPS_CLASS}__values"
				data-testid="${main_core.Text.encode(`bizproc-field-chips-values-${fieldName}`)}"
			></fieldset>
		`;
			const chips = main_core.Tag.render`
			<div
				class="${CHIPS_CLASS}${readOnly ? ` ${CHIPS_CLASS}--readonly` : ''}"
				data-testid="${main_core.Text.encode(`bizproc-field-chips-${fieldName}`)}"
			>
				${host}
				${values}
			</div>
		`;
			if (!readOnly) {
				main_core.Dom.insertBefore(this.#renderClearButton(), values);
			}
			this.#chipsHost = host;
			this.#chipKeys = SelectField.#chipKeysOf(this.#chipOptions, split);
			this.#applyChipsAccessibility(chips);
			this.#writeChipsValue(values);
			this.#applyChipsSubmitState(values);
			this.#mountChips(host).catch(SelectField.#reportSelectorFailure);
			const box = main_core.Tag.render`<div class="${BOX_CLASS}">${chips}</div>`;
			if (!main_core.Type.isNull(expression)) {
				main_core.Dom.append(expression.node, box);
			}
			return {
				root: box,
				valueNode: box,
				namedNode: chips,
				expressionNode: expression?.input
			};
		}
		async #mountChips(host) {
			const {
				TagSelector: TagSelectorClass
			} = await loadEntitySelector();
			if (host !== this.#chipsHost) {
				return;
			}
			const selector = new TagSelectorClass(this.#buildTagSelectorOptions(host, new Set(this.#chipKeys)));
			this.#tagSelector = selector;
			selector.renderTo(host);
			main_core.Dom.attr(selector.getAddButtonLink(), OPERABLE_ATTRIBUTE, this.getFieldName());
			if (this.isReadOnly()) {
				selector.setReadonly(true);
				selector.hideAddButton();
			}
			this.#writeChipsValue();
		}
		static #chipKeysOf(options, split) {
			const wanted = new Set([...split.selected, ...split.stale]);
			return options.filter(option => wanted.has(option.key)).map(option => option.key);
		}
		#applyChipsAccessibility(chips) {
			main_core.Dom.attr(chips, 'role', 'group');
			main_core.Dom.attr(chips, 'aria-label', this.#namedNodeAccessibleName());
			if (this.isReadOnly()) {
				main_core.Dom.attr(chips, 'aria-disabled', 'true');
			}
		}
		#namedNodeAccessibleName() {
			const name = this.accessibleName();
			if (!this.isRequired()) {
				return name;
			}
			const required = main_core.Loc.getMessage('BIZPROC_FIELDS_SELECT_REQUIRED_LABEL', {
				'#NAME#': name
			});
			return main_core.Type.isStringFilled(required) ? required : name;
		}
		#buildTagSelectorOptions(host, selected) {
			return {
				multiple: true,
				showAddButton: true,
				events: {
					onTagAdd: this.#handleChipsChange,
					onTagRemove: this.#handleChipsChange
				},
				dialogOptions: {
					targetNode: host,
					multiple: true,
					dropdownMode: true,
					showAvatars: false,
					entities: [SelectField.#optionEntity()],
					items: this.#chipOptions.map((option, index) => SelectField.#buildChipItem(option, index, selected.has(option.key))),
					searchTabOptions: SelectField.#searchTabOptions()
				}
			};
		}
		static #buildChipItem(option, index, selected) {
			return {
				id: index,
				entityId: OPTION_ENTITY_ID,
				title: option.label,
				tabs: OPTION_TAB_ID,
				selected
			};
		}
		#getChipsValue() {
			const selector = this.#tagSelector;
			if (main_core.Type.isNull(selector)) {
				return [...this.#chipKeys];
			}
			const picked = new Set(selector.getTags().map(tag => Number(tag.getId())));
			return this.#chipOptions.filter((_option, index) => picked.has(index)).map(option => option.key);
		}
		#writeChipsValue(container) {
			const values = container ?? this.#getChipsValuesNode();
			if (main_core.Type.isNull(values)) {
				return;
			}
			const keys = this.#getChipsValue();
			main_core.Dom.clean(values);
			keys.forEach((key, index) => {
				main_core.Dom.append(this.#renderChipsValueNode(key, index), values);
			});
			SelectField.#toggleClearButton(values, keys.length > 0 && !main_core.Type.isNull(this.#tagSelector));
		}
		#applyChipsSubmitState(container) {
			const values = container ?? this.#getChipsValuesNode();
			if (main_core.Type.isNull(values)) {
				return;
			}
			values.toggleAttribute('disabled', !this.#controlCarriesValue());
		}
		#renderChipsValueNode(key, index) {
			return main_core.Tag.render`
			<input
				type="hidden"
				class="${CHIPS_CLASS}__value"
				name="${main_core.Text.encode(this.getControlName())}"
				value="${main_core.Text.encode(key)}"
				data-testid="${main_core.Text.encode(`bizproc-field-control-${this.getFieldName()}-${index}`)}"
			/>
		`;
		}
		#getChipsValuesNode() {
			const [valueNode] = this.getValueNodes();
			return main_core.Type.isUndefined(valueNode) ? null : valueNode.querySelector(CHIPS_VALUES_SELECTOR);
		}
		#renderClearButton() {
			const button = main_core.Tag.render`
			<button
				type="button"
				class="${CHIPS_CLASS}__clear"
				hidden
				aria-label="${main_core.Text.encode(this.#clearButtonLabel())}"
				data-testid="${main_core.Text.encode(`bizproc-field-clear-${this.getFieldName()}`)}"
			>${main_core.Text.encode(main_core.Loc.getMessage('BIZPROC_FIELDS_SELECT_CLEAR_ALL') ?? '')}</button>
		`;
			main_core.Event.bind(button, 'click', this.#clearChips);
			return button;
		}
		#clearButtonLabel() {
			const label = main_core.Loc.getMessage('BIZPROC_FIELDS_SELECT_CLEAR_ALL_LABEL', {
				'#NAME#': this.accessibleName()
			});
			return main_core.Type.isStringFilled(label) ? label : main_core.Loc.getMessage('BIZPROC_FIELDS_SELECT_CLEAR_ALL') ?? '';
		}
		static #toggleClearButton(values, shown) {
			const button = values.parentElement?.querySelector(CHIPS_CLEAR_SELECTOR) ?? null;
			if (!main_core.Type.isNull(button)) {
				button.hidden = !shown;
			}
		}
		#clearChips = () => {
			const selector = this.#tagSelector;
			if (main_core.Type.isNull(selector)) {
				return;
			}
			this.#suppressChipsChange = true;
			try {
				selector.removeTags();
			} finally {
				this.#suppressChipsChange = false;
			}
			this.#writeChipsValue();
			this.emitChange();
		};
		#handleChipsChange = () => {
			if (this.#suppressChipsChange) {
				return;
			}
			this.#writeChipsValue();
			this.emitChange();
		};
		#applyChipsValue(split) {
			const selector = this.#tagSelector;
			const dialog = selector?.getDialog() ?? null;
			if (main_core.Type.isNull(dialog)) {
				this.#adoptChipKeys(split);
				return;
			}
			const wanted = new Set([...split.selected, ...split.stale]);
			this.#suppressChipsChange = true;
			try {
				this.#chipOptions.forEach((option, index) => {
					const item = dialog.getItem([OPTION_ENTITY_ID, index]);
					if (main_core.Type.isNull(item)) {
						return;
					}
					if (wanted.has(option.key)) {
						item.select({
							emitEvents: false,
							animate: false
						});
						return;
					}
					item.deselect({
						emitEvents: false,
						animate: false
					});
				});
				split.stale.filter(key => !this.#chipOptions.some(option => option.key === key)).forEach(key => {
					const option = {
						key,
						label: key
					};
					const index = this.#chipOptions.length;
					this.#chipOptions.push(option);
					dialog.addItem(SelectField.#buildChipItem(option, index, true));
				});
			} finally {
				this.#suppressChipsChange = false;
			}
			this.#writeChipsValue();
		}
		#adoptChipKeys(split) {
			if (main_core.Type.isNull(this.#chipsHost)) {
				return;
			}
			split.stale.filter(key => !this.#chipOptions.some(option => option.key === key)).forEach(key => {
				this.#chipOptions.push({
					key,
					label: key
				});
			});
			this.#chipKeys = SelectField.#chipKeysOf(this.#chipOptions, split);
			this.#writeChipsValue();
		}
	}
	bizproc_fields.FieldRegistry.register('select', SelectField);

	exports.SelectField = SelectField;

})(this.BX.Bizproc.Fields.Select = this.BX.Bizproc.Fields.Select || {}, window, window, BX, BX.UI.System.Tooltip, BX, BX.Bizproc.Fields);
//# sourceMappingURL=select.bundle.js.map
