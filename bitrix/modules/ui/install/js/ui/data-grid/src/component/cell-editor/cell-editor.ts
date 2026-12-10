import { Loc, Type } from 'main.core';
import { type DatePicker } from 'ui.date-picker';
import { type Dialog as EntityDialog } from 'ui.entity-selector';
import { BInput, InputDesign, InputSize } from 'ui.system.input.vue';
import { BMenu } from 'ui.system.menu.vue';
import { defineComponent, type PropType } from 'ui.vue3';

import { CellType, GRID_CONTEXT_KEY } from '../../const/const';
import { saveCell } from '../../feature/update-cell/update-cell';
import {
	getColumnLines,
	getColumnMeta,
	getEditorPlace,
	isTitleOfThreeLines,
	type EditorKind,
	type EditorPlace,
} from '../../lib/cell-type/cell-type';
import { toDeadlineValue } from '../../lib/edit-value/edit-value';
import { showEditorDatePicker, showEditorUserDialog } from '../../lib/editor-popup/editor-popup';
import { loadExtension, type DatePickerExports, type EntitySelectorExports } from '../../lib/load-extension/load-extension';
import { releaseFocus } from '../../lib/focus/release-focus';
import { createPendingTracker, type PendingTracker } from '../../lib/pending/pending';
import { type GridMenuItem, type GridMenuOptions } from '../../lib/menu-options/menu-options';
import {
	getCultureSeparators,
	parseNumber,
	readSeparators,
	type NumberSeparators,
	writeNumber,
} from '../../lib/number-input/number-input';
import { useGridStore } from '../../model/grid/grid';
import {
	type CellValue,
	type DeadlineValue,
	type EditValue,
	type EnumOption,
	type EnumValue,
	type GridColumn,
	type GridContext,
	type GridRow,
	type LinkValue,
	type MoneyPart,
	type MoneyValue,
	type PercentValue,
	type UserValue,
} from '../../model/grid/types';
import { GridCell } from '../grid-cell/grid-cell';

import './cell-editor.css';

/**
 * The editor of one cell, picked by the type of its column. Inputs live in the cell itself;
 * a date, a variant and a person are chosen in the standard popups bound to the cell.
 */
const EXPANDED_MIN_ROWS = 1;
const EXPANDED_MAX_ROWS = 6;
// ui.system.input renders a textarea for two rows and more: the box asks for two and then sets the rows
// of the textarea itself (fitRows), so that a short text takes one line.
const TEXTAREA_ROWS = 2;

