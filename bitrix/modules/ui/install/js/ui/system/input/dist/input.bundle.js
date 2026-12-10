/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
this.BX.UI.System = this.BX.UI.System || {};
(function (exports, ui_system_chip_vue, ui_iconSet_api_vue, ui_iconSet_outline, ui_hint, ui_system_chip, clipboard, main_core, ui_iconSet_api_core) {
	'use strict';

	const InputSize = Object.freeze({
		Lg: 'l',
		Md: 'm',
		Sm: 's'
	});
	const InputDesign = Object.freeze({
		Primary: 'primary',
		Grey: 'grey',
		LightGrey: 'light-grey',
		Disabled: 'disabled',
		Naked: 'naked'
	});
	const CLICKABLE_KEYS = new Set(['Enter', ' ', 'ArrowDown']);

	const CHIP_SIZES = new Map([[InputSize.Lg, ui_system_chip.ChipSize.Md], [InputSize.Md, ui_system_chip.ChipSize.Md], [InputSize.Sm, ui_system_chip.ChipSize.Xs]]);
	function getChipSize(size) {
		return CHIP_SIZES.get(size) ?? ui_system_chip.ChipSize.Md;
	}

	async function writeText(text) {
		if (navigator.clipboard && window.isSecureContext) {
			try {
				await navigator.clipboard.writeText(text);
				return true;
			} catch {
			}
		}
		return Boolean(BX.clipboard?.copy(text));
	}
	async function copyText(text, onCopied) {
		if (await writeText(text)) {
			onCopied();
		}
	}

	const BInput = {
		name: 'BInput',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			Chip: ui_system_chip_vue.Chip
		},
		expose: ['focus'],
		props: {
			modelValue: {
				type: String,
				default: ''
			},
			rowsQuantity: {
				type: Number,
				default: 1
			},
			resize: {
				type: String,
				default: 'both',
				validator: value => ['none', 'both', 'horizontal', 'vertical'].includes(value)
			},
			label: {
				type: String,
				default: ''
			},
			labelInline: {
				type: Boolean,
				default: false
			},
			placeholder: {
				type: String,
				default: ''
			},
			error: {
				type: String,
				default: ''
			},
			size: {
				type: String,
				default: InputSize.Lg
			},
			design: {
				type: String,
				default: InputDesign.Grey
			},
			icon: {
				type: String,
				default: ''
			},
			chips: {
				type: Array,
				default: null
			},
			center: {
				type: Boolean,
				default: false
			},
			withSearch: {
				type: Boolean,
				default: false
			},
			withClear: {
				type: Boolean,
				default: false
			},
			dropdown: {
				type: Boolean,
				default: false
			},
			clickable: {
				type: Boolean,
				default: false
			},
			stretched: {
				type: Boolean,
				default: false
			},
			active: {
				type: Boolean,
				default: false
			},
			readonly: {
				type: Boolean,
				default: false
			},
			type: {
				type: String,
				default: 'text'
			},
			ariaLabel: {
				type: String,
				default: ''
			},
			required: {
				type: Boolean,
				default: false
			},
			copyable: {
				type: Boolean,
				default: false
			}
		},
		emits: ['update:modelValue', 'click', 'focus', 'blur', 'input', 'clear', 'chipClick', 'chipClear'],
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline,
				ChipDesign: ui_system_chip_vue.ChipDesign
			};
		},
		data() {
			return {
				focused: false,
				passwordVisible: false
			};
		},
		computed: {
			value: {
				get() {
					return this.modelValue;
				},
				set(value) {
					this.$emit('update:modelValue', value);
				}
			},
			isMultiline() {
				return this.rowsQuantity > 1;
			},
			disabled() {
				return this.design === InputDesign.Disabled;
			},
			chipSize() {
				return getChipSize(this.size);
			},
			currentInputType() {
				if (this.type === 'password' && this.passwordVisible) {
					return 'text';
				}
				return this.type;
			},
			passwordToggleAriaLabel() {
				const key = this.passwordVisible ? 'UI_SYSTEM_INPUT_HIDE_PASSWORD_ARIA' : 'UI_SYSTEM_INPUT_SHOW_PASSWORD_ARIA';
				return this.$Bitrix.Loc.getMessage(key);
			}
		},
		watch: {
			type() {
				this.passwordVisible = false;
			}
		},
		mounted() {
			if (this.active && !this.clickable) {
				this.focus();
			}
		},
		methods: {
			focus() {
				this.$refs.input?.focus({
					preventScroll: true
				});
			},
			handleClick(event) {
				if (!this.clickable) {
					this.$refs.input.focus();
				}
				this.$emit('click', event);
			},
			handleKeydown(event) {
				if (!this.clickable || this.disabled || !CLICKABLE_KEYS.has(event.key)) {
					return;
				}
				event.preventDefault();
				this.$emit('click', event);
			},
			handleFocus(event) {
				if (this.clickable) {
					return;
				}
				this.focused = true;
				this.$emit('focus', event);
			},
			handleBlur(event) {
				this.focused = false;
				this.$emit('blur', event);
			},
			togglePasswordVisibility() {
				this.passwordVisible = !this.passwordVisible;
			},
			handleCopy() {
				if (!this.modelValue) {
					return;
				}
				const showHint = () => {
					const button = this.$refs.copyButton;
					if (button) {
						BX.UI.Hint.show(button, this.$Bitrix.Loc.getMessage('UI_SYSTEM_INPUT_COPIED'));
						setTimeout(() => {
							BX.UI.Hint.hide(button);
						}, 1500);
					}
				};
				copyText(this.modelValue, showHint);
			}
		},
		template: `
		<div
			class="ui-system-input"
			:class="[
				'--' + design,
				'--' + size,
				{
					'--center': center,
					'--with-chips': chips?.length > 0,
					'--multi': isMultiline,
					'--clickable': clickable,
					'--dropdown': dropdown,
					'--stretched': stretched,
					'--active': active || focused,
					'--error': error && !disabled,
					'--readonly': readonly,
				},
			]">
			<div v-if="label" class="ui-system-input-label" :class="{ '--inline': labelInline }">{{ label }}<span v-if="required" class="ui-system-input-label-required">*</span></div>
			<div class="ui-system-input-container" ref="inputContainer" @click="handleClick">
				<div v-if="chips?.length > 0" class="ui-system-input-chips">
					<div v-for="chip in chips" class="ui-system-input-chip">
						<Chip
							v-bind="chip"
							:design="disabled ? ChipDesign.Disabled : chip.design"
							:size="chipSize"
							@click="$emit('chipClick', chip)"
							@clear="$emit('chipClear', chip)"
						/>
					</div>
				</div>
				<BIcon v-if="icon" class="ui-system-input-icon" :name="icon"/>
				<textarea
					v-if="isMultiline"
					v-model="value"
					class="ui-system-input-value --multi"
					:style="{ resize }"
					:placeholder
					:aria-label="ariaLabel || null"
					:disabled
					:rows="rowsQuantity"
					:readonly="readonly || clickable"
					ref="input"
					@focus="handleFocus"
					@keydown="handleKeydown"
					@blur="handleBlur"
					@input="$emit('input', $event)"
				/>
				<input
					v-else
					v-model="value"
					class="ui-system-input-value"
					:style="{ '--placeholder-length': placeholder.length + 'ch' }"
					:placeholder
					:aria-label="ariaLabel || null"
					:disabled
					:type="currentInputType"
					:readonly="readonly || clickable"
					ref="input"
					@focus="handleFocus"
					@keydown="handleKeydown"
					@blur="handleBlur"
					@input="$emit('input', $event)"
				/>
				<button
					v-if="copyable"
					ref="copyButton"
					type="button"
					tabindex="0"
					class="ui-system-input-action-btn --ui-hoverable-overlay"
					:disabled="disabled"
					:aria-label="$Bitrix.Loc.getMessage('UI_SYSTEM_INPUT_COPY_TO_CLIPBOARD_ARIA')"
					@click.stop="handleCopy"
				>
					<BIcon :name="Outline.COPY"/>
				</button>
				<button
					v-if="type === 'password' && !isMultiline"
					type="button"
					tabindex="0"
					class="ui-system-input-action-btn --ui-hoverable-overlay"
					:disabled="disabled"
					:aria-label="passwordToggleAriaLabel"
					@click.stop="togglePasswordVisibility"
				>
					<BIcon :name="passwordVisible ? Outline.CROSSED_EYE : Outline.OBSERVER"/>
				</button>
				<BIcon v-if="withSearch" class="ui-system-input-cross" :name="Outline.SEARCH"/>
				<BIcon v-if="withClear" class="ui-system-input-cross" :name="Outline.CROSS_L" @click.stop="$emit('clear')"/>
				<BIcon v-if="dropdown" class="ui-system-input-dropdown" :name="Outline.CHEVRON_DOWN_L"/>
			</div>
			<div v-if="error?.trim() && !disabled" class="ui-system-input-label --error" :title="error">{{ error }}</div>
		</div>
	`
	};
	const PasswordField = {
		name: 'PasswordField',
		components: {
			BInput
		},
		expose: ['focus'],
		props: {
			modelValue: {
				type: String,
				default: ''
			},
			label: {
				type: String,
				default: ''
			},
			ariaLabel: {
				type: String,
				default: ''
			},
			placeholder: {
				type: String,
				default: ''
			},
			error: {
				type: String,
				default: ''
			},
			size: {
				type: String,
				default: InputSize.Lg
			},
			design: {
				type: String,
				default: InputDesign.Grey
			},
			copyable: {
				type: Boolean,
				default: false
			},
			stretched: {
				type: Boolean,
				default: false
			},
			active: {
				type: Boolean,
				default: false
			},
			readonly: {
				type: Boolean,
				default: false
			}
		},
		emits: ['update:modelValue', 'focus', 'blur', 'input'],
		methods: {
			focus() {
				this.$refs.input?.focus();
			}
		},
		template: `
		<BInput
			ref="input"
			:modelValue="modelValue"
			@update:modelValue="$emit('update:modelValue', $event)"
			type="password"
			:label="label"
			:ariaLabel="ariaLabel"
			:placeholder="placeholder"
			:error="error"
			:size="size"
			:design="design"
			:copyable="copyable"
			:stretched="stretched"
			:active="active"
			:readonly="readonly"
			@focus="$emit('focus', $event)"
			@blur="$emit('blur', $event)"
			@input="$emit('input', $event)"
		/>
	`
	};

	var vue = Object.freeze({
		__proto__: null,
		BInput: BInput,
		InputDesign: InputDesign,
		InputSize: InputSize,
		PasswordField: PasswordField
	});

	class Input {
		#value = '';
		#rows = 1;
		#resize = 'both';
		#label = '';
		#labelInline = false;
		#placeholder = '';
		#type = 'text';
		#error = '';
		#size = InputSize.Lg;
		#design = InputDesign.Grey;
		#icon = null;
		#chips = [];
		#center = false;
		#withSearch = false;
		#withClear = false;
		#dropdown = false;
		#clickable = false;
		#stretched = false;
		#active = false;
		#readonly = false;
		#copyable = false;
		#required = false;
		#passwordVisible = false;
		#passwordToggleIcon = ui_iconSet_api_core.Outline.OBSERVER;
		#dataTestId = '';
		#inputId;
		#errorId;
		#ariaLabel = '';
		#ariaDescribedBy;
		#onClick = null;
		#onFocus = null;
		#onBlur = null;
		#onInput = null;
		#onClear = null;
		#onCopy = null;
		#onChipClick = null;
		#onChipClear = null;
		#wrapper = null;
		#labelElement = null;
		#containerElement = null;
		#inputElement = null;
		#errorElement = null;
		#iconElement = null;
		#clearElement = null;
		#searchElement = null;
		#dropdownElement = null;
		#passwordToggleElement = null;
		#copyElement = null;
		#requiredElement = null;
		#chipsInstances = [];
		#chipsContainer = null;
		#focused = false;
		constructor(options = {}) {
			this.#applyOptions(options);
		}
		#applyOptions(options) {
			this.#value = options.value ?? '';
			this.#rows = options.rowsQuantity ?? 1;
			this.#resize = options.resize ?? 'both';
			this.#label = options.label ?? '';
			this.#labelInline = options.labelInline === true;
			this.#placeholder = options.placeholder ?? '';
			this.#type = options.type ?? 'text';
			this.#error = options.error ?? '';
			this.#size = options.size ?? InputSize.Lg;
			this.#design = options.design ?? InputDesign.Grey;
			this.#icon = options.icon ?? null;
			this.#chips = Array.isArray(options.chips) ? [...options.chips] : [];
			this.#center = options.center === true;
			this.#withSearch = options.withSearch === true;
			this.#withClear = options.withClear === true;
			this.#dropdown = options.dropdown === true;
			this.#clickable = options.clickable === true;
			this.#stretched = options.stretched === true;
			this.#active = options.active === true;
			this.#readonly = options.readonly === true;
			this.#copyable = options.copyable === true;
			this.#required = options.required === true;
			this.#dataTestId = options.dataTestId ?? '';
			this.#inputId = options.inputId;
			this.#errorId = options.errorId;
			this.#ariaLabel = options.ariaLabel ?? '';
			this.#ariaDescribedBy = options.ariaDescribedBy;
			this.#onClick = options.onClick ?? null;
			this.#onFocus = options.onFocus ?? null;
			this.#onBlur = options.onBlur ?? null;
			this.#onInput = options.onInput ?? null;
			this.#onClear = options.onClear ?? null;
			this.#onCopy = options.onCopy ?? null;
			this.#onChipClick = options.onChipClick ?? null;
			this.#onChipClear = options.onChipClear ?? null;
		}
		render() {
			if (this.#wrapper) {
				return this.#wrapper;
			}
			this.#containerElement = main_core.Tag.render`
			<div class="ui-system-input-container">
				${this.#renderChips()}
				${this.#renderIcon()}
				${this.#renderInput()}
				${this.#renderPasswordToggle()}
				${this.#renderCopyButton()}
				${this.#renderSearchIcon()}
				${this.#renderClearIcon()}
				${this.#renderDropdownIcon()}
			</div>
		`;
			const wrapper = main_core.Tag.render`
			<div class="ui-system-input ${this.#getWrapperClasses()}">
				${this.#renderLabel()}
				${this.#containerElement}
				${this.#renderError()}
			</div>
		`;
			this.#wrapper = wrapper;
			this.#bindEvents();
			if (this.#active && !this.#clickable) {
				this.focus();
			}
			return wrapper;
		}
		setValue(value) {
			this.#value = value ?? '';
			if (this.#inputElement) {
				this.#inputElement.value = this.#value;
			}
		}
		getValue() {
			return this.#value;
		}
		setLabel(value) {
			this.#label = value ?? '';
			if (this.#labelElement) {
				this.#labelElement.textContent = this.#label;
				if (this.#requiredElement) {
					main_core.Dom.append(this.#requiredElement, this.#labelElement);
				}
			}
		}
		getLabel() {
			return this.#label;
		}
		setAriaLabel(value) {
			this.#ariaLabel = value ?? '';
			if (this.#inputElement) {
				if (this.#ariaLabel) {
					main_core.Dom.attr(this.#inputElement, {
						'aria-label': this.#ariaLabel
					});
				} else {
					this.#inputElement.removeAttribute('aria-label');
				}
			}
		}
		getAriaLabel() {
			return this.#ariaLabel;
		}
		setPlaceholder(value) {
			this.#placeholder = value ?? '';
			if (this.#inputElement) {
				this.#inputElement.placeholder = this.#placeholder;
			}
			if (this.#inputElement instanceof HTMLInputElement) {
				main_core.Dom.style(this.#inputElement, '--placeholder-length', `${this.#placeholder.length}ch`);
			}
		}
		getPlaceholder() {
			return this.#placeholder;
		}
		setType(value) {
			this.#type = value;
			this.#passwordVisible = false;
			if (this.#inputElement instanceof HTMLInputElement) {
				this.#inputElement.type = value;
			}
			this.#updatePasswordToggle();
		}
		getType() {
			return this.#type;
		}
		setError(value) {
			this.#error = value ?? '';
			if (this.#errorElement) {
				this.#errorElement.textContent = this.#error;
				this.#errorElement.setAttribute('title', this.#error);
			}
			this.#updateClasses();
			this.#updateAriaInvalid();
		}
		getError() {
			return this.#error;
		}
		setSize(value) {
			this.#size = value;
			this.#updateClasses();
			const chipSize = this.#getChipSize();
			this.#chipsInstances.forEach(chip => chip.setSize(chipSize));
		}
		getSize() {
			return this.#size;
		}
		setDesign(value) {
			this.#design = value;
			this.#updateClasses();
			this.#updateChipsDesign();
			const disabled = this.#isDisabled();
			[this.#inputElement, this.#copyElement, this.#passwordToggleElement].forEach(element => {
				element?.toggleAttribute('disabled', disabled);
			});
			this.#setShown(this.#errorElement, !disabled);
		}
		getDesign() {
			return this.#design;
		}
		setIcon(value) {
			this.#icon = value;
			this.#updateIcon();
		}
		getIcon() {
			return this.#icon;
		}
		setWithSearch(value) {
			this.#withSearch = value === true;
			this.#updateRightIconElement(this.#searchElement, this.#withSearch);
		}
		getWithSearch() {
			return this.#withSearch;
		}
		getWithClear() {
			return this.#withClear;
		}
		setWithClear(value) {
			this.#withClear = value === true;
			this.#updateRightIconElement(this.#clearElement, this.#withClear);
		}
		isDropdown() {
			return this.#dropdown;
		}
		setDropdown(value) {
			this.#dropdown = value === true;
			this.#updateRightIconElement(this.#dropdownElement, this.#dropdown);
			this.#updateClasses();
		}
		isCopyable() {
			return this.#copyable;
		}
		setCopyable(value = true) {
			this.#copyable = value === true;
			this.#setShown(this.#copyElement, this.#copyable);
		}
		isFocused() {
			return this.#focused;
		}
		isReadonly() {
			return this.#readonly;
		}
		setReadonly(value) {
			this.#readonly = value === true;
			this.#updateClasses();
			if (this.#inputElement) {
				if (this.#readonly || this.#clickable) {
					main_core.Dom.attr(this.#inputElement, {
						readonly: ''
					});
				} else {
					this.#inputElement.removeAttribute('readonly');
				}
			}
		}
		setFocused(value) {
			this.#focused = value === true;
			this.#updateClasses();
		}
		isLabelInline() {
			return this.#labelInline;
		}
		setLabelInline(value) {
			this.#labelInline = value === true;
			if (this.#labelInline) {
				main_core.Dom.addClass(this.#labelElement, '--inline');
			} else {
				main_core.Dom.removeClass(this.#labelElement, '--inline');
			}
		}
		isRequired() {
			return this.#required;
		}
		setRequired(value) {
			this.#required = value === true;
			this.#setShown(this.#requiredElement, this.#required);
		}
		addChip(chipOptions) {
			this.#chips.push(chipOptions);
			this.#updateChips();
			this.#updateClasses();
		}
		removeChip(chipOptions) {
			this.#chips = this.#chips.filter(item => item !== chipOptions);
			this.#updateChips();
			this.#updateClasses();
		}
		removeChips() {
			this.#chips = [];
			this.#updateChips();
			this.#updateClasses();
		}
		getChips() {
			return this.#chipsInstances;
		}
		#updateClasses() {
			if (!this.#wrapper) {
				return;
			}
			this.#wrapper.className = `ui-system-input ${this.#getWrapperClasses()}`;
		}
		#renderLabel() {
			this.#requiredElement = main_core.Tag.render`
			<span class="ui-system-input-label-required" ${this.#required ? '' : 'hidden'}>*</span>
		`;
			const element = main_core.Tag.render`
			<div class="ui-system-input-label ${this.#labelInline ? '--inline' : ''}"></div>
		`;
			element.textContent = this.#label ?? '';
			main_core.Dom.append(this.#requiredElement, element);
			this.#labelElement = element;
			return element;
		}
		#renderChips() {
			const element = main_core.Tag.render`<div class="ui-system-input-chips"></div>`;
			this.#chipsContainer = element;
			this.#updateChips();
			return element;
		}
		#updateChips() {
			this.#chipsInstances = [];
			if (this.#chipsContainer) {
				main_core.Dom.clean(this.#chipsContainer);
			}
			if (this.#chips && this.#chips.length > 0) {
				this.#chips.forEach(chipOptions => {
					const chip = new ui_system_chip.Chip({
						...chipOptions,
						size: this.#getChipSize(),
						design: this.#getChipDesign(chipOptions),
						onClick: event => {
							chipOptions.onClick?.(event);
							this.#onChipClick?.(chipOptions, event);
						},
						onClear: event => {
							chipOptions.onClear?.(event);
							this.#onChipClear?.(chipOptions, event);
						}
					});
					if (this.#chipsContainer) {
						const chipWrapper = main_core.Tag.render`<div class="ui-system-input-chip">${chip.render()}</div>`;
						main_core.Dom.append(chipWrapper, this.#chipsContainer);
					}
					this.#chipsInstances.push(chip);
				});
			}
		}
		#updateChipsDesign() {
			if (this.#chipsInstances.length !== this.#chips.length) {
				this.#updateChips();
				return;
			}
			this.#chipsInstances.forEach((chip, index) => {
				chip.setDesign(this.#getChipDesign(this.#chips[index]));
			});
		}
		#getChipDesign(chipOptions) {
			return this.#isDisabled() ? ui_system_chip.ChipDesign.Disabled : chipOptions.design ?? ui_system_chip.ChipDesign.Outline;
		}
		#renderIcon() {
			const element = main_core.Tag.render`<div class="ui-system-input-icon"></div>`;
			this.#iconElement = element;
			this.#updateIcon();
			return element;
		}
		#updateIcon() {
			if (!this.#iconElement) {
				return;
			}
			this.#iconElement.className = this.#icon ? `ui-system-input-icon ui-icon-set --${this.#icon}` : 'ui-system-input-icon';
			this.#setShown(this.#iconElement, Boolean(this.#icon));
		}
		#renderPasswordToggle() {
			const isPassword = this.#hasPasswordToggle();
			const icon = new ui_iconSet_api_core.Icon({
				icon: ui_iconSet_api_core.Outline.OBSERVER
			});
			this.#passwordToggleIcon = ui_iconSet_api_core.Outline.OBSERVER;
			const element = main_core.Tag.render`
			<button
				type="button"
				tabindex="0"
				class="ui-system-input-action-btn"
				aria-label="${main_core.Loc.getMessage('UI_SYSTEM_INPUT_SHOW_PASSWORD_ARIA')}"
				${isPassword ? '' : 'hidden'}
				${this.#isDisabled() ? 'disabled' : ''}
			>
				${icon.render()}
			</button>
		`;
			this.#passwordToggleElement = element;
			return element;
		}
		#updatePasswordToggle() {
			if (!this.#passwordToggleElement) {
				return;
			}
			this.#setShown(this.#passwordToggleElement, this.#hasPasswordToggle());
			main_core.Dom.attr(this.#passwordToggleElement, {
				'aria-label': this.#passwordVisible ? main_core.Loc.getMessage('UI_SYSTEM_INPUT_HIDE_PASSWORD_ARIA') : main_core.Loc.getMessage('UI_SYSTEM_INPUT_SHOW_PASSWORD_ARIA')
			});
			const nextIcon = this.#passwordVisible ? ui_iconSet_api_core.Outline.CROSSED_EYE : ui_iconSet_api_core.Outline.OBSERVER;
			if (nextIcon !== this.#passwordToggleIcon) {
				this.#passwordToggleIcon = nextIcon;
				main_core.Dom.clean(this.#passwordToggleElement);
				new ui_iconSet_api_core.Icon({
					icon: nextIcon
				}).renderTo(this.#passwordToggleElement);
			}
		}
		#renderCopyButton() {
			const icon = new ui_iconSet_api_core.Icon({
				icon: ui_iconSet_api_core.Outline.COPY
			});
			const element = main_core.Tag.render`
			<button
				type="button"
				tabindex="0"
				class="ui-system-input-action-btn"
				aria-label="${main_core.Loc.getMessage('UI_SYSTEM_INPUT_COPY_TO_CLIPBOARD_ARIA')}"
				${this.#copyable ? '' : 'hidden'}
				${this.#isDisabled() ? 'disabled' : ''}
			>
				${icon.render()}
			</button>
		`;
			this.#copyElement = element;
			return element;
		}
		#renderSearchIcon() {
			const element = main_core.Tag.render`<div class="ui-system-input-cross --${ui_iconSet_api_core.Outline.SEARCH}"></div>`;
			this.#searchElement = element;
			this.#updateRightIconElement(element, this.#withSearch);
			return element;
		}
		#renderClearIcon() {
			const icon = new ui_iconSet_api_core.Icon({
				icon: ui_iconSet_api_core.Outline.CROSS_L
			});
			const element = main_core.Tag.render`<div class="ui-system-input-cross --clear">${icon.render()}</div>`;
			this.#clearElement = element;
			this.#updateRightIconElement(element, this.#withClear);
			return element;
		}
		#renderDropdownIcon() {
			const element = main_core.Tag.render`
			<div class="ui-system-input-dropdown --${ui_iconSet_api_core.Outline.CHEVRON_DOWN_L}"></div>
		`;
			this.#dropdownElement = element;
			this.#updateRightIconElement(element, this.#dropdown);
			return element;
		}
		#updateRightIconElement(iconElement, isShow) {
			if (!iconElement) {
				return;
			}
			if (isShow) {
				main_core.Dom.addClass(iconElement, 'ui-icon-set');
			} else {
				main_core.Dom.removeClass(iconElement, 'ui-icon-set');
			}
			this.#setShown(iconElement, isShow);
		}
		#setShown(element, isShown) {
			element?.toggleAttribute('hidden', !isShown);
		}
		#renderInput() {
			const disabled = this.#isDisabled() ? 'disabled' : '';
			const readonly = this.#readonly || this.#clickable ? 'readonly' : '';
			const element = this.#isMultiline() ? main_core.Tag.render`
				<textarea
					class="ui-system-input-value --multi"
					style="resize: ${this.#resize};"
					${disabled}
					${readonly}
					rows="${this.#rows}"
				></textarea>
			` : main_core.Tag.render`
				<input
					class="ui-system-input-value"
					style="--placeholder-length: ${this.#placeholder.length}ch;"
					${disabled}
					${readonly}
				/>
			`;
			if (element instanceof HTMLInputElement) {
				element.type = this.#type;
			}
			if (this.#dataTestId) {
				element.setAttribute('data-testid', this.#dataTestId);
			}
			element.placeholder = this.#placeholder;
			element.defaultValue = this.#value;
			if (this.#ariaLabel) {
				element.setAttribute('aria-label', this.#ariaLabel);
			}
			main_core.Dom.attr(element, {
				id: this.#inputId || null,
				'aria-describedby': this.#ariaDescribedBy || null
			});
			this.#inputElement = element;
			this.#updateAriaInvalid();
			return element;
		}
		#renderError() {
			const element = main_core.Tag.render`
			<div ${this.#isDisabled() ? 'hidden' : ''} class="ui-system-input-label --error"></div>
		`;
			element.textContent = this.#error;
			element.setAttribute('title', this.#error);
			main_core.Dom.attr(element, 'id', this.#errorId || null);
			this.#errorElement = element;
			return element;
		}
		#updateAriaInvalid() {
			main_core.Dom.attr(this.#inputElement, 'aria-invalid', main_core.Type.isStringFilled(this.#error) ? 'true' : null);
		}
		#bindEvents() {
			if (!this.#wrapper || !this.#containerElement) {
				return;
			}
			main_core.Event.bind(this.#containerElement, 'click', this.#handleContainerClick.bind(this));
			if (this.#inputElement) {
				main_core.Event.bind(this.#inputElement, 'input', event => this.#handleInput(event));
				main_core.Event.bind(this.#inputElement, 'focus', this.#handleFocus.bind(this));
				main_core.Event.bind(this.#inputElement, 'keydown', this.#handleKeydown.bind(this));
				main_core.Event.bind(this.#inputElement, 'blur', this.#handleBlur.bind(this));
			}
			if (this.#clearElement) {
				main_core.Event.bind(this.#clearElement, 'click', this.#handleClear.bind(this));
			}
			if (this.#passwordToggleElement) {
				main_core.Event.bind(this.#passwordToggleElement, 'click', this.#handlePasswordToggle.bind(this));
			}
			if (this.#copyElement) {
				main_core.Event.bind(this.#copyElement, 'click', this.#handleCopy.bind(this));
			}
		}
		#handleContainerClick(event) {
			if (!this.#clickable && this.#inputElement) {
				this.#inputElement.focus();
			}
			this.#onClick?.(event);
		}
		#handleInput(event) {
			if (!this.#inputElement) {
				return;
			}
			this.#value = this.#inputElement.value;
			this.#onInput?.(event);
		}
		#handleKeydown(event) {
			if (!this.#clickable || this.#isDisabled() || !CLICKABLE_KEYS.has(event.key)) {
				return;
			}
			event.preventDefault();
			this.#onClick?.(event);
		}
		#handleFocus(event) {
			if (this.#clickable) {
				return;
			}
			this.#focused = true;
			main_core.Dom.addClass(this.#wrapper, '--active');
			this.#onFocus?.(event);
		}
		#handleBlur(event) {
			this.#focused = false;
			if (!this.#active) {
				main_core.Dom.removeClass(this.#wrapper, '--active');
			}
			this.#onBlur?.(event);
		}
		#handleClear(event) {
			event.stopPropagation();
			this.setValue('');
			this.#onClear?.(event);
		}
		#handlePasswordToggle(event) {
			event.stopPropagation();
			this.#passwordVisible = !this.#passwordVisible;
			if (this.#inputElement instanceof HTMLInputElement) {
				this.#inputElement.type = this.#passwordVisible ? 'text' : 'password';
			}
			this.#updatePasswordToggle();
		}
		#handleCopy(event) {
			event.stopPropagation();
			if (!this.#value) {
				this.#onCopy?.(event);
				return;
			}
			const button = this.#copyElement;
			const showHint = () => {
				if (this.#copyElement === button) {
					BX.UI.Hint.show(button, main_core.Loc.getMessage('UI_SYSTEM_INPUT_COPIED'));
					setTimeout(() => {
						BX.UI.Hint.hide(button);
					}, 1500);
				}
			};
			copyText(this.#value, showHint);
			this.#onCopy?.(event);
		}
		#getWrapperClasses() {
			return [`--${this.#design}`, `--${this.#size}`, this.#center ? '--center' : '', this.#chips.length > 0 ? '--with-chips' : '', this.#isMultiline() ? '--multi' : '', this.#clickable ? '--clickable' : '', this.#dropdown ? '--dropdown' : '', this.#stretched ? '--stretched' : '', this.#active || this.#focused ? '--active' : '', this.#readonly ? '--readonly' : '', this.#error && !this.#isDisabled() ? '--error' : ''].filter(Boolean).join(' ');
		}
		#getChipSize() {
			return getChipSize(this.#size);
		}
		#isMultiline() {
			return this.#rows > 1;
		}
		#hasPasswordToggle() {
			return this.#type === 'password' && !this.#isMultiline();
		}
		#isDisabled() {
			return this.#design === InputDesign.Disabled;
		}
		focus() {
			if (this.#inputElement && !this.#clickable) {
				this.#inputElement.focus({
					preventScroll: true
				});
				if (!main_core.Type.isFunction(this.#inputElement.setSelectionRange) || this.#inputElement.selectionStart === null) {
					return;
				}
				const length = this.#inputElement.value.length;
				this.#inputElement.setSelectionRange(length, length);
			}
		}
		blur() {
			this.#inputElement?.blur();
		}
		destroy() {
			if (!this.#wrapper) {
				return;
			}
			main_core.Event.unbindAll(this.#wrapper);
			if (this.#containerElement) {
				main_core.Event.unbindAll(this.#containerElement);
			}
			if (this.#inputElement) {
				main_core.Event.unbindAll(this.#inputElement);
			}
			if (this.#clearElement) {
				main_core.Event.unbindAll(this.#clearElement);
			}
			if (this.#passwordToggleElement) {
				main_core.Event.unbindAll(this.#passwordToggleElement);
			}
			if (this.#copyElement) {
				main_core.Event.unbindAll(this.#copyElement);
			}
			this.#chipsInstances.forEach(chip => chip.destroy());
			this.#chipsInstances = [];
			this.#passwordVisible = false;
			this.#focused = false;
			main_core.Dom.remove(this.#wrapper);
			this.#wrapper = null;
			this.#labelElement = null;
			this.#containerElement = null;
			this.#chipsContainer = null;
			this.#inputElement = null;
			this.#errorElement = null;
			this.#iconElement = null;
			this.#clearElement = null;
			this.#searchElement = null;
			this.#dropdownElement = null;
			this.#passwordToggleElement = null;
			this.#copyElement = null;
			this.#requiredElement = null;
		}
	}

	class PasswordInput {
		#input;
		constructor(options = {}) {
			this.#input = new Input({
				...options,
				type: 'password'
			});
		}
		render() {
			return this.#input.render();
		}
		setValue(value) {
			this.#input.setValue(value);
		}
		getValue() {
			return this.#input.getValue();
		}
		setLabel(value) {
			this.#input.setLabel(value);
		}
		getLabel() {
			return this.#input.getLabel();
		}
		setAriaLabel(value) {
			this.#input.setAriaLabel(value);
		}
		getAriaLabel() {
			return this.#input.getAriaLabel();
		}
		setPlaceholder(value) {
			this.#input.setPlaceholder(value);
		}
		getPlaceholder() {
			return this.#input.getPlaceholder();
		}
		setError(value) {
			this.#input.setError(value);
		}
		getError() {
			return this.#input.getError();
		}
		setSize(value) {
			this.#input.setSize(value);
		}
		getSize() {
			return this.#input.getSize();
		}
		setDesign(value) {
			this.#input.setDesign(value);
		}
		getDesign() {
			return this.#input.getDesign();
		}
		isCopyable() {
			return this.#input.isCopyable();
		}
		setCopyable(value = true) {
			this.#input.setCopyable(value);
		}
		isRequired() {
			return this.#input.isRequired();
		}
		setRequired(value) {
			this.#input.setRequired(value);
		}
		isReadonly() {
			return this.#input.isReadonly();
		}
		setReadonly(value) {
			this.#input.setReadonly(value);
		}
		isFocused() {
			return this.#input.isFocused();
		}
		focus() {
			this.#input.focus();
		}
		blur() {
			this.#input.blur();
		}
		destroy() {
			this.#input.destroy();
		}
	}

	exports.Input = Input;
	exports.InputDesign = InputDesign;
	exports.InputSize = InputSize;
	exports.PasswordInput = PasswordInput;
	exports.Vue = vue;

})(this.BX.UI.System.Input = this.BX.UI.System.Input || {}, BX.UI.System.Chip.Vue, BX.UI.IconSet, window, BX.UI, BX.UI.System.Chip, BX, BX, BX.UI.IconSet);
//# sourceMappingURL=input.bundle.js.map
