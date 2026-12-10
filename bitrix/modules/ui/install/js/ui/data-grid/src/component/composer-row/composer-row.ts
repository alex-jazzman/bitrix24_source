import { Loc, Text } from 'main.core';
import { Outline } from 'ui.icon-set.api.core';
import 'ui.icon-set.outline';
import { Center } from 'ui.notification';
import { Checkbox, CheckboxSize } from 'ui.system.checkbox.vue';
import { BInput, InputDesign, InputSize } from 'ui.system.input.vue';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import { defineComponent, type PropType } from 'ui.vue3';

import { GRID_CONTEXT_KEY } from '../../const/const';
import { createRow } from '../../feature/add-row/add-row';
import { getColumnLines, getColumnMeta } from '../../lib/cell-type/cell-type';
import { getStickyOffsetVariable } from '../../lib/column-layout/column-layout';
import { toCellValue } from '../../lib/edit-value/edit-value';
import { getGroupTitle } from '../../lib/group-key/group-key';
import { hint } from '../../lib/hint/hint';
import { vHint } from '../../lib/hint/v-hint';
import { useGridStore } from '../../model/grid/grid';
import {
	type CellValue,
	type ComposerEntry,
	type EditValue,
	type GridColumn,
	type GridContext,
	type GridDraftFields,
	type GridGroup,
	type GridRow,
} from '../../model/grid/types';
import { ComposerField } from '../composer-field/composer-field';
import { GridCell } from '../grid-cell/grid-cell';

import './composer-row.css';

/**
 * What a cell of the composer holds: the name the row is made of, a field of the type of its column, a checkbox,
 * the value of the group the row goes to, or nothing for a type a new row is not given a value of.
 */
type ComposerCellKind = 'quick' | 'field' | 'toggle' | 'group' | 'empty';

type ComposerCell = {
	column: GridColumn,
	kind: ComposerCellKind,
	classes: { [className: string]: boolean },
	style: { [property: string]: string },
};

/**
 * The composer of a new row: a row as high as the rows of values, on the pale blue of a draft, with a field under
 * the title of each column, all of them at once. Enter in any field creates the row of the fields filled and keeps
 * the composer open and empty for the next one; Escape closes it, as its cross does. The values stay here until
 * then, the source creates the row and the grid shows it where it belongs (feature/add-row).
 */
