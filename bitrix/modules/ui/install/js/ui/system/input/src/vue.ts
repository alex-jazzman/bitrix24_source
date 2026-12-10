import { Chip, ChipDesign } from 'ui.system.chip.vue';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import 'ui.hint';

import { InputSize, InputDesign, CLICKABLE_KEYS } from './const';
export { InputSize, InputDesign };

import { getChipSize } from './chip-size';
import { copyText } from './clipboard';

import './input.css';

// @vue/component
export const BInput = {
	name: 'BInput',
	components: {
		BIcon,
		Chip,
	},
	expose: ['focus'],
	props: {
		modelValue: {
			type: String,
			default: '',
		},
		rowsQuantity: {
			type: Number,
			default: 1,
		},
		resize: {
			type: String,
			default: 'both',
			validator: (value: string): boolean => ['none', 'both', 'horizontal', 'vertical'].includes(value),
		},
		label: {
			type: String,
			default: '',
		},
		labelInline: {
			type: Boolean,
			default: false,
		},
		placeholder: {
			type: String,
			default: '',
		},
		error: {
			type: String,
			default: '',
		},
		size: {
			type: String,
			default: InputSize.Lg,
		},
		design: {
			type: String,
			default: InputDesign.Grey,
		},
		icon: {
			type: String,
			default: '',
		},
		/**
		 * @type ChipProps[]
		 */
		chips: {
			type: Array,
			default: null,
		},
		center: {
			type: Boolean,
			default: false,
		},
		withSearch: {
			type: Boolean,
			default: false,
		},
		withClear: {
			type: Boolean,
			default: false,
		},
		dropdown: {
			type: Boolean,
			default: false,
		},
		clickable: {
			type: Boolean,
			default: false,
		},
		stretched: {
			type: Boolean,
			default: false,
		},
		active: {
			type: Boolean,
			default: false,
		},
		readonly: {
			type: Boolean,
			default: false,
		},
		type: {
			type: String,
			default: 'text',
		},
		ariaLabel: {
			type: String,
			default: '',
		},
		required: {
			type: Boolean,
			default: false,
		},
		copyable: {
			type: Boolean,
			default: false,
		},
	},
	emits: [
		'update:modelValue',
		'click',
		'focus',
		'blur',
		'input',
		'clear',
		'chipClick',
		'chipClear',
	],
	setup(): Object
	{
		return {
			Outline,
			ChipDesign,
		};
	},
	data(): Object
	{
		return {
			focused: false,
			passwordVisible: false,
		};
	},
	computed: {
		value: {
			get(this: any): string
			{
				return this.modelValue;
			},
			set(this: any, value: string): void
			{
				this.$emit('update:modelValue', value);
			},
		},
		isMultiline(this: any): boolean
		{
			return this.rowsQuantity > 1;
		},
		disabled(this: any): boolean
		{
			return this.design === InputDesign.Disabled;
		},
		chipSize(this: any): string
		{
			return getChipSize(this.size);
		},
		currentInputType(this: any): string
		{
			if (this.type === 'password' && this.passwordVisible)
			{
				return 'text';
			}

			return this.type;
		},
		passwordToggleAriaLabel(this: any): string
		{
			const key = this.passwordVisible
				? 'UI_SYSTEM_INPUT_HIDE_PASSWORD_ARIA'
				: 'UI_SYSTEM_INPUT_SHOW_PASSWORD_ARIA'
			;

			return this.$Bitrix.Loc.getMessage(key);
		},
	},
	watch: {
		// A changed type starts masked, as after setType() of Input; unlike setType(), the same type keeps the state.
		type(this: any): void
		{
			this.passwordVisible = false;
		},
	},
	mounted(this: any): void
	{
		if (this.active && !this.clickable)
		{
			this.focus();
		}
	},
	methods: {
		focus(this: any): void
		{
			this.$refs.input?.focus({ preventScroll: true });
		},
		handleClick(this: any, event: MouseEvent): void
		{
			if (!this.clickable)
			{
				this.$refs.input.focus();
			}

			this.$emit('click', event);
		},
		handleKeydown(this: any, event: KeyboardEvent): void
		{
			if (!this.clickable || this.disabled || !CLICKABLE_KEYS.has(event.key))
			{
				return;
			}

			event.preventDefault();
			this.$emit('click', event);
		},
		handleFocus(this: any, event: FocusEvent): void
		{
			if (this.clickable)
			{
				return;
			}

			this.focused = true;
			this.$emit('focus', event);
		},
		handleBlur(this: any, event: FocusEvent): void
		{
			this.focused = false;
			this.$emit('blur', event);
		},
		togglePasswordVisibility(this: any): void
		{
			this.passwordVisible = !this.passwordVisible;
		},
		handleCopy(this: any): void
		{
			if (!this.modelValue)
			{
				return;
			}

			const showHint = () => {
				const button = this.$refs.copyButton;
				if (button)
				{
					BX.UI.Hint.show(button, this.$Bitrix.Loc.getMessage('UI_SYSTEM_INPUT_COPIED'));
					setTimeout(() => {
						BX.UI.Hint.hide(button);
					}, 1500);
				}
			};

			copyText(this.modelValue, showHint);
		},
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
	`,
};

// @vue/component
export const PasswordField = {
	name: 'PasswordField',
	components: {
		BInput,
	},
	expose: ['focus'],
	props: {
		modelValue: {
			type: String,
			default: '',
		},
		label: {
			type: String,
			default: '',
		},
		ariaLabel: {
			type: String,
			default: '',
		},
		placeholder: {
			type: String,
			default: '',
		},
		error: {
			type: String,
			default: '',
		},
		size: {
			type: String,
			default: InputSize.Lg,
		},
		design: {
			type: String,
			default: InputDesign.Grey,
		},
		copyable: {
			type: Boolean,
			default: false,
		},
		stretched: {
			type: Boolean,
			default: false,
		},
		active: {
			type: Boolean,
			default: false,
		},
		readonly: {
			type: Boolean,
			default: false,
		},
	},
	emits: [
		'update:modelValue',
		'focus',
		'blur',
		'input',
	],
	methods: {
		focus(this: any): void
		{
			this.$refs.input?.focus();
		},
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
	`,
};
