import { Loc, Type } from 'main.core';
import { type DatePicker } from 'ui.date-picker';
import { type Dialog as EntityDialog } from 'ui.entity-selector';
import { BInput, InputDesign, InputSize } from 'ui.system.input.vue';
import { BMenu } from 'ui.system.menu.vue';
import { defineComponent, type PropType } from 'ui.vue3';

import { getColumnMeta, type EditorKind } from '../../lib/cell-type/cell-type';
import { formatDate } from '../../lib/date-format/date-format';
import { toCellValue } from '../../lib/edit-value/edit-value';
import { showEditorDatePicker, showEditorUserDialog } from '../../lib/editor-popup/editor-popup';
import { loadExtension, type DatePickerExports, type EntitySelectorExports } from '../../lib/load-extension/load-extension';
import { type GridMenuItem, type GridMenuOptions } from '../../lib/menu-options/menu-options';
import { getCultureSeparators, parseNumber } from '../../lib/number-input/number-input';
import {
	type CellValue,
	type EditValue,
	type EnumOption,
	type GridColumn,
	type UserValue,
} from '../../model/grid/types';

import './composer-field.css';

/** The kinds of a value typed into the field itself; the others are chosen in a popup. */
const TYPED_KINDS: ReadonlySet<EditorKind> = new Set(['text', 'number', 'money']);

/**
 * A field of a new row, of the type of its column: a text, a number or a sum typed in, a date, a variant or a
 * person chosen in the popups the editors of the cells use. It saves nothing: it tells the composer its value and
 * what the cell shows for it (change), and whether a number typed in is one the culture does not read (invalid).
 * A choice opens its popup by a click, Space or Alt+Down; Escape closes an open popup and stops there.
 */
