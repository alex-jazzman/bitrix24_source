/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, ui_a11y, ui_system_alert, ui_system_alert_vue, ui_system_dialog, ui_vue3, ui_vue3_pinia, biconnector_dialogA11y, main_loader, ui_entitySelector, ui_system_radiobutton_vue, ui_system_radiobutton, ui_vue3_components_button, ui_dialogs_messagebox, ui_notification, main_core_events) {
	'use strict';

	const INT = /^(-?)(\d+)$/;
	const INT64_MAX = '9223372036854775807';
	const INT64_MIN_ABS = '9223372036854775808';
	const DOUBLE = /^-?\d+(\.\d+)?$/;
	const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
	const DATETIME = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/;
	function isInt64(value, isPositive) {
		const match = INT.exec(value);
		if (match === null || isPositive && match[1] === '-') {
			return false;
		}
		const digits = match[2].replace(/^0+(?=\d)/, '');
		if (isPositive && digits === '0') {
			return false;
		}
		const limit = match[1] === '-' ? INT64_MIN_ABS : INT64_MAX;
		return digits.length < limit.length || digits.length === limit.length && digits <= limit;
	}
	function isCalendarDate(year, month, day) {
		const date = new Date(0);
		date.setUTCFullYear(Number(year), Number(month) - 1, Number(day));
		return date.getUTCFullYear() === Number(year) && date.getUTCMonth() === Number(month) - 1 && date.getUTCDate() === Number(day);
	}
	function isDate(value) {
		const match = DATE.exec(value);
		return match !== null && isCalendarDate(match[1], match[2], match[3]);
	}
	function isDateTime(value) {
		const match = DATETIME.exec(value);
		return match !== null && isCalendarDate(match[1], match[2], match[3]) && Number(match[4]) < 24 && Number(match[5]) < 60 && Number(match[6]) < 60;
	}
	const TRIMMED_TYPES = new Set(['int', 'double', 'date', 'datetime']);
	function normalizeConstant(value, field) {
		const isTrimmed = field.kind === 'employee' || field.kind === 'department' || TRIMMED_TYPES.has(field.type);
		return isTrimmed ? value.trim() : value;
	}
	function constantCanon(value, field) {
		return field.type === 'string' && field.kind === '' ? value.toLowerCase() : value;
	}
	function normalizeValues(values, field) {
		if (field === null) {
			return values;
		}
		return values.map(value => {
			if (value.type !== 'constant') {
				return value;
			}
			const normalized = normalizeConstant(value.value, field);
			return normalized === value.value ? value : {
				...value,
				value: normalized
			};
		});
	}
	function isConstantValid(value, field) {
		if (field.kind === 'employee' || field.kind === 'department') {
			return isInt64(value, true);
		}
		switch (field.type) {
			case 'int':
				return isInt64(value, false);
			case 'double':
				return DOUBLE.test(value);
			case 'date':
				return isDate(value);
			case 'datetime':
				return isDateTime(value);
			default:
				return value.trim() !== '';
		}
	}
	function validateDraft(draft, field) {
		const errors = {};
		if (draft.tableCode === '') {
			errors.tableCode = {
				code: 'required'
			};
		}
		if (draft.fieldCode === '') {
			errors.fieldCode = {
				code: 'required'
			};
		}
		if (draft.operator === '') {
			errors.operator = {
				code: 'required'
			};
		}
		if (draft.values.length === 0) {
			errors.values = {
				code: 'required'
			};
			return errors;
		}
		const invalidIndex = field === null ? -1 : draft.values.findIndex(value => {
			return value.type === 'constant' && !isConstantValid(value.value, field);
		});
		if (invalidIndex >= 0) {
			errors.values = {
				code: 'invalid',
				index: invalidIndex
			};
		} else if (draft.operator === 'equal' && draft.values.length > 1) {
			errors.values = {
				code: 'equal_many'
			};
		} else if (draft.isUsed === true && draft.operator === 'in' && draft.values.length < 2) {
			errors.values = {
				code: 'in_few'
			};
		}
		return errors;
	}
	function isDraftComplete(draft) {
		return draft.tableCode !== '' && draft.fieldCode !== '' && draft.operator !== '' && draft.values.length > 0;
	}

	const VALUES_TOKEN_ENTITY_ID = 'biconnector-row-rules-token';
	const VALUES_TOKEN_TAB_ID = 'biconnector-row-rules-tokens';
	const VALUES_CONSTANT_ENTITY_ID = 'biconnector-row-rules-constant';
	const VALUES_USER_ENTITY_ID = 'user';
	const VALUES_STRUCTURE_NODE_ENTITY_ID = 'structure-node';
	const INVALID_TAG_CLASS = '--invalid';
	const TAG_CONTENT_SELECTOR = '.ui-tag-selector-tag-content';
	const INVALID_PHRASES = {
		int: 'BICONNECTOR_ROW_RULES_VALUES_ERROR_INT',
		double: 'BICONNECTOR_ROW_RULES_VALUES_ERROR_DOUBLE',
		date: 'BICONNECTOR_ROW_RULES_VALUES_ERROR_DATE',
		datetime: 'BICONNECTOR_ROW_RULES_VALUES_ERROR_DATETIME',
		string: 'BICONNECTOR_ROW_RULES_VALUES_ERROR_STRING'
	};
	const KIND_ENTITIES = {
		employee: {
			id: VALUES_USER_ENTITY_ID,
			options: {
				inviteEmployeeLink: false,
				intranetUsersOnly: true
			}
		},
		department: {
			id: VALUES_STRUCTURE_NODE_ENTITY_ID,
			options: {
				selectMode: 'departmentsOnly',
				allowSelectRootDepartment: true
			}
		}
	};
	function constantEntityOf(field) {
		return KIND_ENTITIES[field.kind]?.id ?? VALUES_CONSTANT_ENTITY_ID;
	}
	function valueKey(value) {
		return value.type === 'token' ? `token:${value.code}` : `constant:${value.value}`;
	}
	function tagToValue(tag) {
		const id = String(tag.getId());
		const title = tag.getTitle() || id;
		return tag.getEntityId() === VALUES_TOKEN_ENTITY_ID ? {
			type: 'token',
			code: id,
			title
		} : {
			type: 'constant',
			value: id,
			title
		};
	}
	function constantTagId(value, entityId) {
		if (entityId !== VALUES_CONSTANT_ENTITY_ID && /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value))) {
			return Number(value);
		}
		return value;
	}
	const ValuesField = {
		name: 'BIConnectorRowRulesValuesField',
		props: {
			field: {
				type: Object,
				default: null
			},
			values: {
				type: Array,
				required: true
			},
			error: {
				type: Object,
				default: null
			},
			disabled: {
				type: Boolean,
				default: false
			}
		},
		emits: ['update:values'],
		data() {
			return {
				selector: null,
				inputError: ''
			};
		},
		computed: {
			idPrefix() {
				return `biconnector-row-rules-values-${this.$.uid}`;
			},
			labelId() {
				return `${this.idPrefix}-label`;
			},
			errorId() {
				return `${this.idPrefix}-error`;
			},
			isManual() {
				const field = this.field;
				return field !== null && KIND_ENTITIES[field.kind] === undefined;
			},
			errorText() {
				if (this.inputError !== '') {
					return this.inputError;
				}
				const error = this.error;
				if (error === null) {
					return '';
				}
				switch (error.code) {
					case 'required':
						return this.getMessage('BICONNECTOR_ROW_RULES_VALUES_ERROR_REQUIRED');
					case 'equal_many':
						return this.getMessage('BICONNECTOR_ROW_RULES_VALUES_ERROR_EQUAL_MANY');
					case 'in_few':
						return this.getMessage('BICONNECTOR_ROW_RULES_VALUES_ERROR_IN_USE_FEW');
					case 'invalid':
						return this.invalidMessage();
					default:
						return error.message ?? '';
				}
			},
			invalidIndex() {
				const error = this.error;
				return this.inputError === '' && error !== null && error.index !== undefined ? error.index : null;
			}
		},
		watch: {
			field(next, previous) {
				if (next?.code !== previous?.code || next?.kind !== previous?.kind || next?.type !== previous?.type) {
					this.inputError = '';
					this.renderSelector();
				}
			},
			values(values) {
				if (!this.isSameValues(values)) {
					this.renderSelector();
				}
			},
			disabled(disabled) {
				if (disabled) {
					this.selector?.lock();
				} else if (this.field !== null) {
					this.selector?.unlock();
				}
			},
			errorText() {
				this.applyA11y();
			},
			invalidIndex() {
				this.applyA11y();
			}
		},
		mounted() {
			this.renderSelector();
		},
		beforeUnmount() {
			this.selector?.getDialog()?.destroy();
		},
		methods: {
			getMessage(code) {
				return main_core.Loc.getMessage(code) ?? '';
			},
			invalidMessage() {
				const field = this.field;
				if (field === null) {
					return this.getMessage('BICONNECTOR_ROW_RULES_VALUES_ERROR_STRING');
				}
				if (field.kind === 'employee' || field.kind === 'department') {
					return this.getMessage('BICONNECTOR_ROW_RULES_VALUES_ERROR_ID');
				}
				return this.getMessage(INVALID_PHRASES[field.type] ?? INVALID_PHRASES.string);
			},
			renderSelector() {
				const field = this.field;
				this.selector?.getDialog()?.destroy();
				const options = {
					multiple: true,
					items: field === null ? [] : this.values.map(value => this.toTagOptions(value, field)),
					addButtonCaption: this.getMessage('BICONNECTOR_ROW_RULES_VALUES_ADD'),
					addButtonCaptionMore: this.getMessage('BICONNECTOR_ROW_RULES_VALUES_ADD_MORE'),
					events: {
						onTagAdd: () => this.reportValues(),
						onTagRemove: () => this.reportValues(),
						onEnter: () => this.addTypedValue(),
						onInput: () => {
							this.inputError = '';
						}
					}
				};
				if (field !== null && this.isManual) {
					options.showTextBox = true;
					options.textBoxAutoHide = false;
					options.placeholder = this.getMessage('BICONNECTOR_ROW_RULES_VALUES_PLACEHOLDER');
					options.showAddButton = field.tokens.length > 0;
				}
				const dialogOptions = field === null ? null : this.buildDialogOptions(field);
				if (dialogOptions !== null) {
					options.dialogOptions = dialogOptions;
				}
				const selector = new ui_entitySelector.TagSelector(options);
				if (field === null || this.disabled) {
					selector.lock();
				}
				const container = this.$refs.selector;
				main_core.Dom.clean(container);
				selector.renderTo(container);
				this.selector = ui_vue3.markRaw(selector);
				this.applyA11y();
			},
			buildDialogOptions(field) {
				const kindEntity = KIND_ENTITIES[field.kind];
				const hasTokens = field.tokens.length > 0;
				if (!hasTokens && kindEntity === undefined) {
					return null;
				}
				const entities = [];
				if (hasTokens) {
					entities.push({
						id: VALUES_TOKEN_ENTITY_ID,
						dynamicLoad: false,
						dynamicSearch: false
					});
				}
				if (kindEntity !== undefined) {
					entities.push({
						...kindEntity,
						options: {
							...kindEntity.options
						}
					});
				}
				return {
					id: `${this.idPrefix}-dialog`,
					context: 'BICONNECTOR_ROW_RULES_VALUES',
					dropdownMode: true,
					enableSearch: true,
					width: 400,
					height: 300,
					tabs: hasTokens ? [{
						id: VALUES_TOKEN_TAB_ID,
						title: this.getMessage('BICONNECTOR_ROW_RULES_VALUES_TOKENS_TAB')
					}] : [],
					items: field.tokens.map(token => ({
						id: token.code,
						entityId: VALUES_TOKEN_ENTITY_ID,
						tabs: VALUES_TOKEN_TAB_ID,
						title: token.title || token.code
					})),
					entities
				};
			},
			toTagOptions(value, field) {
				if (value.type === 'token') {
					const token = field.tokens.find(item => item.code === value.code);
					return {
						id: value.code,
						entityId: VALUES_TOKEN_ENTITY_ID,
						title: token?.title || value.title || value.code
					};
				}
				const entityId = constantEntityOf(field);
				return {
					id: constantTagId(value.value, entityId),
					entityId,
					title: value.title || value.value
				};
			},
			currentValues() {
				return (this.selector?.getTags() ?? []).map(tag => tagToValue(tag));
			},
			isSameValues(values) {
				const current = this.currentValues().map(valueKey);
				return current.length === values.length && values.every((value, index) => valueKey(value) === current[index]);
			},
			reportValues() {
				if (!this.isSameValues(this.values)) {
					this.$emit('update:values', this.currentValues());
				}
				this.$nextTick(() => this.applyA11y());
			},
			addTypedValue() {
				const field = this.field;
				const selector = this.selector;
				if (field === null || selector === null || !this.isManual) {
					return;
				}
				const typed = selector.getTextBoxValue();
				if (typed.trim() === '') {
					return;
				}
				const value = normalizeConstant(typed, field);
				if (!isConstantValid(value, field)) {
					this.inputError = this.invalidMessage();
					ui_a11y.LiveAnnouncer.announce(this.inputError, 'assertive');
					return;
				}
				this.inputError = '';
				selector.clearTextBox();
				const canon = constantCanon(value, field);
				const isRepeated = selector.getTags().some(tag => {
					return tag.getEntityId() === VALUES_CONSTANT_ENTITY_ID && constantCanon(String(tag.getId()), field) === canon;
				});
				if (!isRepeated) {
					selector.addTag({
						id: value,
						entityId: VALUES_CONSTANT_ENTITY_ID,
						title: value
					});
				}
			},
			applyA11y() {
				const selector = this.selector;
				if (selector === null) {
					return;
				}
				const hasError = this.errorText !== '';
				main_core.Dom.attr(selector.getTextBox(), {
					'aria-invalid': hasError ? 'true' : null,
					'aria-describedby': hasError ? this.errorId : null
				});
				selector.getTags().forEach((tag, index) => {
					const isInvalid = hasError && index === this.invalidIndex;
					const container = tag.getContainer();
					main_core.Dom.toggleClass(container, INVALID_TAG_CLASS, isInvalid);
					main_core.Dom.attr(container.querySelector(TAG_CONTENT_SELECTOR), {
						'aria-invalid': isInvalid ? 'true' : null,
						'aria-describedby': isInvalid ? this.errorId : null
					});
				});
			}
		},
		template: `
		<div
			class="biconnector-row-rules-values"
			:class="{ '--invalid': errorText !== '' }"
			role="group"
			:aria-labelledby="labelId"
			data-testid="biconnector-row-rules-values"
		>
			<span :id="labelId" class="biconnector-row-rules-values__label">
				{{ getMessage('BICONNECTOR_ROW_RULES_VALUES_LABEL') }}
			</span>
			<div ref="selector" class="biconnector-row-rules-values__selector"></div>
			<div
				v-if="errorText !== ''"
				:id="errorId"
				class="biconnector-row-rules-values__error"
				data-testid="biconnector-row-rules-values-error"
			>{{ errorText }}</div>
		</div>
	`
	};

	const RULE_FORM_TABLE_ENTITY_ID = 'biconnector-table';
	const RULE_FORM_FIELD_ENTITY_ID = 'biconnector-table-field';
	const RULE_FORM_DIALOG_CLASS = 'biconnector-row-rules-form-dialog';
	const DESCRIPTION_MAX_LENGTH = 2000;
	const OPERATORS = [{
		id: 'equal',
		phrase: 'BICONNECTOR_ROW_RULES_OPERATOR_EQUAL'
	}, {
		id: 'in',
		phrase: 'BICONNECTOR_ROW_RULES_OPERATOR_IN'
	}];
	const REQUIRED_PHRASES = {
		tableCode: 'BICONNECTOR_ROW_RULES_FORM_ERROR_TABLE',
		fieldCode: 'BICONNECTOR_ROW_RULES_FORM_ERROR_FIELD',
		operator: 'BICONNECTOR_ROW_RULES_FORM_ERROR_OPERATOR'
	};
	const RuleForm = {
		name: 'BIConnectorRowRulesForm',
		components: {
			RadioButton: ui_system_radiobutton_vue.RadioButton,
			UiButton: ui_vue3_components_button.Button,
			ValuesField
		},
		props: {
			draft: {
				type: Object,
				required: true
			},
			field: {
				type: Object,
				default: null
			},
			saving: {
				type: Boolean,
				default: false
			},
			isTableLocked: {
				type: Boolean,
				default: false
			},
			isFieldLocked: {
				type: Boolean,
				default: false
			},
			isReadOnly: {
				type: Boolean,
				default: false
			}
		},
		emits: ['table', 'field', 'operator', 'values', 'description', 'save', 'copy', 'loading', 'loaded', 'loadError', 'reload', 'saveBlocked'],
		setup() {
			return {
				operators: OPERATORS,
				descriptionMaxLength: DESCRIPTION_MAX_LENGTH,
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				ButtonState: ui_vue3_components_button.ButtonState,
				RadioButtonSize: ui_system_radiobutton_vue.RadioButtonSize
			};
		},
		data() {
			return {
				tableSelector: null,
				fieldSelector: null,
				isMissingShown: false,
				loadingSelectors: [],
				failedSelectors: []
			};
		},
		computed: {
			isLoading() {
				return this.loadingSelectors.length > 0;
			},
			isLoadFailed() {
				return this.failedSelectors.length > 0;
			},
			canSave() {
				return this.isComplete && !this.isLoadFailed;
			},
			idPrefix() {
				return `biconnector-row-rules-form-${this.$.uid}`;
			},
			isComplete() {
				return isDraftComplete(this.draft);
			},
			isOperatorDisabled() {
				return this.saving || this.isFieldLocked || this.isReadOnly;
			},
			selectedField() {
				return this.field?.code === this.draft.fieldCode ? this.field : null;
			},
			shownErrors() {
				const errors = {
					...this.draft.errors
				};
				if (!this.isMissingShown) {
					return errors;
				}
				const missing = validateDraft(this.draft, this.selectedField);
				Object.keys(missing).forEach(key => {
					const error = missing[key];
					if (error?.code === 'required' && errors[key] === undefined) {
						errors[key] = error;
					}
				});
				return errors;
			}
		},
		watch: {
			'draft.tableCode': function (code) {
				if (this.selectedCode(this.tableSelector) !== code) {
					this.queueRender('tableSelector');
				}
				this.queueRender('fieldSelector');
			},
			'draft.fieldCode': function (code) {
				if (this.selectedCode(this.fieldSelector) !== code) {
					this.queueRender('fieldSelector');
				}
			},
			saving(saving) {
				this.toggleLocked(saving);
			},
			isFieldLocked() {
				this.queueRender('tableSelector', 'fieldSelector');
			},
			isReadOnly() {
				this.queueRender('tableSelector', 'fieldSelector');
			},
			shownErrors() {
				this.$nextTick(() => this.applyA11y());
			},
			isComplete() {
				this.$nextTick(() => this.applyA11y());
			},
			isLoading(isLoading) {
				if (isLoading) {
					this.$nextTick(() => this.showLoader());
					this.$emit('loading');
					return;
				}
				this.$nextTick(() => this.$emit('loaded'));
			},
			canSave() {
				this.$nextTick(() => this.applyA11y());
			}
		},
		created() {
			this.renderQueue = new Set();
		},
		mounted() {
			this.renderTableSelector();
			this.renderFieldSelector();
			this.applyA11y();
			if (this.isLoading) {
				this.$nextTick(() => this.showLoader());
			}
		},
		beforeUnmount() {
			this.tableSelector?.getDialog()?.destroy();
			this.fieldSelector?.getDialog()?.destroy();
		},
		methods: {
			getMessage(code) {
				return main_core.Loc.getMessage(code) ?? '';
			},
			elementId(name) {
				return `${this.idPrefix}-${name}`;
			},
			errorOf(key) {
				return this.shownErrors[key] ?? null;
			},
			errorText(key) {
				const error = this.errorOf(key);
				if (error === null) {
					return '';
				}
				if (error.code === 'server') {
					return error.message ?? '';
				}
				const phrase = REQUIRED_PHRASES[key];
				return phrase ? this.getMessage(phrase) : error.message ?? '';
			},
			selectedCode(selector) {
				const [tag] = selector?.getTags() ?? [];
				return tag ? String(tag.getId()) : '';
			},
			createSelector(key, container, entity, code, onChange, isLocked, isReadonly = false) {
				this[key]?.getDialog()?.destroy();
				this.setSelectorLoading(key, code !== '');
				if (code === '') {
					this.setSelectorFailed(key, false);
				}
				const dialogOptions = {
					id: this.elementId(`${key}-dialog`),
					dropdownMode: true,
					enableSearch: true,
					width: 400,
					height: 300,
					popupOptions: {
						className: RULE_FORM_DIALOG_CLASS
					},
					preselectedItems: code === '' ? [] : [[entity.id, code]],
					entities: [{
						...entity,
						dynamicLoad: true,
						dynamicSearch: true
					}],
					events: {
						onLoad: event => {
							if (this[key] === selector) {
								this.setSelectorLoading(key, false);
								this.setSelectorFailed(key, false);
							}
							this.toggleLocked(this.saving);
							const [item] = event.getTarget().getSelectedItems();
							if (item) {
								onChange(String(item.getId()), item);
							}
						},
						onLoadError: () => {
							if (this[key] === selector) {
								this.setSelectorLoading(key, false);
								this.setSelectorFailed(key, code !== '');
								this.$emit('loadError');
							}
						},
						'Item:onSelect': event => {
							const {
								item
							} = event.getData();
							onChange(String(item.getId()), item);
						},
						'Item:onDeselect': () => {
							setTimeout(() => {
								if (this[key] === selector && (selector.getDialog()?.getSelectedItems().length ?? 0) === 0) {
									onChange('', null);
								}
							});
						}
					}
				};
				const options = {
					multiple: false,
					addButtonCaption: this.getMessage('BICONNECTOR_ROW_RULES_FORM_SELECT'),
					addButtonCaptionMore: this.getMessage('BICONNECTOR_ROW_RULES_FORM_CHANGE'),
					dialogOptions: dialogOptions,
					readonly: isReadonly
				};
				const selector = new ui_entitySelector.TagSelector(options);
				if (isLocked) {
					selector.lock();
				}
				main_core.Dom.clean(container);
				selector.renderTo(container);
				this[key] = ui_vue3.markRaw(selector);
			},
			setSelectorLoading(key, isLoading) {
				const others = this.loadingSelectors.filter(loading => loading !== key);
				this.loadingSelectors = isLoading ? [...others, key] : others;
			},
			queueRender(...keys) {
				const isScheduled = this.renderQueue.size > 0;
				keys.forEach(key => this.renderQueue.add(key));
				if (isScheduled) {
					return;
				}
				this.$nextTick(() => {
					const queued = this.renderQueue;
					this.renderQueue = new Set();
					if (this.$.isUnmounted) {
						return;
					}
					if (queued.has('tableSelector')) {
						this.renderTableSelector();
					}
					if (queued.has('fieldSelector')) {
						this.renderFieldSelector();
					}
				});
			},
			setSelectorFailed(key, isFailed) {
				const others = this.failedSelectors.filter(failed => failed !== key);
				this.failedSelectors = isFailed ? [...others, key] : others;
			},
			reloadFailed() {
				const failed = [...this.failedSelectors];
				if (failed.includes('tableSelector')) {
					this.renderTableSelector();
				}
				if (failed.includes('fieldSelector')) {
					this.renderFieldSelector();
				}
			},
			showLoader() {
				const target = this.$refs.loader;
				if (target instanceof HTMLElement && !target.hasChildNodes()) {
					void new main_loader.Loader({
						target,
						size: 40
					}).show();
				}
			},
			renderTableSelector() {
				this.createSelector('tableSelector', this.$refs.tableSelector, {
					id: RULE_FORM_TABLE_ENTITY_ID
				}, this.draft.tableCode, next => {
					if (next !== this.draft.tableCode) {
						this.$emit('table', next);
					}
				}, this.saving, this.isTableLocked || this.isFieldLocked || this.isReadOnly);
				this.applyA11y();
			},
			renderFieldSelector() {
				const tableCode = this.draft.tableCode;
				this.createSelector('fieldSelector', this.$refs.fieldSelector, {
					id: RULE_FORM_FIELD_ENTITY_ID,
					options: {
						tableCode
					}
				}, tableCode === '' ? '' : this.draft.fieldCode, (next, item) => {
					const descriptor = item === null ? null : {
						...Object.fromEntries(item.getCustomData()),
						code: next,
						name: String(item.getTitle())
					};
					this.$emit('field', next, descriptor);
				}, this.saving || tableCode === '', this.isFieldLocked || this.isReadOnly);
				this.applyA11y();
			},
			toggleLocked(isLocked) {
				const lock = (selector, locked) => {
					if (locked) {
						selector?.lock();
					} else {
						selector?.unlock();
					}
				};
				lock(this.tableSelector, isLocked);
				lock(this.fieldSelector, isLocked || this.draft.tableCode === '');
			},
			selectOperator(operator) {
				if (this.draft.operator !== operator && !this.isOperatorDisabled) {
					this.$emit('operator', operator);
				}
			},
			copy() {
				this.$emit('copy');
			},
			save() {
				if (this.saving || this.isReadOnly || this.isLoading) {
					return;
				}
				if (this.isLoadFailed) {
					this.$emit('saveBlocked', this.getMessage('BICONNECTOR_ROW_RULES_FORM_LOAD_ERROR'));
					return;
				}
				if (!this.isComplete) {
					this.isMissingShown = true;
					return;
				}
				this.$emit('save');
			},
			saveButtonNode() {
				return this.$refs.saveButton?.button?.getContainer() ?? null;
			},
			applyA11y() {
				const describe = (nodes, key) => {
					const hasError = this.errorOf(key) !== null;
					nodes.forEach(node => {
						main_core.Dom.attr(node, {
							'aria-invalid': hasError ? 'true' : null,
							'aria-describedby': hasError ? this.elementId(`${key}-error`) : null
						});
					});
				};
				const selectorNodes = selector => {
					return selector === null ? [] : [selector.getTextBox(), selector.getAddButtonLink()];
				};
				describe(selectorNodes(this.tableSelector), 'tableCode');
				describe(selectorNodes(this.fieldSelector), 'fieldCode');
				let saveHint = null;
				if (this.isLoadFailed) {
					saveHint = this.elementId('load-error');
				} else if (!this.isComplete) {
					saveHint = this.elementId('save-hint');
				}
				main_core.Dom.attr(this.saveButtonNode(), {
					'aria-disabled': this.canSave ? null : 'true',
					'aria-describedby': saveHint
				});
			}
		},
		template: `
		<div
			class="biconnector-row-rules-form"
			:class="{ '--loading': isLoading }"
			:aria-busy="isLoading ? 'true' : null"
			:inert="isLoading ? true : null"
			data-testid="biconnector-row-rules-form"
		>
			<div
				v-if="isLoading"
				ref="loader"
				class="biconnector-row-rules-form__loader"
				data-testid="biconnector-row-rules-form-loader"
			></div>
			<div
				class="biconnector-row-rules-form__field"
				:class="{ '--invalid': errorOf('tableCode') !== null }"
				role="group"
				:aria-labelledby="elementId('table-label')"
				data-testid="biconnector-row-rules-form-table"
			>
				<span :id="elementId('table-label')" class="biconnector-row-rules-form__label">
					{{ getMessage('BICONNECTOR_ROW_RULES_FORM_TABLE') }}
				</span>
				<div ref="tableSelector"></div>
				<div
					v-if="errorOf('tableCode') !== null"
					:id="elementId('tableCode-error')"
					class="biconnector-row-rules-form__error"
					data-testid="biconnector-row-rules-form-table-error"
				>{{ errorText('tableCode') }}</div>
			</div>
			<div
				class="biconnector-row-rules-form__field"
				:class="{ '--invalid': errorOf('fieldCode') !== null }"
				role="group"
				:aria-labelledby="elementId('field-label')"
				data-testid="biconnector-row-rules-form-field"
			>
				<span :id="elementId('field-label')" class="biconnector-row-rules-form__label">
					{{ getMessage('BICONNECTOR_ROW_RULES_FORM_FIELD') }}
				</span>
				<div ref="fieldSelector"></div>
				<div
					v-if="errorOf('fieldCode') !== null"
					:id="elementId('fieldCode-error')"
					class="biconnector-row-rules-form__error"
					data-testid="biconnector-row-rules-form-field-error"
				>{{ errorText('fieldCode') }}</div>
			</div>
			<fieldset
				class="biconnector-row-rules-form__field biconnector-row-rules-form__operators"
				:class="{ '--invalid': errorOf('operator') !== null }"
				data-testid="biconnector-row-rules-form-operator"
			>
				<legend class="biconnector-row-rules-form__label">
					{{ getMessage('BICONNECTOR_ROW_RULES_FORM_OPERATOR') }}
				</legend>
				<div class="biconnector-row-rules-form__options">
					<div v-for="operator in operators" :key="operator.id" class="biconnector-row-rules-form__option">
						<RadioButton
							:id="elementId('operator-' + operator.id)"
							:group="elementId('operator')"
							:modelValue="draft.operator === operator.id"
							:disabled="isOperatorDisabled"
							:size="RadioButtonSize.Md"
							:aria-invalid="errorOf('operator') === null ? null : 'true'"
							:aria-describedby="errorOf('operator') === null ? null : elementId('operator-error')"
							:data-operator="operator.id"
							@update:modelValue="selectOperator(operator.id)"
						/>
						<label :for="elementId('operator-' + operator.id)">{{ getMessage(operator.phrase) }}</label>
					</div>
				</div>
				<div
					v-if="errorOf('operator') !== null"
					:id="elementId('operator-error')"
					class="biconnector-row-rules-form__error"
					data-testid="biconnector-row-rules-form-operator-error"
				>{{ errorText('operator') }}</div>
			</fieldset>
			<ValuesField
				:field="selectedField"
				:values="draft.values"
				:error="errorOf('values')"
				:disabled="saving || isReadOnly"
				@update:values="$emit('values', $event)"
			/>
			<div
				class="biconnector-row-rules-form__field"
				:class="{ '--invalid': errorOf('description') !== null }"
			>
				<label :for="elementId('description')" class="biconnector-row-rules-form__label">
					{{ getMessage('BICONNECTOR_ROW_RULES_FORM_DESCRIPTION') }}
				</label>
				<textarea
					:id="elementId('description')"
					class="biconnector-row-rules-form__description"
					rows="3"
					:maxlength="descriptionMaxLength"
					:value="draft.description"
					:disabled="saving"
					:readonly="isReadOnly"
					:aria-invalid="errorOf('description') === null ? null : 'true'"
					:aria-describedby="errorOf('description') === null ? null : elementId('description-error')"
					data-testid="biconnector-row-rules-form-description"
					@input="$emit('description', $event.target.value)"
				></textarea>
				<div
					v-if="errorOf('description') !== null"
					:id="elementId('description-error')"
					class="biconnector-row-rules-form__error"
				>{{ errorText('description') }}</div>
			</div>
			<div
				v-if="isLoadFailed"
				class="biconnector-row-rules-form__load-error"
				data-testid="biconnector-row-rules-form-load-error"
			>
				<span
					:id="elementId('load-error')"
					class="biconnector-row-rules-form__error"
				>{{ getMessage('BICONNECTOR_ROW_RULES_FORM_LOAD_ERROR') }}</span>
				<UiButton
					:dataset="{ testid: 'biconnector-row-rules-form-reload' }"
					:text="getMessage('BICONNECTOR_ROW_RULES_STATE_RETRY')"
					:size="ButtonSize.SMALL"
					:style="AirButtonStyle.OUTLINE"
					@click="$emit('reload')"
				/>
			</div>
			<div class="biconnector-row-rules-form__footer">
				<UiButton
					v-if="isReadOnly"
					:dataset="{ testid: 'biconnector-row-rules-form-copy' }"
					:text="getMessage('BICONNECTOR_ROW_RULES_FORM_COPY')"
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.FILLED"
					@click="copy"
				/>
				<UiButton
					v-else
					ref="saveButton"
					:dataset="{ testid: 'biconnector-row-rules-form-save' }"
					:text="getMessage('BICONNECTOR_ROW_RULES_FORM_SAVE')"
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.FILLED"
					:state="canSave ? null : ButtonState.DISABLED"
					:loading="saving"
					@click="save"
				/>
				<span :id="elementId('save-hint')" class="biconnector-row-rules-form__hidden">
					{{ getMessage('BICONNECTOR_ROW_RULES_FORM_SAVE_HINT_ARIA') }}
				</span>
			</div>
		</div>
	`
	};

	const NETWORK_ERROR_CODE = 'NETWORK_ERROR';
	class RuleError extends Error {
		code;
		field;
		index;
		existingId;
		usageCount;
		places;
		confirmToken;
		isNetwork;
		constructor(params) {
			super(params.message);
			this.name = 'RuleError';
			this.code = params.code;
			this.field = params.field ?? null;
			this.index = params.index ?? null;
			this.existingId = params.existingId ?? null;
			this.usageCount = params.usageCount ?? null;
			this.places = params.places ?? [];
			this.confirmToken = params.confirmToken ?? null;
			this.isNetwork = params.code === NETWORK_ERROR_CODE;
		}
		static network() {
			return new RuleError({
				code: NETWORK_ERROR_CODE,
				message: main_core.Loc.getMessage('BICONNECTOR_ROW_RULES_ERROR_NETWORK') ?? ''
			});
		}
		static from(reason) {
			return reason instanceof RuleError ? reason : RuleError.network();
		}
	}
	const FEATURE_DISABLED_CODE = 'ROW_RULE_FEATURE_DISABLED';
	const NOT_FOUND_CODE = 'ROW_RULE_NOT_FOUND';
	const DENIED_CODES = new Set(['ROW_RULE_ACCESS_DENIED', FEATURE_DISABLED_CODE, 'TOOL_DISABLED', 'INSUFFICIENT_TARIFF']);
	function isDeniedError(error) {
		return DENIED_CODES.has(error.code);
	}
	function isFeatureDisabledError(error) {
		return error.code === FEATURE_DISABLED_CODE;
	}
	function isNotFoundError(error) {
		return error.code === NOT_FOUND_CODE;
	}
	function isConfirmRequiredError(error) {
		return error.code === 'ROW_RULE_CONFIRM_REQUIRED';
	}
	function isInUseError(error) {
		return error.code === 'ROW_RULE_IN_USE';
	}
	function isInUseLockedError(error) {
		return error.code === 'ROW_RULE_IN_USE_LOCKED';
	}

	function toText(value) {
		if (typeof value === 'string') {
			return value;
		}
		return typeof value === 'number' && Number.isFinite(value) ? String(value) : '';
	}
	function toId(value) {
		const id = Number(value);
		return Number.isInteger(id) ? id : 0;
	}
	function mapUser(dto) {
		return {
			id: toId(dto?.id),
			name: toText(dto?.name)
		};
	}
	function mapValue(dto) {
		if (dto.type === 'token') {
			const code = toText(dto.code);
			return {
				type: 'token',
				code,
				title: toText(dto.title) || code
			};
		}
		const value = toText(dto.value);
		return {
			type: 'constant',
			value,
			title: toText(dto.title) || value
		};
	}
	function mapRule(dto) {
		const values = Array.isArray(dto.values) ? dto.values.map(value => mapValue(value)) : [];
		const tableCode = toText(dto.tableCode);
		const fieldCode = toText(dto.fieldCode);
		return {
			id: toId(dto.id),
			tableCode,
			tableName: toText(dto.tableName) || tableCode,
			fieldCode,
			fieldName: toText(dto.fieldName) || fieldCode,
			fieldType: dto.fieldType ?? null,
			fieldKind: dto.fieldKind ?? null,
			operator: dto.operator ?? (values.length > 1 ? 'in' : 'equal'),
			values,
			description: toText(dto.description),
			isUsed: dto.isUsed === true,
			usageCount: Math.max(0, toId(dto.usageCount)),
			isReadOnly: dto.isReadOnly === true,
			createdBy: mapUser(dto.createdBy),
			updatedBy: mapUser(dto.updatedBy),
			dateCreate: toText(dto.dateCreate),
			dateModify: toText(dto.dateModify)
		};
	}
	function mapPlace(dto) {
		const tableCode = toText(dto?.tableCode);
		const roleId = toId(dto?.roleId);
		return {
			tableCode,
			tableName: toText(dto?.tableName) || tableCode,
			roleId,
			roleName: toText(dto?.roleName) || String(roleId),
			isLast: dto?.isLast === true
		};
	}
	function mapFieldsValue(value) {
		if (value.type === 'token') {
			return {
				type: 'token',
				code: value.code
			};
		}
		return {
			type: 'constant',
			value: String(value.value)
		};
	}
	function mapRuleFields(draft) {
		return {
			tableCode: draft.tableCode,
			fieldCode: draft.fieldCode,
			operator: draft.operator,
			values: draft.values.map(value => mapFieldsValue(value)),
			description: draft.description
		};
	}
	function mapField(dto) {
		const code = toText(dto.code);
		const tokens = Array.isArray(dto.tokens) ? dto.tokens : [];
		return {
			code,
			name: toText(dto.name) || code,
			type: dto.type,
			kind: dto.kind ?? '',
			tokens: tokens.map(token => {
				const tokenCode = toText(token.code);
				return {
					code: tokenCode,
					title: toText(token.title) || tokenCode
				};
			})
		};
	}

	const ACTION_PREFIX = 'biconnector.rowrule.';
	function toNullableInt(value) {
		if (value === null || value === undefined || value === '') {
			return null;
		}
		const number = Number(value);
		return Number.isInteger(number) ? number : null;
	}
	function toRuleError(reason) {
		if (reason instanceof RuleError) {
			return reason;
		}
		const errors = main_core.Type.isPlainObject(reason) ? reason.errors : null;
		const error = main_core.Type.isArray(errors) && main_core.Type.isPlainObject(errors[0]) ? errors[0] : null;
		if (error === null || !main_core.Type.isStringFilled(error.code) || error.code === NETWORK_ERROR_CODE) {
			return RuleError.network();
		}
		const customData = main_core.Type.isPlainObject(error.customData) ? error.customData : {};
		return new RuleError({
			code: error.code,
			message: main_core.Type.isStringFilled(error.message) ? error.message : RuleError.network().message,
			field: main_core.Type.isStringFilled(customData.field) ? customData.field : null,
			index: toNullableInt(customData.index),
			existingId: toNullableInt(customData.existingId),
			usageCount: toNullableInt(customData.usageCount),
			places: main_core.Type.isArray(customData.places) ? customData.places.filter(place => main_core.Type.isPlainObject(place)).map(place => mapPlace(place)) : [],
			confirmToken: main_core.Type.isStringFilled(customData.confirmToken) ? customData.confirmToken : null
		});
	}
	async function runAction(action, data) {
		try {
			const response = await main_core.ajax.runAction(ACTION_PREFIX + action, {
				data
			});
			return response.data;
		} catch (reason) {
			throw toRuleError(reason);
		}
	}
	class RowRuleService {
		async get(id) {
			return mapRule(await runAction('get', {
				id
			}));
		}
		async add(fields) {
			return mapRule(await runAction('add', {
				fields
			}));
		}
		async update(id, fields, confirmToken) {
			const data = main_core.Type.isStringFilled(confirmToken) ? {
				id,
				fields,
				confirmToken
			} : {
				id,
				fields
			};
			return mapRule(await runAction('update', data));
		}
		async delete(id, confirmToken) {
			const data = main_core.Type.isStringFilled(confirmToken) ? {
				id,
				confirmToken
			} : {
				id
			};
			const response = await runAction('delete', data);
			return Number(response?.id);
		}
	}
	const rowRuleService = new RowRuleService();

	const useCatalogStore = ui_vue3_pinia.defineStore('biconnector-row-rules-catalog', {
		state: () => ({
			field: null
		}),
		getters: {
			findField: state => fieldCode => {
				return state.field?.code === fieldCode ? state.field : null;
			}
		},
		actions: {
			setField(field) {
				this.field = field;
			}
		}
	});

	function createEmptyDraft() {
		return {
			id: null,
			tableCode: '',
			fieldCode: '',
			operator: '',
			values: [],
			description: '',
			errors: {},
			isUsed: false,
			usageCount: 0,
			isReadOnly: false
		};
	}
	const useRuleDraftStore = ui_vue3_pinia.defineStore('biconnector-row-rules-draft', {
		state: () => createEmptyDraft(),
		actions: {
			setTable(code) {
				this.tableCode = code;
				this.fieldCode = '';
				this.values = [];
				this.errors = {};
			},
			setField(code) {
				this.fieldCode = code;
				this.values = [];
				const errors = {
					...this.errors
				};
				delete errors.fieldCode;
				delete errors.values;
				this.errors = errors;
			},
			loadFrom(rule) {
				this.id = rule.id;
				this.tableCode = rule.tableCode;
				this.fieldCode = rule.fieldType === null ? '' : rule.fieldCode;
				this.operator = rule.operator;
				this.values = rule.values.map(value => ({
					...value
				}));
				this.description = rule.description;
				this.errors = {};
				this.isUsed = rule.isUsed;
				this.usageCount = rule.usageCount;
				this.isReadOnly = rule.isReadOnly;
			},
			detach() {
				this.id = null;
				this.isUsed = false;
				this.usageCount = 0;
				this.isReadOnly = false;
			},
			markUsed(usageCount) {
				this.isUsed = true;
				this.usageCount = usageCount ?? this.usageCount;
			},
			markReadOnly(usageCount) {
				this.isUsed = true;
				this.isReadOnly = true;
				this.usageCount = usageCount ?? this.usageCount;
			},
			reset() {
				Object.assign(this, createEmptyDraft());
			}
		}
	});

	const DUPLICATE_CODE = 'ROW_RULE_DUPLICATE';
	const IN_USE_TOO_FEW_VALUES_CODE = 'ROW_RULE_IN_USE_TOO_FEW_VALUES';
	const DRAFT_ERROR_FIELDS = new Set(['tableCode', 'fieldCode', 'operator', 'values', 'description']);
	function isDraftErrorField(field) {
		return field !== null && DRAFT_ERROR_FIELDS.has(field);
	}
	class RuleEditFeature {
		#draft;
		#catalog;
		constructor() {
			this.#draft = useRuleDraftStore();
			this.#catalog = useCatalogStore();
		}
		async open(id) {
			this.#draft.reset();
			this.#catalog.setField(null);
			if (id === null) {
				return;
			}
			await this.#loadRule(id);
		}
		async openCopy(id) {
			this.#draft.reset();
			this.#catalog.setField(null);
			await this.#loadRule(id, true);
		}
		selectTable(code) {
			this.#draft.setTable(code);
			this.#catalog.setField(null);
		}
		selectField(code, descriptor) {
			if (code !== this.#draft.fieldCode) {
				this.#draft.setField(code);
			}
			this.#catalog.setField(descriptor === null ? null : mapField({
				...descriptor,
				code
			}));
		}
		async save(confirmToken) {
			const draft = this.#draft;
			const field = this.#currentField();
			const values = normalizeValues(draft.values, field);
			const errors = validateDraft({
				tableCode: draft.tableCode,
				fieldCode: draft.fieldCode,
				operator: draft.operator,
				values,
				isUsed: draft.isUsed
			}, field);
			draft.errors = errors;
			if (Object.keys(errors).length > 0) {
				return {
					status: 'invalid'
				};
			}
			const fields = mapRuleFields({
				tableCode: draft.tableCode,
				fieldCode: draft.fieldCode,
				operator: draft.operator,
				values,
				description: draft.description
			});
			let rule;
			try {
				rule = draft.id === null ? await rowRuleService.add(fields) : await rowRuleService.update(draft.id, fields, confirmToken);
			} catch (reason) {
				return this.#handleSaveError(RuleError.from(reason));
			}
			draft.loadFrom(rule);
			return {
				status: 'saved',
				rule
			};
		}
		async #handleSaveError(error) {
			if (isConfirmRequiredError(error) && error.confirmToken !== null) {
				this.#draft.markUsed(error.usageCount);
				return {
					status: 'confirm',
					usageCount: error.usageCount ?? this.#draft.usageCount,
					confirmToken: error.confirmToken
				};
			}
			if (isInUseError(error)) {
				if (this.#draft.id !== null) {
					try {
						await this.#loadRule(this.#draft.id);
					} catch (reason) {
						return this.#failure(RuleError.from(reason));
					}
				}
				this.#draft.markReadOnly(error.usageCount);
				return {
					status: 'readOnly',
					error
				};
			}
			if (isInUseLockedError(error) && this.#draft.id !== null) {
				try {
					await this.#loadRule(this.#draft.id);
				} catch (reason) {
					return this.#failure(RuleError.from(reason));
				}
				this.#draft.markUsed(error.usageCount);
				return {
					status: 'locked',
					usageCount: this.#draft.usageCount
				};
			}
			if (error.code === DUPLICATE_CODE && error.existingId !== null) {
				try {
					await this.#loadRule(error.existingId);
				} catch (reason) {
					return this.#failure(RuleError.from(reason));
				}
				return {
					status: 'duplicate',
					existingId: error.existingId
				};
			}
			if (error.code === IN_USE_TOO_FEW_VALUES_CODE) {
				this.#draft.markUsed(error.usageCount);
			}
			if (isDraftErrorField(error.field)) {
				const errors = {
					...this.#draft.errors
				};
				errors[error.field] = {
					code: 'server',
					message: error.message,
					...(error.index === null ? {} : {
						index: error.index
					})
				};
				this.#draft.errors = errors;
				return {
					status: 'invalid'
				};
			}
			return this.#failure(error);
		}
		#failure(error) {
			if (isNotFoundError(error)) {
				return {
					status: 'gone',
					error
				};
			}
			return isDeniedError(error) ? {
				status: 'denied',
				error
			} : {
				status: 'failed',
				error
			};
		}
		async #loadRule(id, isCopy = false) {
			const rule = await rowRuleService.get(id);
			const {
				tableCode,
				fieldCode
			} = this.#draft;
			this.#draft.loadFrom(rule);
			if (isCopy) {
				this.#draft.detach();
			}
			if (this.#draft.tableCode !== tableCode || this.#draft.fieldCode !== fieldCode) {
				this.#catalog.setField(null);
			}
		}
		#currentField() {
			return this.#catalog.findField(this.#draft.fieldCode);
		}
	}

	const confirmDialog = {
		ask(options) {
			return new Promise(resolve => {
				let isAnswered = false;
				let isConfirmed = false;
				const answer = value => {
					if (!isAnswered) {
						isAnswered = true;
						isConfirmed = value;
						resolve(value);
					}
					return true;
				};
				const box = ui_dialogs_messagebox.MessageBox.create({
					title: options.title,
					message: options.message,
					okCaption: options.okCaption,
					buttons: ui_dialogs_messagebox.MessageBoxButtons.OK_CANCEL,
					useAirDesign: true,
					onOk: () => answer(true),
					onCancel: () => answer(false),
					popupOptions: {
						closeByEsc: true,
						events: {
							onPopupClose: () => answer(false),
							onPopupAfterClose: () => {
								if (!isConfirmed) {
									options.returnFocusTo?.()?.focus();
								}
							}
						}
					}
				});
				box.show();
				if (options.dataTestId) {
					box.getPopupWindow().getPopupContainer()?.setAttribute('data-testid', options.dataTestId);
				}
			});
		}
	};

	const FAILURE_BALLOON_ID = 'biconnector-row-rules-failure';
	let shownFailure = 0;
	function notifyFailure(message, retry) {
		shownFailure++;
		ui_notification.Center.notify({
			id: FAILURE_BALLOON_ID,
			position: ui_notification.Position.BOTTOM_RIGHT,
			content: main_core.Text.encode(message),
			autoHide: true,
			actions: retry === null ? [] : [{
				title: main_core.Loc.getMessage('BICONNECTOR_ROW_RULES_STATE_RETRY') ?? '',
				events: {
					click: (event, balloon) => {
						balloon.close();
						retry();
					}
				}
			}]
		});
		return shownFailure;
	}
	function closeFailure(failure) {
		if (failure !== 0 && failure === shownFailure) {
			ui_notification.Center.getBalloonById(FAILURE_BALLOON_ID)?.close();
		}
	}

	const DIALOG_WIDTH = 560;
	const ERROR_SELECTOR = '.biconnector-row-rules-form__error, .biconnector-row-rules-values__error';
	const INITIAL_FOCUS_SELECTOR = '[data-testid="biconnector-row-rules-form-table"] .ui-tag-selector-add-button-caption';
	const FIELD_FOCUS_SELECTOR = '[data-testid="biconnector-row-rules-form-field"] .ui-tag-selector-add-button-caption';
	const USED_FOCUS_SELECTOR = '[data-testid="biconnector-row-rules-form-description"]';
	const COPY_FOCUS_SELECTOR = '[data-testid="biconnector-row-rules-form-copy"]';
	const SAVE_BUTTON_SELECTOR = '[data-testid="biconnector-row-rules-form-save"]';
	const DIALOG_SELECTOR = '.ui-system-dialog';
	const TITLE_SELECTOR = '.ui-system-dialog__header-left';
	const TITLE_ID_PREFIX = 'biconnector-row-rules-popup-title-';
	function getMessage$2(code) {
		return main_core.Loc.getMessage(code) ?? '';
	}
	function failureText(error) {
		return isFeatureDisabledError(error) ? getMessage$2('BICONNECTOR_ROW_RULES_STATE_DISABLED') : error.message;
	}
	const RulePopupContent = {
		name: 'BIConnectorRowRulesPopupContent',
		components: {
			RuleForm,
			Alert: ui_system_alert_vue.Alert
		},
		props: {
			ruleId: {
				type: Number,
				default: null
			},
			copyOf: {
				type: Number,
				default: null
			},
			tableCode: {
				type: String,
				default: ''
			},
			outcome: {
				type: Object,
				required: true
			}
		},
		emits: ['ready', 'loadFailed', 'copy', 'formLoading', 'formLoaded', 'selectorsFailed', 'reload'],
		setup() {
			return {
				draft: useRuleDraftStore(),
				catalog: useCatalogStore(),
				AlertDesign: ui_system_alert.AlertDesign
			};
		},
		data() {
			return {
				saving: false,
				isDuplicate: false,
				isSaveFocusPending: false
			};
		},
		computed: {
			isTableLocked() {
				return this.ruleId === null && this.tableCode !== '';
			},
			inUseText() {
				return getMessage$2('BICONNECTOR_ROW_RULES_IN_USE_NOTICE').replace('#CELL_COUNT#', String(this.draft.usageCount));
			}
		},
		created() {
			this.feature = new RuleEditFeature();
		},
		methods: {
			getMessage: getMessage$2,
			async load() {
				try {
					if (this.copyOf === null) {
						await this.feature.open(this.ruleId);
					} else {
						await this.feature.openCopy(this.copyOf);
					}
					if (this.isTableLocked) {
						this.feature.selectTable(this.tableCode);
						await this.$nextTick();
					}
				} catch (reason) {
					this.$emit('loadFailed', RuleError.from(reason));
					return;
				}
				await this.$nextTick();
				this.$emit('ready');
				this.announceUsage();
			},
			announceUsage() {
				if (this.draft.isReadOnly) {
					ui_a11y.LiveAnnouncer.announce(getMessage$2('BICONNECTOR_ROW_RULES_READ_ONLY_ARIA'));
				} else if (this.draft.isUsed) {
					ui_a11y.LiveAnnouncer.announce(getMessage$2('BICONNECTOR_ROW_RULES_IN_USE_NOTICE_ARIA').replace('#CELL_COUNT#', String(this.draft.usageCount)));
				}
			},
			clearError(key) {
				if (this.draft.errors[key] !== undefined) {
					const errors = {
						...this.draft.errors
					};
					delete errors[key];
					this.draft.errors = errors;
				}
			},
			selectTable(code) {
				this.feature.selectTable(code);
			},
			selectField(code, descriptor) {
				this.feature.selectField(code, descriptor);
			},
			selectOperator(operator) {
				this.draft.operator = operator;
				this.clearError('operator');
				if (this.draft.errors.values?.code === 'equal_many') {
					this.clearError('values');
				}
			},
			changeValues(values) {
				this.draft.values = values;
				this.clearError('values');
			},
			changeDescription(description) {
				this.draft.description = description;
				this.clearError('description');
			},
			async save(confirmToken) {
				if (this.saving || this.draft.isReadOnly) {
					return;
				}
				this.saving = true;
				this.isSaveFocusPending = false;
				let result;
				try {
					result = await this.feature.save(confirmToken);
				} finally {
					this.saving = false;
				}
				switch (result.status) {
					case 'confirm':
						await this.confirmSave(result.usageCount, result.confirmToken);
						break;
					case 'locked':
						ui_a11y.LiveAnnouncer.announce(getMessage$2('BICONNECTOR_ROW_RULES_IN_USE_NOTICE_ARIA').replace('#CELL_COUNT#', String(result.usageCount)), 'assertive');
						this.focusSaveButton();
						break;
					case 'readOnly':
						ui_a11y.LiveAnnouncer.announce(getMessage$2('BICONNECTOR_ROW_RULES_READ_ONLY_ARIA'), 'assertive');
						this.outcome.readOnly();
						break;
					case 'saved':
						this.outcome.saved(result.rule);
						break;
					case 'duplicate':
						this.isDuplicate = true;
						ui_a11y.LiveAnnouncer.announce(getMessage$2('BICONNECTOR_ROW_RULES_DUPLICATE_ARIA'));
						this.outcome.duplicate(result.existingId);
						break;
					case 'failed':
						this.outcome.failed(result.error, () => void this.save(confirmToken));
						break;
					case 'denied':
						notifyFailure(failureText(result.error), null);
						break;
					case 'gone':
						this.outcome.gone(result.error);
						break;
					case 'invalid':
						await this.announceErrors();
						this.focusSaveButton();
						break;
				}
			},
			async confirmSave(usageCount, confirmToken) {
				const isConfirmed = await confirmDialog.ask({
					title: getMessage$2('BICONNECTOR_ROW_RULES_CONFIRM_EDIT_TITLE'),
					message: getMessage$2('BICONNECTOR_ROW_RULES_CONFIRM_EDIT_TEXT').replace('#CELL_COUNT#', String(usageCount)),
					okCaption: getMessage$2('BICONNECTOR_ROW_RULES_CONFIRM_EDIT_OK'),
					dataTestId: 'biconnector-row-rules-confirm-edit',
					returnFocusTo: () => this.getSaveButton()
				});
				if (isConfirmed) {
					await this.save(confirmToken);
				}
			},
			focusSaveButton() {
				this.isSaveFocusPending = true;
				this.getSaveButton()?.focus();
			},
			handleFormLoaded() {
				const saveButton = this.isSaveFocusPending ? this.getSaveButton() : null;
				this.isSaveFocusPending = false;
				if (saveButton === null) {
					this.$emit('formLoaded');
					return;
				}
				saveButton.focus();
			},
			announceSaveBlocked(text) {
				ui_a11y.LiveAnnouncer.announce(text, 'assertive');
			},
			getSaveButton() {
				return this.$el?.querySelector(SAVE_BUTTON_SELECTOR) ?? null;
			},
			copy() {
				if (this.draft.id !== null) {
					this.$emit('copy', this.draft.id);
				}
			},
			async announceErrors() {
				await this.$nextTick();
				const texts = [...this.$el.querySelectorAll(ERROR_SELECTOR)].map(node => node.textContent.trim()).filter(text => text !== '');
				if (texts.length > 0) {
					ui_a11y.LiveAnnouncer.announce(texts.join('. '), 'assertive');
				}
			}
		},
		template: `
		<div class="biconnector-row-rules-popup" data-testid="biconnector-row-rules-popup">
			<Alert
				v-if="draft.isUsed"
				:design="AlertDesign.tintedWarning"
				data-testid="biconnector-row-rules-popup-in-use"
			>
				<span>{{ inUseText }}</span>
				<span
					v-if="draft.isReadOnly"
					class="biconnector-row-rules-popup__read-only"
					data-testid="biconnector-row-rules-popup-read-only"
				>{{ getMessage('BICONNECTOR_ROW_RULES_READ_ONLY_NOTICE') }}</span>
			</Alert>
			<div
				v-if="isDuplicate"
				class="biconnector-row-rules-popup__notice"
				data-testid="biconnector-row-rules-popup-duplicate"
			>{{ getMessage('BICONNECTOR_ROW_RULES_DUPLICATE') }}</div>
			<RuleForm
				ref="form"
				:draft="draft"
				:field="catalog.field"
				:saving="saving"
				:isTableLocked="isTableLocked"
				:isFieldLocked="draft.isUsed"
				:isReadOnly="draft.isReadOnly"
				@copy="copy"
				@table="selectTable"
				@field="selectField"
				@operator="selectOperator"
				@values="changeValues"
				@description="changeDescription"
				@save="save()"
				@loading="$emit('formLoading')"
				@loaded="handleFormLoaded"
				@loadError="$emit('selectorsFailed', () => $refs.form?.reloadFailed())"
				@reload="$emit('reload', () => $refs.form?.reloadFailed())"
				@saveBlocked="announceSaveBlocked"
			/>
		</div>
	`
	};
	class RowRulePopup {
		static #current = null;
		#params;
		#opener;
		#contentNode;
		#app = null;
		#dialog = null;
		#isClosed = false;
		#pinia = null;
		#retryFailure = 0;
		static open(params = {}) {
			if (RowRulePopup.#current !== null) {
				return RowRulePopup.#current;
			}
			const popup = new RowRulePopup(params);
			RowRulePopup.#current = popup;
			popup.#start();
			return popup;
		}
		constructor(params) {
			this.#params = params;
			const active = document.activeElement;
			this.#opener = active instanceof HTMLElement && active !== document.body ? active : null;
			this.#contentNode = main_core.Tag.render`<div class="biconnector-row-rules-popup-container"></div>`;
		}
		close() {
			this.#isClosed = true;
			if (this.#dialog === null) {
				this.#destroy();
				return;
			}
			this.#dialog.hide();
		}
		#start() {
			const ruleId = this.#params.id ?? null;
			const copyOf = ruleId === null ? this.#params.copyOf ?? null : null;
			const outcome = {
				saved: rule => this.#handleSaved(rule),
				gone: error => this.#handleGone(error),
				duplicate: () => this.#updateTitle(),
				readOnly: () => this.#updateTitle(),
				failed: (error, retry) => this.#handleSaveFailed(error, retry)
			};
			this.#app = ui_vue3.BitrixVue.createApp(RulePopupContent, {
				ruleId,
				copyOf,
				tableCode: ruleId === null ? this.#params.tableCode ?? '' : '',
				outcome,
				onReady: () => this.#show(),
				onLoadFailed: error => this.#handleLoadFailed(error),
				onCopy: id => this.#handleCopy(id),
				onFormLoading: () => this.#announceLoading(),
				onFormLoaded: () => this.#handleFormLoaded(),
				onSelectorsFailed: retry => this.#handleSelectorsFailed(retry),
				onReload: retry => this.#reloadSelectors(retry)
			});
			this.#pinia = ui_vue3_pinia.createPinia();
			this.#app.use(this.#pinia);
			const content = this.#app.mount(this.#contentNode);
			void content.load();
		}
		#show() {
			if (this.#isClosed || this.#dialog !== null) {
				return;
			}
			const isNew = this.#params.id === undefined || this.#params.id === null;
			const options = {
				title: this.#getTitle(),
				content: this.#contentNode,
				width: DIALOG_WIDTH,
				hasOverlay: true,
				closeByClickOutside: false,
				closeByEsc: true
			};
			this.#dialog = new ui_system_dialog.Dialog(options);
			this.#dialog.subscribe('onAfterHide', () => this.#destroy());
			biconnector_dialogA11y.DialogA11y.bind(this.#dialog, this.#contentNode, {
				opener: this.#opener,
				initialFocus: () => this.#contentNode.querySelector('[aria-busy="true"]') === null ? this.#contentNode.querySelector(this.#getFocusSelector(isNew)) : null
			});
			this.#dialog.show();
			this.#announceLoading();
		}
		#announceLoading() {
			if (!this.#isClosed && this.#dialog !== null && this.#contentNode.querySelector('[aria-busy="true"]') !== null) {
				ui_a11y.LiveAnnouncer.announce(getMessage$2('BICONNECTOR_ROW_RULES_FORM_LOADING_ARIA'));
			}
		}
		#getTitle() {
			const draft = useRuleDraftStore(this.#pinia);
			if (draft.id === null) {
				return getMessage$2('BICONNECTOR_ROW_RULES_POPUP_TITLE_NEW');
			}
			return getMessage$2(draft.isReadOnly ? 'BICONNECTOR_ROW_RULES_POPUP_TITLE_VIEW' : 'BICONNECTOR_ROW_RULES_POPUP_TITLE_EDIT');
		}
		#updateTitle() {
			if (this.#dialog === null) {
				return;
			}
			this.#dialog.setTitle(this.#getTitle());
			const container = this.#contentNode.closest(DIALOG_SELECTOR);
			const titleNode = container?.querySelector(TITLE_SELECTOR);
			if (container && titleNode instanceof HTMLElement) {
				titleNode.id ||= `${TITLE_ID_PREFIX}${main_core.Text.getRandom(8).toLowerCase()}`;
				container.setAttribute('aria-labelledby', titleNode.id);
			}
		}
		#handleFormLoaded() {
			const active = document.activeElement;
			if (this.#isClosed || this.#dialog === null || active !== null && this.#contentNode.contains(active)) {
				return;
			}
			const isNew = this.#params.id === undefined || this.#params.id === null;
			this.#contentNode.querySelector(this.#getFocusSelector(isNew))?.focus();
		}
		#handleSelectorsFailed(retry) {
			if (this.#isClosed) {
				return;
			}
			this.#retryFailure = notifyFailure(getMessage$2('BICONNECTOR_ROW_RULES_FORM_LOAD_ERROR'), () => this.#reloadSelectors(retry));
		}
		#reloadSelectors(retry) {
			if (this.#isClosed) {
				return;
			}
			closeFailure(this.#retryFailure);
			this.#retryFailure = 0;
			retry();
			this.#focusWindow();
		}
		#focusWindow() {
			const container = this.#contentNode.closest(DIALOG_SELECTOR);
			if (container instanceof HTMLElement) {
				container.setAttribute('tabindex', '-1');
				container.focus({
					preventScroll: true
				});
			}
		}
		#getFocusSelector(isNew) {
			const draft = useRuleDraftStore(this.#pinia);
			if (draft.isReadOnly) {
				return COPY_FOCUS_SELECTOR;
			}
			if (draft.isUsed) {
				return USED_FOCUS_SELECTOR;
			}
			return isNew && this.#params.tableCode ? FIELD_FOCUS_SELECTOR : INITIAL_FOCUS_SELECTOR;
		}
		#handleCopy(id) {
			this.close();
			if (RowRulePopup.#current === this) {
				RowRulePopup.#current = null;
			}
			RowRulePopup.open({
				copyOf: id,
				onSaved: this.#params.onSaved,
				onGone: this.#params.onGone,
				onDenied: this.#params.onDenied
			});
		}
		#handleLoadFailed(error) {
			if (this.#isClosed) {
				return;
			}
			if (isNotFoundError(error)) {
				this.#handleGone(error);
				return;
			}
			this.#destroy();
			if (isDeniedError(error) && this.#params.onDenied) {
				this.#params.onDenied();
				return;
			}
			notifyFailure(failureText(error), isDeniedError(error) ? null : () => this.#restart());
		}
		#handleGone(error) {
			this.#retryFailure = 0;
			this.close();
			notifyFailure(error.message, null);
			this.#params.onGone?.();
		}
		#restart() {
			if (this.#app !== null || RowRulePopup.#current !== null) {
				return;
			}
			RowRulePopup.#current = this;
			this.#isClosed = false;
			this.#start();
		}
		#handleSaved(rule) {
			this.close();
			ui_a11y.LiveAnnouncer.announce(getMessage$2('BICONNECTOR_ROW_RULES_SAVED_ARIA'));
			this.#params.onSaved?.(rule);
		}
		#handleSaveFailed(error, retry) {
			if (this.#isClosed) {
				notifyFailure(error.message, null);
				return;
			}
			this.#retryFailure = notifyFailure(error.message, () => {
				if (!this.#isClosed) {
					retry();
				}
			});
		}
		#destroy() {
			if (RowRulePopup.#current === this) {
				RowRulePopup.#current = null;
			}
			this.#isClosed = true;
			closeFailure(this.#retryFailure);
			this.#retryFailure = 0;
			this.#app?.unmount();
			this.#app = null;
			this.#dialog = null;
		}
	}

	function getMessage$1(code) {
		return main_core.Loc.getMessage(code) ?? '';
	}
	function renderMessage(places, usageCount) {
		const text = main_core.Dom.create('p', {
			attrs: {
				className: 'biconnector-row-rules-delete-confirm__text'
			},
			text: getMessage$1('BICONNECTOR_ROW_RULES_CONFIRM_DELETE_TEXT').replace('#CELL_COUNT#', String(usageCount))
		});
		const list = main_core.Dom.create('ul', {
			attrs: {
				className: 'biconnector-row-rules-delete-confirm__places',
				'aria-label': getMessage$1('BICONNECTOR_ROW_RULES_CONFIRM_DELETE_PLACES_ARIA'),
				'data-testid': 'biconnector-row-rules-delete-confirm-places'
			}
		});
		places.forEach(place => {
			const item = main_core.Dom.create('li', {
				attrs: {
					className: `biconnector-row-rules-delete-confirm__place${place.isLast ? ' --last' : ''}`,
					'data-role-id': String(place.roleId),
					'data-table-code': place.tableCode
				},
				text: main_core.Loc.getMessage(place.isLast ? 'BICONNECTOR_ROW_RULES_CONFIRM_DELETE_PLACE_LAST' : 'BICONNECTOR_ROW_RULES_CONFIRM_DELETE_PLACE', {
					'#TABLE_NAME#': place.tableName,
					'#ROLE_NAME#': place.roleName
				}) ?? ''
			});
			main_core.Dom.append(item, list);
		});
		return main_core.Dom.create('div', {
			attrs: {
				className: 'biconnector-row-rules-delete-confirm'
			},
			children: [text, list]
		});
	}
	function showDeleteConfirm(places, usageCount, returnFocusTo) {
		return confirmDialog.ask({
			title: getMessage$1('BICONNECTOR_ROW_RULES_CONFIRM_DELETE_TITLE'),
			message: renderMessage(places, usageCount),
			okCaption: getMessage$1('BICONNECTOR_ROW_RULES_CONFIRM_DELETE_OK'),
			dataTestId: 'biconnector-row-rules-confirm-delete',
			returnFocusTo
		});
	}

	const CREATE_BUTTON_SELECTOR = 'button[onclick*="RowRulesGrid.Instance.create"]';
	const ROW_SELECTOR = '.main-grid-row-body[data-id]:not([hidden])';
	const ROW_ACTION_SELECTOR = '.main-grid-row-action-button';
	const AUTHOR_FIELD_ID = 'CREATED_BY_ID';
	const EDITOR_FIELD_ID = 'UPDATED_BY_ID';
	function getMessage(code) {
		return main_core.Loc.getMessage(code) ?? '';
	}
	class RowRulesGrid {
		static Instance = null;
		#gridId;
		#reloadPage;
		#lastRequest = null;
		constructor(params) {
			this.#gridId = params.gridId;
			this.#reloadPage = params.reloadPage ?? (() => window.location.reload());
		}
		bindGridEvents() {
			main_core_events.EventEmitter.subscribe('Grid::beforeRequest', event => {
				const [data] = event.getCompatData();
				if (data?.getParent?.()?.getId() === this.#gridId) {
					this.#lastRequest = data;
				}
			});
			main_core_events.EventEmitter.subscribe('Grid::updated', event => {
				const [grid] = event.getCompatData();
				if (grid?.getId?.() !== this.#gridId || this.#lastRequest === null) {
					return;
				}
				const hasGrid = this.#lastRequest.getResponse() !== null;
				this.#lastRequest = null;
				if (!hasGrid) {
					this.#reloadPage();
				}
			});
		}
		create() {
			return this.#openPopup(null);
		}
		open(id) {
			return this.#openPopup(id);
		}
		copy(id) {
			return RowRulePopup.open({
				copyOf: id,
				onSaved: () => this.reload(),
				onGone: () => this.reload(),
				onDenied: () => this.#reloadPage()
			});
		}
		async remove(id, confirmToken) {
			const rowIndex = this.#rows().findIndex(row => row.dataset.id === String(id));
			try {
				await rowRuleService.delete(id, confirmToken);
			} catch (reason) {
				const error = RuleError.from(reason);
				if (isConfirmRequiredError(error) && error.confirmToken !== null) {
					const isConfirmed = await showDeleteConfirm(error.places, error.usageCount ?? error.places.length, () => this.#rowActionButton(id));
					if (isConfirmed) {
						await this.remove(id, error.confirmToken);
					}
					return;
				}
				if (isInUseError(error)) {
					this.reload();
					notifyFailure(error.message, null);
					return;
				}
				if (isNotFoundError(error)) {
					this.reload();
					notifyFailure(error.message, null);
					return;
				}
				if (isDeniedError(error)) {
					this.#reloadPage();
					return;
				}
				notifyFailure(error.message, () => void this.remove(id, confirmToken));
				return;
			}
			this.reload(() => this.#focusAfterRemove(rowIndex));
			ui_a11y.LiveAnnouncer.announce(getMessage('BICONNECTOR_ROW_RULES_DELETED_ARIA'));
		}
		handleCreatedByClick(user) {
			this.#toggleUserInFilter(AUTHOR_FIELD_ID, user);
		}
		handleUpdatedByClick(user) {
			this.#toggleUserInFilter(EDITOR_FIELD_ID, user);
		}
		reload(onUpdated) {
			const gridManager = main_core.Reflection.getClass('BX.Main.gridManager');
			const grid = gridManager?.getInstanceById(this.#gridId) ?? null;
			if (grid === null) {
				return;
			}
			if (onUpdated) {
				const handler = event => {
					const [updated] = event.getCompatData();
					if (updated?.getId?.() === this.#gridId) {
						main_core_events.EventEmitter.unsubscribe('Grid::updated', handler);
						onUpdated();
					}
				};
				main_core_events.EventEmitter.subscribe('Grid::updated', handler);
			}
			grid.reload();
		}
		#gridContainer() {
			const gridManager = main_core.Reflection.getClass('BX.Main.gridManager');
			return gridManager?.getInstanceById(this.#gridId)?.getContainer() ?? null;
		}
		#rows() {
			const container = this.#gridContainer();
			return container ? [...container.querySelectorAll(ROW_SELECTOR)] : [];
		}
		#rowActionButton(id) {
			const row = this.#rows().find(node => node.dataset.id === String(id));
			return row?.querySelector(ROW_ACTION_SELECTOR) ?? [...document.querySelectorAll(CREATE_BUTTON_SELECTOR)].find(button => main_core.Dom.isShown(button)) ?? null;
		}
		#focusAfterRemove(rowIndex) {
			const rows = this.#rows();
			const row = rows[Math.min(Math.max(rowIndex, 0), rows.length - 1)] ?? null;
			const target = row?.querySelector(ROW_ACTION_SELECTOR) ?? [...document.querySelectorAll(CREATE_BUTTON_SELECTOR)].find(button => main_core.Dom.isShown(button));
			if (!target) {
				return;
			}
			const container = this.#gridContainer();
			if (container && getComputedStyle(target).visibility === 'hidden') {
				main_core.Event.bindOnce(container, 'animationend', () => target.focus());
				return;
			}
			target.focus();
		}
		#toggleUserInFilter(fieldId, user) {
			const filterManager = main_core.Reflection.getClass('BX.Main.filterManager');
			const filter = filterManager?.getById(this.#gridId) ?? null;
			if (filter === null) {
				return;
			}
			const fields = filter.getFilterFieldsValues();
			let values = Array.isArray(fields[fieldId]) ? [...fields[fieldId]] : [];
			let labels = Array.isArray(fields[`${fieldId}_label`]) ? [...fields[`${fieldId}_label`]] : [];
			const isUser = value => Number.parseInt(String(value), 10) === user.ID;
			if (user.IS_FILTERED) {
				labels = labels.length === values.length ? labels.filter((label, index) => !isUser(values[index])) : labels;
				values = values.filter(value => !isUser(value));
			} else if (!values.some(value => isUser(value))) {
				values.push(user.ID);
				labels.push(user.TITLE);
			}
			this.#keepFocusInRowAfterUpdate();
			filter.getApi().extendFilter({
				[fieldId]: values,
				[`${fieldId}_label`]: labels
			});
		}
		#keepFocusInRowAfterUpdate() {
			const active = document.activeElement;
			const role = active?.dataset.bicFocusRole ?? '';
			if (active === null || role === '') {
				return;
			}
			const rowId = active.closest(ROW_SELECTOR)?.dataset.id ?? '';
			const handler = event => {
				const [updated] = event.getCompatData();
				if (updated?.getId?.() !== this.#gridId) {
					return;
				}
				main_core_events.EventEmitter.unsubscribe('Grid::updated', handler);
				const selector = `[data-bic-focus-role="${role}"]`;
				const row = this.#rows().find(node => node.dataset.id === rowId);
				const target = row?.querySelector(selector) ?? this.#gridContainer()?.querySelector(selector) ?? null;
				target?.focus();
			};
			main_core_events.EventEmitter.subscribe('Grid::updated', handler);
		}
		#openPopup(id) {
			return RowRulePopup.open({
				id: id ?? undefined,
				onSaved: () => this.reload(),
				onGone: () => this.reload(),
				onDenied: () => this.#reloadPage()
			});
		}
	}

	exports.RowRulePopup = RowRulePopup;
	exports.RowRulesGrid = RowRulesGrid;

})(this.BX.BIConnector = this.BX.BIConnector || {}, BX, BX.UI.Accessibility, BX.UI.System.Alert, BX.UI.System.Alert.Vue, BX.UI.System, BX.Vue3, BX.Vue3.Pinia, BX.BIConnector, BX, BX.UI.EntitySelector, BX.UI.System.RadioButton.Vue, BX.UI.System.RadioButton, BX.Vue3.Components, BX.UI.Dialogs, BX.UI.Notification, BX.Event);
//# sourceMappingURL=row-rules.bundle.js.map