export const CellEditor = defineComponent({
	name: 'UiDataGridCellEditor',
	components: {
		BInput,
		BMenu,
		GridCell,
	},
	inject: {
		context: { from: GRID_CONTEXT_KEY },
	},
	props: {
		row: {
			type: Object as PropType<GridRow>,
			required: true,
		},
		column: {
			type: Object as PropType<GridColumn>,
			required: true,
		},
	},
	setup()
	{
		const grid = useGridStore();

		return {
			grid,
			cell: grid.editingCell,
			byKeyboard: Boolean(grid.editingCell?.byKeyboard),
			popups: {
				picker: null as DatePicker | null,
				dialog: null as EntityDialog | null,
				tracker: null as PendingTracker | null,
			},
			InputDesign,
			InputSize,
			TEXTAREA_ROWS,
		};
	},
	data()
	{
		return {
			draft: this.getInitialDraft(),
			currency: (this.row.values[this.column.id] as MoneyValue | null)?.currency
				?? this.column.currencies?.[0]?.id
				?? '',
			error: '',
			isCurrencyMenuShown: false,
			isDone: false,
			isMounted: false,
			/** The popup of the editor loads long enough to show it. */
			isPopupLoading: false,
			alignsToEnd: false,
			currencyWidth: 0,
			boxHeight: 0,
		};
	},
	computed: {
		kind(): EditorKind | null
		{
			return getColumnMeta(this.column).editor;
		},
		value(): CellValue
		{
			return this.row.values[this.column.id] ?? null;
		},
		place(): EditorPlace | null
		{
			return getEditorPlace(this.column);
		},
		isInline(): boolean
		{
			return this.place === 'field' || this.place === 'box';
		},
		/**
		 * A text opens over its cell as a box of several lines, wide enough to read and edit it
		 * anywhere, as spreadsheets expand a cell being edited.
		 */
		isExpanded(): boolean
		{
			return this.place === 'box';
		},
		editorClasses(): { [className: string]: boolean }
		{
			return {
				'--inline': this.isInline && !this.isExpanded,
				'--expanded': this.isExpanded,
				'--align-end': this.alignsToEnd,
				'--money': this.kind === 'money',
				// The place the box leaves keeps the gaps a name of three lines has between its lines.
				'--title-three-lines': this.isExpanded && isTitleOfThreeLines(this.column),
			};
		},
		/** What the editor measures of itself once: the width of the currency and the height the box opened with. */
		fieldStyle(): { [property: string]: string }
		{
			const style: { [property: string]: string } = {};
			if (this.currencyWidth > 0)
			{
				style['--ui-data-grid-editor-currency-width'] = `${this.currencyWidth}px`;
			}

			if (this.boxHeight > 0)
			{
				style['--ui-data-grid-editor-box-height'] = `${this.boxHeight}px`;
			}

			return style;
		},
		/** A line break belongs to a text of several lines; a name keeps to one. */
		allowsLineBreaks(): boolean
		{
			return this.isExpanded && this.column.type === CellType.Text && getColumnLines(this.column) > 1;
		},
		/** A deadline keeps its time when it has one; an empty one follows the view of its column. */
		isDeadline(): boolean
		{
			return this.column.type === CellType.Deadline;
		},
		withTime(): boolean
		{
			if (this.isDeadline)
			{
				return (this.value as DeadlineValue | null)?.withTime ?? this.column.view === 'datetime';
			}

			return this.kind === 'datetime';
		},
		/** The options of the column the row allows, such as the statuses a task may move to, and the current one. */
		allowedOptions(): EnumOption[]
		{
			const current = (this.value as EnumValue | null)?.id;
			const allowed = this.row.options?.[this.column.id];
			const options = this.column.options ?? [];
			if (!allowed)
			{
				return options;
			}

			return options.filter((option: EnumOption): boolean => option.id === current || allowed.includes(option.id));
		},
		enumMenuOptions(): GridMenuOptions
		{
			const current = (this.value as EnumValue | null)?.id;

			return {
				bindElement: this.getCellNode(),
				items: this.allowedOptions.map((option: EnumOption): GridMenuItem => ({
					id: `ui-data-grid-editor-option-${option.id}`,
					title: option.text,
					isSelected: option.id === current,
					onClick: (): void => this.commit(option.id, { ...option }),
				})),
			};
		},
		currencyMenuOptions(): GridMenuOptions
		{
			return {
				bindElement: this.$refs.currencyButton as HTMLElement,
				items: (this.column.currencies ?? []).map((currency) => ({
					id: `ui-data-grid-editor-currency-${currency.id}`,
					title: currency.title,
					isSelected: currency.id === this.currency,
					onClick: (): void => {
						this.currency = currency.id;
						void this.$nextTick((): void => this.measureCurrency());
					},
				})),
			};
		},
	},
	created(): void
	{
		this.popups.tracker = createPendingTracker((key: string, isShown: boolean): void => {
			this.isPopupLoading = isShown;
		});
	},
	mounted(): void
	{
		// Popups bind to the cell, which the editor reaches through its own element only now.
		this.isMounted = true;
		if (this.isInline)
		{
			// A cell half out of the frame must not drag the table sideways when its input takes focus.
			const input = (this.$el as HTMLElement).querySelector<HTMLInputElement | HTMLTextAreaElement>('input, textarea');
			input?.focus({ preventScroll: true });
			if (this.isExpanded && input)
			{
				// A text is edited where it ends, not replaced: the caret goes to the end.
				input.setSelectionRange(input.value.length, input.value.length);
				this.fitRows();
				this.alignsToEnd = this.overflowsViewport();
				// The box opens in the middle of the row and keeps its top as it grows with the text.
				this.boxHeight = (this.$refs.field as HTMLElement).offsetHeight;
			}
			else
			{
				input?.select();
			}

			this.measureCurrency();
		}
		else if (this.kind === 'date' || this.kind === 'datetime')
		{
			this.openDatePicker();
		}
		else if (this.kind === 'user')
		{
			this.openUserDialog();
		}
	},
	beforeUnmount(): void
	{
		// Another cell opened its editor or the row left the list: a typed value is saved as on leaving
		// the field, anything else is given up. A destroyed popup tells nothing on its own.
		if (!this.isDone && this.isInline)
		{
			this.commitDraft();
		}

		if (!this.isDone)
		{
			this.cancel();
		}

		this.popups.tracker?.stop();
		this.popups.picker?.destroy();
		this.popups.dialog?.destroy();
		if (!this.byKeyboard)
		{
			releaseFocus(this.getCellNode());
		}
	},
	methods: {
		getInitialDraft(): string
		{
			const value = this.row.values[this.column.id] ?? null;
			if (Type.isNil(value))
			{
				return '';
			}

			if (this.column.type === CellType.Money)
			{
				return writeNumber((value as MoneyValue).amount, this.getSeparators());
			}

			const number = this.getNumber();
			if ((this.column.type === CellType.Number || this.column.type === CellType.Percent) && number !== null)
			{
				return writeNumber(number, this.getSeparators());
			}

			if (Type.isPlainObject(value))
			{
				return (value as LinkValue).text ?? '';
			}

			return String(value);
		},
		/** The number a number or a percent cell holds. */
		getNumber(): number | null
		{
			const value = this.row.values[this.column.id] ?? null;
			if (Type.isPlainObject(value))
			{
				return (value as PercentValue).value ?? null;
			}

			return Type.isNumber(value) ? value as number : null;
		},
		/**
		 * The marks a number is typed with: those of the culture, and for a sum those it is shown with,
		 * since a currency writes its sums its own way.
		 */
		getSeparators(): NumberSeparators
		{
			const culture = getCultureSeparators();
			const money = this.row.values[this.column.id] as MoneyValue | null;
			if (this.column.type !== CellType.Money || !Type.isNumber(money?.amount))
			{
				return culture;
			}

			const parts = (money as MoneyValue).parts?.filter((part: MoneyPart): boolean => !part.currency) ?? [];
			const shown = parts.length > 0 ? parts.map((part: MoneyPart): string => part.text).join('') : (money as MoneyValue).text;

			return readSeparators(shown ?? '', (money as MoneyValue).amount, culture);
		},
		getCellNode(): HTMLElement
		{
			return ((this.$el as HTMLElement).closest('td') ?? this.$el) as HTMLElement;
		},
		commit(value: EditValue, optimistic?: CellValue): void
		{
			if (this.isDone)
			{
				return;
			}

			this.isDone = true;
			this.grid.stopEditing(this.cell);
			void saveCell(this.grid, (this.context as GridContext).dataSource, {
				rowId: this.row.id,
				columnId: this.column.id,
				value,
				optimistic,
			});
		},
		cancel(): void
		{
			this.isDone = true;
			this.grid.stopEditing(this.cell);
		},
		commitDraft(): void
		{
			const draft = this.draft.trim();
			if (this.kind === 'text')
			{
				this.commitText(draft);

				return;
			}

			const amount = parseNumber(draft, this.getSeparators());
			const money = this.kind === 'money' ? this.value as MoneyValue | null : null;
			// A sum is never saved empty: the source would take it for zero or refuse it.
			const isCleared = amount === null && Type.isNumber(money?.amount);
			if (Number.isNaN(amount) || !Number.isFinite(amount ?? 0) || isCleared)
			{
				this.error = Loc.getMessage('UI_DATA_GRID_INVALID_NUMBER') ?? '';

				return;
			}

			if (this.kind === 'number')
			{
				this.commitNumber(amount);
			}
			else
			{
				this.commitMoney(amount, money);
			}
		},
		commitText(draft: string): void
		{
			if (draft === this.getInitialDraft())
			{
				this.cancel();

				return;
			}

			const optimistic = Type.isPlainObject(this.value) ? { ...(this.value as LinkValue), text: draft } : draft;
			this.commit(draft, optimistic);
		},
		/** An empty cell left empty stays so, and the same sum is not saved again. */
		commitMoney(amount: number | null, money: MoneyValue | null): void
		{
			if (amount === null || (amount === money?.amount && this.currency === money?.currency))
			{
				this.cancel();

				return;
			}

			this.commit({ amount, currency: this.currency });
		},
		/** The same number is not saved again: a source may take a save for a change made by hand. */
		commitNumber(amount: number | null): void
		{
			if (amount === this.getNumber())
			{
				this.cancel();

				return;
			}

			this.commit(amount, amount);
		},
		/** The amount stops short of the currency at the end of the field: measured on opening and on a change of it. */
		measureCurrency(): void
		{
			const currency = this.$refs.currency as HTMLElement | undefined;
			this.currencyWidth = currency?.offsetWidth ?? 0;
		},
		/** A box wider than the room left to the right of its cell opens to the left instead. */
		overflowsViewport(): boolean
		{
			const field = this.$refs.field as HTMLElement;
			const viewport = field.closest('.ui-data-grid__viewport');
			if (!viewport)
			{
				return false;
			}

			return field.getBoundingClientRect().right > viewport.getBoundingClientRect().right;
		},
		/**
		 * The box takes the lines of its text, from one up to a few, and scrolls after that. The rows are set
		 * on the textarea itself: the prop of ui.system.input stays at two, so a render never puts them back.
		 */
		fitRows(): void
		{
			const textarea = (this.$el as HTMLElement).querySelector('textarea');
			if (!textarea)
			{
				return;
			}

			const style = getComputedStyle(textarea);
			const lineHeight = Number.parseFloat(style.lineHeight) || 20;
			const padding = (Number.parseFloat(style.paddingTop) || 0) + (Number.parseFloat(style.paddingBottom) || 0);
			textarea.rows = 1;
			// The height of the text comes in whole pixels and the line in fractions of one: the lines are rounded.
			const needed = Math.round((textarea.scrollHeight - padding) / lineHeight);
			textarea.rows = Math.min(EXPANDED_MAX_ROWS, Math.max(EXPANDED_MIN_ROWS, needed));
		},
		handleInput(): void
		{
			this.error = '';
			if (this.isExpanded)
			{
				void this.$nextTick((): void => this.fitRows());
			}
		},
		handleKeydown(event: KeyboardEvent): void
		{
			// The keys that confirm a word of an input method belong to it, not to the editor.
			if (event.isComposing || event.keyCode === 229)
			{
				return;
			}

			if (event.key === 'Enter' && event.shiftKey && this.allowsLineBreaks)
			{
				return;
			}

			if (event.key === 'Enter' && this.isInline)
			{
				event.preventDefault();
				this.commitDraft();
			}
			else if (event.key === 'Escape')
			{
				// A slider closes on an Escape that reaches its window.
				event.preventDefault();
				event.stopPropagation();
				this.cancel();
			}
		},
		handleFocusOut(event: FocusEvent): void
		{
			if (!this.isInline || this.isCurrencyMenuShown || this.isDone)
			{
				return;
			}

			if (!(this.$el as HTMLElement).contains(event.relatedTarget as Node | null))
			{
				this.commitDraft();
			}
		},
		handleCurrencyMenuClose(): void
		{
			this.isCurrencyMenuShown = false;
			(this.$el as HTMLElement).querySelector('input')?.focus();
		},
		handleEnumMenuClose(): void
		{
			if (!this.isDone)
			{
				this.cancel();
			}
		},
		/**
		 * The extension of a popup is loaded on its first opening: the cell stays tinted as edited and,
		 * when the load takes long enough to be noticed, shows the wait in the place of its pencil.
		 */
		loadPopup<T>(name: string): Promise<T>
		{
			return this.popups.tracker?.run('popup', (): Promise<T> => loadExtension<T>(name)) ?? loadExtension<T>(name);
		},
		/** A picker that did not load leaves the editor. */
		openDatePicker(): void
		{
			this.loadPopup<DatePickerExports>('ui.date-picker')
				.then((extension: DatePickerExports): void => {
					if (!this.isDone)
					{
						this.showDatePicker(extension);
					}
				})
				.catch((): void => {
					if (!this.isDone)
					{
						this.cancel();
					}
				});
		},
		showDatePicker(extension: DatePickerExports): void
		{
			const withTime = this.withTime;
			const raw = this.value as number | { value: number | null } | null;
			this.popups.picker = showEditorDatePicker(extension, {
				target: this.getCellNode(),
				seconds: Type.isPlainObject(raw) ? (raw as { value: number | null }).value : raw as number | null,
				withTime,
				onPick: (seconds: number): void => {
					this.commit(seconds, this.isDeadline ? toDeadlineValue(seconds, withTime, this.value) : seconds);
				},
				onCancel: (): void => {
					if (!this.isDone)
					{
						this.cancel();
					}
				},
			});
		},
		openUserDialog(): void
		{
			this.loadPopup<EntitySelectorExports>('ui.entity-selector')
				.then(({ Dialog }): void => {
					if (!this.isDone)
					{
						this.showUserDialog(Dialog);
					}
				})
				.catch((): void => {
					if (!this.isDone)
					{
						this.cancel();
					}
				});
		},
		showUserDialog(Dialog: EntitySelectorExports['Dialog']): void
		{
			this.popups.dialog = showEditorUserDialog(Dialog, {
				target: this.getCellNode(),
				current: this.value as UserValue | null,
				onPick: (user: UserValue): void => this.commit(user.id, user),
				onCancel: (): void => {
					if (!this.isDone)
					{
						this.cancel();
					}
				},
			});
		},
	},
	template: `
		<div
			class="ui-data-grid-cell-editor"
			:class="editorClasses"
			:aria-busy="isPopupLoading || null"
			data-testid="ui-data-grid-cell-editor"
			@keydown="handleKeydown"
			@focusout="handleFocusOut"
		>
			<div v-if="isInline" ref="field" class="ui-data-grid-cell-editor__field" :style="fieldStyle">
				<BInput
					v-model="draft"
					:size="InputSize.Md"
					:design="InputDesign.LightGrey"
					:error="error"
					:rowsQuantity="isExpanded ? TEXTAREA_ROWS : 1"
					resize="none"
					stretched
					@input="handleInput"
				/>
				<span v-if="kind === 'money'" ref="currency" class="ui-data-grid-cell-editor__currency">
					<button
						ref="currencyButton"
						type="button"
						class="ui-btn --air ui-btn-xs --style-plain-no-accent ui-btn-no-caps ui-btn-dropdown"
						aria-haspopup="menu"
						data-testid="ui-data-grid-editor-currency"
						@mousedown.prevent
						@click="isCurrencyMenuShown = true"
					><span class="ui-btn-text"><span class="ui-btn-text-inner">{{ currency }}</span></span></button>
				</span>
				<BMenu v-if="isCurrencyMenuShown" :options="currencyMenuOptions" @close="handleCurrencyMenuClose"/>
			</div>
			<template v-else>
				<GridCell :column="column" :value="value" :rowId="row.id" :saving="grid.isSaving(row.id, column.id)"/>
				<span v-if="isPopupLoading" class="ui-data-grid-cell-editor__loader" aria-hidden="true">
					<span class="ui-btn --air ui-btn-sm ui-btn-collapsed --style-plain-no-accent ui-btn-wait"/>
				</span>
				<BMenu v-if="kind === 'enum' && isMounted" :options="enumMenuOptions" @close="handleEnumMenuClose"/>
			</template>
		</div>
	`,
});