export const ComposerField = defineComponent({
	name: 'UiDataGridComposerField',
	components: {
		BInput,
		BMenu,
	},
	props: {
		column: {
			type: Object as PropType<GridColumn>,
			required: true,
		},
		/** The row is being created: the field keeps its value and opens no popup. */
		busy: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['change', 'invalid'],
	setup()
	{
		return {
			popups: {
				picker: null as DatePicker | null,
				dialog: null as EntityDialog | null,
				/** The popup was open as the pointer went down on the field: the click closes it, not opens it anew. */
				wasShown: false,
			},
			InputDesign,
			InputSize,
		};
	},
	data()
	{
		return {
			draft: '',
			currency: this.column.currencies?.[0]?.id ?? '',
			/** The value chosen in a popup and what its cell shows for it. */
			chosen: null as CellValue,
			error: '',
			isPopupShown: false,
			isCurrencyMenuShown: false,
			currencyWidth: 0,
		};
	},
	computed: {
		kind(): EditorKind | null
		{
			return getColumnMeta(this.column).editor;
		},
		isTyped(): boolean
		{
			return this.kind !== null && TYPED_KINDS.has(this.kind);
		},
		withTime(): boolean
		{
			return this.kind === 'datetime' || this.column.view === 'datetime';
		},
		/** What the field of a choice reads: the date, the name of the person, the variant. */
		choiceText(): string
		{
			const value = this.chosen;
			if (Type.isNil(value))
			{
				return '';
			}

			if (this.kind === 'date' || this.kind === 'datetime')
			{
				const seconds = Type.isPlainObject(value) ? (value as { value: number | null }).value : value as number;

				return Type.isNumber(seconds) ? formatDate(seconds as number, this.withTime) : '';
			}

			return (value as UserValue).name ?? (value as EnumOption).text ?? '';
		},
		enumMenuOptions(): GridMenuOptions
		{
			const current = (this.chosen as EnumOption | null)?.id;

			return {
				bindElement: this.$el as HTMLElement,
				items: (this.column.options ?? []).map((option: EnumOption): GridMenuItem => ({
					id: `ui-data-grid-composer-option-${option.id}`,
					title: option.text,
					isSelected: option.id === current,
					onClick: (): void => this.choose(option.id),
				})),
			};
		},
		currencyMenuOptions(): GridMenuOptions
		{
			return {
				bindElement: this.$refs.currencyButton as HTMLElement,
				items: (this.column.currencies ?? []).map((currency) => ({
					id: `ui-data-grid-composer-currency-${currency.id}`,
					title: currency.title,
					isSelected: currency.id === this.currency,
					onClick: (): void => {
						this.currency = currency.id;
						this.report();
						void this.$nextTick((): void => this.measureCurrency());
					},
				})),
			};
		},
	},
	watch: {
		/** A typed value is told as it is typed, not on the event of the input, which may come before the model. */
		draft: 'report',
	},
	mounted(): void
	{
		this.measureCurrency();
	},
	beforeUnmount(): void
	{
		this.popups.picker?.destroy();
		this.popups.dialog?.destroy();
	},
	methods: {
		/**
		 * A typed value is told as it is typed: a text, or a number the culture reads, null for an empty field. A
		 * number it does not read is told as wrong and shown so once the field is left.
		 */
		report(): void
		{
			const draft = this.draft.trim();
			if (this.kind === 'text')
			{
				this.emitValue(draft === '' ? null : draft);

				return;
			}

			const amount = parseNumber(draft, getCultureSeparators());
			const isWrong = Number.isNaN(amount) || !Number.isFinite(amount ?? 0);
			this.$emit('invalid', isWrong);
			if (isWrong)
			{
				return;
			}

			this.error = '';
			if (amount === null)
			{
				this.emitValue(null);
			}
			else
			{
				this.emitValue(this.kind === 'money' ? { amount, currency: this.currency } : amount);
			}
		},
		emitValue(value: EditValue, shown?: CellValue): void
		{
			this.$emit('change', value, shown === undefined ? toCellValue(this.column, value, null) : shown);
		},
		handleBlur(): void
		{
			const amount = this.kind === 'text' ? null : parseNumber(this.draft.trim(), getCultureSeparators());
			const isWrong = amount !== null && (Number.isNaN(amount) || !Number.isFinite(amount));
			this.error = isWrong ? (Loc.getMessage('UI_DATA_GRID_INVALID_NUMBER') ?? '') : '';
		},
		/** A value chosen in a popup: the popup closes and the focus comes back to the field. */
		choose(value: EditValue, shown?: CellValue): void
		{
			this.chosen = shown === undefined ? toCellValue(this.column, value, null) : shown;
			this.emitValue(value, this.chosen);
			this.closePopup();
		},
		openPopup(): void
		{
			if (this.busy || this.isPopupShown || this.isTyped)
			{
				return;
			}

			// The menu of the variants renders with the flag; a date and a person are loaded first.
			this.isPopupShown = true;
			if (this.kind === 'date' || this.kind === 'datetime')
			{
				loadExtension<DatePickerExports>('ui.date-picker')
					.then((extension: DatePickerExports): void => this.showDatePicker(extension))
					.catch((): void => this.closePopup());
			}
			else if (this.kind === 'user')
			{
				loadExtension<EntitySelectorExports>('ui.entity-selector')
					.then(({ Dialog }): void => this.showUserDialog(Dialog))
					.catch((): void => this.closePopup());
			}
		},
		showDatePicker(extension: DatePickerExports): void
		{
			// Closed while the picker loaded.
			if (!this.isPopupShown)
			{
				return;
			}

			const value = this.chosen;
			this.popups.picker = showEditorDatePicker(extension, {
				target: this.$el as HTMLElement,
				seconds: Type.isPlainObject(value) ? (value as { value: number | null }).value : value as number | null,
				withTime: this.withTime,
				onPick: (seconds: number): void => this.choose(seconds),
				onCancel: (): void => this.closePopup(),
			});
		},
		showUserDialog(Dialog: EntitySelectorExports['Dialog']): void
		{
			if (!this.isPopupShown)
			{
				return;
			}

			this.popups.dialog = showEditorUserDialog(Dialog, {
				target: this.$el as HTMLElement,
				current: this.chosen as UserValue | null,
				onPick: (user: UserValue): void => this.choose(user.id, user),
				onCancel: (): void => this.closePopup(),
			});
		},
		/** The popup goes once it has done with the event that closes it; the next opening makes a new one. */
		closePopup(): void
		{
			const { picker, dialog } = this.popups;
			const wasShown = this.isPopupShown;
			this.popups.picker = null;
			this.popups.dialog = null;
			this.isPopupShown = false;
			void this.$nextTick((): void => {
				picker?.destroy();
				dialog?.destroy();
				if (wasShown)
				{
					(this.$el as HTMLElement).querySelector('input')?.focus({ preventScroll: true });
				}
			});
		},
		handleMouseDown(): void
		{
			this.popups.wasShown = this.isPopupShown;
		},
		handleClick(): void
		{
			if (this.popups.wasShown)
			{
				this.popups.wasShown = false;
				this.closePopup();

				return;
			}

			this.openPopup();
		},
		/**
		 * An open popup or menu takes the keys from the composer: Escape closes it and stops there, Enter goes to
		 * it. Space and Alt+Down open the popup of a choice; a button of the field keeps its own keys.
		 */
		handleKeydown(event: KeyboardEvent): void
		{
			const isShown = this.isPopupShown || this.isCurrencyMenuShown;
			if ((event.key === 'Escape' || event.key === 'Enter') && isShown)
			{
				event.preventDefault();
				event.stopPropagation();
				if (event.key === 'Escape')
				{
					this.isCurrencyMenuShown = false;
					this.closePopup();
				}

				return;
			}

			const isButton = (event.target as HTMLElement).closest('button') !== null;
			if (!this.isTyped && !isButton && (event.key === ' ' || (event.key === 'ArrowDown' && event.altKey)))
			{
				event.preventDefault();
				this.openPopup();
			}
		},
		/** The amount stops short of the currency at the end of the field. */
		measureCurrency(): void
		{
			const currency = this.$refs.currency as HTMLElement | undefined;
			this.currencyWidth = currency?.offsetWidth ?? 0;
		},
		handleCurrencyMenuClose(): void
		{
			this.isCurrencyMenuShown = false;
			(this.$el as HTMLElement).querySelector('input')?.focus();
		},
	},
	template: `
		<div
			class="ui-data-grid-composer-field"
			:class="{ '--money': kind === 'money' }"
			:style="currencyWidth > 0 ? { '--ui-data-grid-composer-currency-width': currencyWidth + 'px' } : null"
			:data-testid="'ui-data-grid-composer-field-' + column.id"
			@keydown="handleKeydown"
		>
			<template v-if="isTyped">
				<BInput
					v-model="draft"
					:size="InputSize.Md"
					:design="InputDesign.LightGrey"
					:error="error"
					:ariaLabel="column.title"
					:readonly="busy"
					stretched
					@blur="handleBlur"
				/>
				<span v-if="kind === 'money'" ref="currency" class="ui-data-grid-composer-field__currency">
					<button
						ref="currencyButton"
						type="button"
						class="ui-btn --air ui-btn-xs --style-plain-no-accent ui-btn-no-caps ui-btn-dropdown"
						aria-haspopup="menu"
						:data-testid="'ui-data-grid-composer-currency-' + column.id"
						@mousedown.prevent
						@click="isCurrencyMenuShown = true"
					><span class="ui-btn-text"><span class="ui-btn-text-inner">{{ currency }}</span></span></button>
				</span>
				<BMenu v-if="isCurrencyMenuShown" :options="currencyMenuOptions" @close="handleCurrencyMenuClose"/>
			</template>
			<template v-else>
				<span class="ui-data-grid-composer-field__choice" @mousedown="handleMouseDown">
					<BInput
						:modelValue="choiceText"
						:size="InputSize.Md"
						:design="InputDesign.LightGrey"
						:ariaLabel="column.title"
						:active="isPopupShown"
						readonly
						dropdown
						stretched
						@click="handleClick"
					/>
				</span>
				<BMenu v-if="kind === 'enum' && isPopupShown" :options="enumMenuOptions" @close="closePopup"/>
			</template>
		</div>
	`,
});