export const ComposerRow = defineComponent({
	name: 'UiDataGridComposerRow',
	directives: {
		hint: vHint,
	},
	components: {
		BInput,
		Checkbox,
		ComposerField,
		GridCell,
		UiButton,
	},
	inject: {
		context: { from: GRID_CONTEXT_KEY },
	},
	props: {
		entry: {
			type: Object as PropType<ComposerEntry>,
			required: true,
		},
		rowIndex: {
			type: Number,
			default: 0,
		},
	},
	setup()
	{
		return {
			grid: useGridStore(),
			hint,
			AirButtonStyle,
			ButtonSize,
			CheckboxSize,
			InputDesign,
			InputSize,
			Outline,
		};
	},
	data()
	{
		return {
			/** The name typed into the field of the quick column. */
			text: '',
			/** The values of the other fields and what their cells show for them, by the columns. */
			values: {} as { [columnId: string]: EditValue },
			display: {} as { [columnId: string]: CellValue },
			/** The fields holding a number the culture does not read. */
			invalid: {} as { [columnId: string]: boolean },
			/** The fields are made anew, empty, once a row is created. */
			resetKey: 0,
			isSaving: false,
		};
	},
	computed: {
		quickColumnId(): string | null
		{
			return (this.context as GridContext).quickAdd?.columnId ?? null;
		},
		placeholder(): string
		{
			const quickAdd = (this.context as GridContext).quickAdd;
			if (quickAdd?.placeholder)
			{
				return quickAdd.placeholder;
			}

			const column = this.grid.columns.find((item: GridColumn): boolean => item.id === quickAdd?.columnId);

			return column?.title ?? Loc.getMessage('UI_DATA_GRID_COMPOSER_PLACEHOLDER') ?? '';
		},
		/**
		 * Where the row goes, when it is not the list itself: a group or the children of a row. The screen shows it by
		 * the cell of the group and by the step of the tree; the name of the row tells it.
		 */
		placeText(): string
		{
			const { group, parentId } = this.entry.composer;
			if (group !== undefined)
			{
				const column = this.grid.columns.find((item: GridColumn): boolean => item.id === this.grid.grouping?.columnId);
				const empty = column?.emptyGroupTitle ?? Loc.getMessage('UI_DATA_GRID_EMPTY_GROUP') ?? '';

				const title = getGroupTitle(this.groupValue, empty, column?.type);

				return Loc.getMessage('UI_DATA_GRID_COMPOSER_IN_GROUP', { '#GROUP#': title }) ?? '';
			}

			if (parentId !== undefined)
			{
				const row = this.grid.rows.find((item: GridRow): boolean => String(item.id) === String(parentId));

				return Loc.getMessage('UI_DATA_GRID_COMPOSER_CHILD', {
					'#ROW#': getGroupTitle(row?.values[this.quickColumnId ?? ''] ?? null, String(parentId)),
				}) ?? '';
			}

			return '';
		},
		/** The value of the group the row goes to, which its cell shows; null out of a group. */
		groupValue(): CellValue
		{
			const key = this.entry.composer.group;
			if (key === undefined)
			{
				return null;
			}

			return this.grid.groups.find((item: GridGroup): boolean => item.key === key)?.value ?? null;
		},
		/** The first column of the values holds the level of the row in the tree, as in a row of values. */
		treeColumnId(): string | null
		{
			return this.grid.isTree ? (this.grid.visibleColumns[0]?.id ?? null) : null;
		},
		cells(): ComposerCell[]
		{
			return this.grid.visibleColumns.map((column: GridColumn): ComposerCell => this.getCell(column));
		},
	},
	watch: {
		/**
		 * A field goes with its column the user hides, and what was put in it with the field: shown again, it comes
		 * empty and sends nothing, as it looks.
		 */
		'grid.visibleColumns': function(columns: GridColumn[]): void
		{
			const shown = new Set(columns.map((column: GridColumn): string => column.id));
			const keepShown = <T>(byColumn: { [columnId: string]: T }): { [columnId: string]: T } => {
				return Object.fromEntries(Object.entries(byColumn).filter(([columnId]): boolean => shown.has(columnId)));
			};
			this.values = keepShown(this.values);
			this.display = keepShown(this.display);
			this.invalid = keepShown(this.invalid);
		},
		/** The composer moved to another place (startAdding): what is typed stays, the focus goes back to the name. */
		'entry.composer': function(): void
		{
			void this.$nextTick((): void => this.focusTitle(true));
		},
	},
	mounted(): void
	{
		this.focusTitle(true);
	},
	methods: {
		getCellKind(column: GridColumn): ComposerCellKind
		{
			if (column.id === this.quickColumnId)
			{
				return 'quick';
			}

			if (this.entry.composer.group !== undefined && column.id === this.grid.grouping?.columnId)
			{
				return 'group';
			}

			// A column the user does not change has no field: its value comes from the source, as an id or an author.
			const editor = getColumnMeta(column).editor;
			if (!column.editable || column.multiple || editor === null)
			{
				return 'empty';
			}

			return editor === 'toggle' ? 'toggle' : 'field';
		},
		/**
		 * A cell stands as the cell of its column in a row of values: pinned with it, a step of the tree deeper. A
		 * field takes the paddings that keep the row as high as a row of values; the other cells those of their type.
		 */
		getCell(column: GridColumn): ComposerCell
		{
			const kind = this.getCellKind(column);
			const meta = getColumnMeta(column);
			const isMultiline = getColumnLines(column) > 1;
			const isField = kind === 'quick' || kind === 'field';
			const style: { [property: string]: string } = { '--ui-data-grid-lines': String(getColumnLines(column)) };
			const pinnedIndex = this.grid.pinnedIndexes[column.id];
			if (pinnedIndex !== undefined)
			{
				style['--ui-data-grid-sticky-offset'] = `var(${getStickyOffsetVariable(pinnedIndex)})`;
			}

			if (column.id === this.treeColumnId)
			{
				style['--ui-data-grid-tree-level'] = String(this.entry.level);
			}

			return {
				column,
				kind,
				classes: {
					'--field': isField,
					'--pinned': this.grid.isPinned(column.id),
					'--tree': column.id === this.treeColumnId,
					'--special': meta.tall && !isMultiline,
					'--multiline': isMultiline && !isField,
					'--align-right': meta.align === 'right',
				},
				style,
			};
		},
		getInput(columnId: string): HTMLInputElement | null
		{
			return (this.$el as HTMLElement).querySelector<HTMLInputElement>(`[data-column-id="${CSS.escape(columnId)}"] input`);
		},
		focusTitle(scroll: boolean = false): void
		{
			const input = this.quickColumnId === null ? null : this.getInput(this.quickColumnId);
			if (scroll)
			{
				input?.scrollIntoView({ block: 'nearest' });
			}

			input?.focus({ preventScroll: true });
		},
		setValue(column: GridColumn, value: EditValue, shown?: CellValue): void
		{
			this.values[column.id] = value;
			this.display[column.id] = shown === undefined ? toCellValue(column, value, null) : shown;
		},
		setInvalid(column: GridColumn, isInvalid: boolean): void
		{
			this.invalid[column.id] = isInvalid;
		},
		/** A checkbox keeps its state while the row is created. */
		handleToggleClick(event: MouseEvent): void
		{
			if (this.isSaving)
			{
				event.preventDefault();
			}
		},
		/** The values of the fields filled and what their cells show, for the source to make the row of. */
		getFields(text: string): GridDraftFields
		{
			const fields: GridDraftFields = { values: {}, display: {} };
			this.cells.forEach((cell: ComposerCell): void => {
				const id = cell.column.id;
				if (cell.kind === 'quick')
				{
					fields.values[id] = text;
					fields.display[id] = toCellValue(cell.column, text, null);
				}
				else if ((cell.kind === 'field' || cell.kind === 'toggle') && this.values[id] !== undefined && this.values[id] !== null)
				{
					fields.values[id] = this.values[id];
					fields.display[id] = this.display[id] ?? toCellValue(cell.column, this.values[id], null);
				}
			});

			return fields;
		},
		/** The composer stays where it is, empty, for the next row; the value of its group stays with it. */
		reset(): void
		{
			this.text = '';
			this.values = {};
			this.display = {};
			this.invalid = {};
			this.resetKey += 1;
		},
		async submit(): Promise<void>
		{
			const context = this.context as GridContext;
			if (this.isSaving || !context.quickAdd || this.quickColumnId === null)
			{
				return;
			}

			const text = this.text.trim();
			if (text === '')
			{
				this.focusTitle();

				return;
			}

			// A number the culture does not read stops the row: the field shows why.
			const invalid = this.cells.find((cell: ComposerCell): boolean => this.invalid[cell.column.id] === true);
			if (invalid)
			{
				this.getInput(invalid.column.id)?.focus();

				return;
			}

			this.isSaving = true;
			try
			{
				const outcome = await createRow(this.grid, context.dataSource, this.getFields(text), this.entry.composer);
				this.reset();
				if (outcome)
				{
					context.rowAdded(outcome);
				}
			}
			catch (error)
			{
				const message = error instanceof Error && error.message ? error.message : Loc.getMessage('UI_DATA_GRID_ADD_ERROR');
				Center.notify({ content: Text.encode(message ?? ''), autoHideDelay: 5000 });
			}
			finally
			{
				this.isSaving = false;
				void this.$nextTick((): void => this.focusTitle());
			}
		},
		close(): void
		{
			this.grid.setComposer(null);
		},
		/**
		 * Enter in any field creates the row; a button keeps its own Enter: the cross closes the composer, the currency
		 * opens its menu. Escape closes the composer: a field with its popup open has stopped it already.
		 */
		handleKeydown(event: KeyboardEvent): void
		{
			// The keys that confirm a word of an input method belong to it, not to the composer.
			if (event.isComposing || event.keyCode === 229)
			{
				return;
			}

			if (event.key === 'Enter')
			{
				if ((event.target as HTMLElement).closest('button, a') !== null)
				{
					return;
				}

				event.preventDefault();
				void this.submit();
			}
			else if (event.key === 'Escape')
			{
				// A slider closes on an Escape that reaches its window.
				event.preventDefault();
				event.stopPropagation();
				this.close();
			}
		},
	},
	template: `
		<tr
			class="ui-data-grid-table__row ui-data-grid-composer-row"
			:aria-rowindex="rowIndex + 2"
			:aria-label="placeText || null"
			:aria-busy="isSaving ? 'true' : null"
			data-testid="ui-data-grid-composer"
			@keydown="handleKeydown"
		>
			<td v-if="grid.hasDragColumn" class="ui-data-grid-table__cell --service --drag"/>
			<td v-if="grid.hasCheckboxColumn" class="ui-data-grid-table__cell --service --checkbox"/>
			<td v-if="grid.hasActionsColumn" class="ui-data-grid-table__cell --service --actions">
				<span
					v-hint="hint(loc('UI_DATA_GRID_COMPOSER_CANCEL'))"
					class="ui-data-grid-composer-row__cancel ui-data-grid__icon-button"
					data-ui-tooltip=""
				>
					<UiButton
						:text="loc('UI_DATA_GRID_COMPOSER_CANCEL')"
						:leftIcon="Outline.CROSS_M"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.PLAIN_NO_ACCENT"
						:dataset="{ testid: 'ui-data-grid-composer-cancel' }"
						collapsed
						@click="close"
					/>
				</span>
			</td>
			<td
				v-for="cell in cells"
				:key="cell.column.id"
				class="ui-data-grid-table__cell ui-data-grid-composer-row__cell"
				:class="cell.classes"
				:style="cell.style"
				:data-column-id="cell.column.id"
				:data-testid="cell.kind === 'quick' ? 'ui-data-grid-composer-title' : null"
			>
				<BInput
					v-if="cell.kind === 'quick'"
					v-model="text"
					:size="InputSize.Md"
					:design="InputDesign.LightGrey"
					:placeholder="placeholder"
					:ariaLabel="placeholder"
					:readonly="isSaving"
					stretched
				/>
				<ComposerField
					v-else-if="cell.kind === 'field'"
					:key="cell.column.id + ':' + resetKey"
					:column="cell.column"
					:busy="isSaving"
					@change="(value, shown) => setValue(cell.column, value, shown)"
					@invalid="setInvalid(cell.column, $event)"
				/>
				<div v-else-if="cell.kind === 'toggle'" class="ui-data-grid-cell --center">
					<Checkbox
						:key="cell.column.id + ':' + resetKey"
						:modelValue="values[cell.column.id] === true"
						:size="CheckboxSize.Md"
						:aria-label="cell.column.title"
						@update:modelValue="setValue(cell.column, $event)"
						@click="handleToggleClick"
					/>
				</div>
				<div v-else-if="cell.kind === 'group'" class="ui-data-grid-composer-row__group" inert>
					<GridCell v-if="groupValue !== null" :column="cell.column" :value="groupValue" rowId="composer"/>
				</div>
			</td>
		</tr>
	`,
});
