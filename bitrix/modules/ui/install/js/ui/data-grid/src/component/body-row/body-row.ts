import { Event, Loc } from 'main.core';
import { Outline } from 'ui.icon-set.api.core';
import 'ui.icon-set.outline';
import { CounterSize, CounterStyle } from 'ui.cnt';
import { Checkbox, CheckboxSize } from 'ui.system.checkbox.vue';
import { Counter as BCounter } from 'ui.vue3.components.counter';
import { defineComponent, type PropType } from 'ui.vue3';

import { vHint } from '../../lib/hint/v-hint';
import { CellType, GRID_CONTEXT_KEY, UserView } from '../../const/const';
import {
	getColumnLines,
	getColumnMeta,
	getColumnToolCount,
	getEditorPlace,
	type SkeletonShape,
} from '../../lib/cell-type/cell-type';
import { getStickyOffsetVariable } from '../../lib/column-layout/column-layout';
import { hint, type HintValue } from '../../lib/hint/hint';
import { isInteractiveTarget } from '../../lib/interactive-target/interactive-target';
import { createPendingTracker, type PendingTracker } from '../../lib/pending/pending';
import { afterScroll, isScrolling } from '../../lib/scroll-activity/scroll-activity';
import { getFilterItem, isFilterItemActive, toggleFilterItem } from '../../feature/filter-by-value/filter-by-value';
import {
	getQuickAction,
	getQuickActionIcon,
	getQuickActionTitle,
	isEmptyValue,
	runServerQuickAction,
} from '../../feature/quick-action/quick-action';
import { toggleRow as toggleTreeRow } from '../../feature/load-node/load-node';
import { toggleCellAction } from '../../feature/toggle-cell-action/toggle-cell-action';
import { getCellKey, useGridStore } from '../../model/grid/grid';
import {
	type CellAction,
	type CellCounter,
	type ColumnFilter,
	type FilterItem,
	type GridColumn,
	type GridContext,
	type GridRow,
	type QuickAction,
} from '../../model/grid/types';
import { CellEditor } from '../cell-editor/cell-editor';
import {
	CELL_COMPONENTS,
	CELL_CONSTANTS,
	CELL_DIRECTIVES,
	getCellTemplate,
	getCellView,
	getFitItems,
	getHiddenItems,
	getShownItems,
	openValueLink,
	runItemFilter,
	saveToggle,
	type CellContent,
	type ItemFilter,
} from '../grid-cell/cell-content';
import { FADE_DURATION } from '../grid-cell/grid-cell';
import { RowGrip } from '../row-grip/row-grip';
import { RowMenu } from '../row-menu/row-menu';
import {
	getSkeletonCellTemplate,
	getSkeletonContentClasses,
	getSkeletonLineWidths,
	getSkeletonShape,
	SKELETON_COMPONENTS,
	SKELETON_PILL_RADIUS,
} from '../skeleton-row/skeleton-cell';

import './body-row.css';

/** The quick action of an empty cell and its tool in a filled one are the same command: they wait as one. */
const QUICK_TOOL_KEY = 'quick';

type CellTool = {
	/** Unique in the cell: the kind, with the id of the action for an action of the row. */
	key: string,
	kind: 'quick' | 'edit' | 'action' | 'filter',
	icon: string,
	/** Names the tool for the screen reader and stays the same whether a switch is on or off. */
	label: string,
	/** The value of vHint, made with the tool: a new one on every render would update the hint of every tool. */
	hint: HintValue,
	/** A switch that is on: an action of the row, the filter the list is narrowed by. */
	active: boolean,
	/** The state of a switch for the screen reader; null for a command. */
	pressed: boolean | null,
	/** An action the row shows at all times, on or off. */
	always: boolean,
	testId: string,
	run: (anchor: HTMLElement, byKeyboard: boolean) => void | Promise<void>,
};

/** What a cell shows apart from the hover, the focus and the editor: its value as well (CellContent). */
type CellState = CellContent & {
	/** An empty cell shows its quick action in place of the value. */
	emptyAction: QuickAction | null,
	tools: CellTool[],
	/**
	 * Out of the cursor and the focus a cell keeps its tools from the first one that stays on screen to
	 * the edge: the ones among them that are off keep their places unseen, so each switch stands where
	 * the hover puts it.
	 */
	restingTools: CellTool[],
	/** The tools the cell keeps room for at its edge, so they cover nothing of the value. */
	toolRoom: number,
	counter: CellCounter | null,
	/** A counter after the value that the value draws in its own first line (CellTypeMeta.decorInValue). */
	isCounterInValue: boolean,
	/** The value draws what goes by its first line (CellTypeMeta.decorInValue), the arrow of the tree too. */
	isDecorInValue: boolean,
	multiline: boolean,
	editorInField: boolean,
	/** The placeholder of a cell whose value the row is still being asked for, as for a column turned on. */
	skeleton: SkeletonShape | null,
	classes: { [className: string]: boolean },
	style: { [property: string]: string },
};

/** The markup of an AIR button: a tool is a static one, not a component, as a row renders tens of them. */
const BUTTON_CLASS = 'ui-btn --air ui-btn-no-caps --with-icon';
const PLAIN_STYLE = '--style-plain-no-accent';
const TINTED_STYLE = '--style-tinted';

/** A counter that the value draws in its first line, in the slot of the renderer of the value. */
const COUNTER_IN_VALUE = `
	<template v-if="cell.isCounterInValue" #decor>
		<span
			class="ui-data-grid-body-row__counter"
			:data-testid="'ui-data-grid-counter-' + row.id + '-' + cell.column.id"
		>
			<BCounter :value="cell.counter.value" :style="counterStyle(cell.counter)" :size="CounterSize.SMALL"/>
		</span>
	</template>
`;

/** The arrow of a row with children, in the step of the tree before its value. */
const EXPANDER = `
	<button
		type="button"
		class="ui-data-grid-body-row__expander"
		:class="{ '--in-value': isExpanderInValue(cell) }"
		:aria-label="loc(isExpanded ? 'UI_DATA_GRID_COLLAPSE_ROW' : 'UI_DATA_GRID_EXPAND_ROW')"
		:aria-expanded="isExpanded"
		:data-testid="'ui-data-grid-expand-' + row.id"
		@mousedown.prevent
		@click.stop="toggleExpanded"
	><span class="ui-icon-set" :class="'--' + Outline.CHEVRON_DOWN_L"/></button>
`;

/** The arrow that the value draws by its own first line, in the slot of the renderer of the value. */
const EXPANDER_IN_VALUE = `<template v-if="isExpanderInValue(cell)" #lead>${EXPANDER}</template>`;

export const BodyRow = defineComponent({
	name: 'UiDataGridBodyRow',
	components: {
		...CELL_COMPONENTS,
		...SKELETON_COMPONENTS,
		BCounter,
		CellEditor,
		Checkbox,
		RowGrip,
		RowMenu,
	},
	// The values of the cells are drawn by the row itself, not by a component for each of them.
	directives: {
		...CELL_DIRECTIVES,
		hint: vHint,
	},
	inject: {
		context: { from: GRID_CONTEXT_KEY },
	},
	props: {
		row: {
			type: Object as PropType<GridRow>,
			required: true,
		},
		rowIndex: {
			type: Number,
			default: 0,
		},
		/** The level of the row in the tree, 0 at its top. */
		level: {
			type: Number,
			default: 0,
		},
	},
	emits: ['focusChange'],
	setup()
	{
		return {
			grid: useGridStore(),
			pointer: {
				closesEditor: false,
			},
			fade: {
				timers: new Map() as Map<string, ReturnType<typeof setTimeout>>,
			},
			waits: {
				tracker: null as PendingTracker | null,
			},
			...CELL_CONSTANTS,
			BUTTON_CLASS,
			SKELETON_PILL_RADIUS,
			CheckboxSize,
			CounterSize,
			Outline,
		};
	},
	data()
	{
		return {
			// Hovered or holding the focus: only such a row mounts its tools and hover-only actions.
			// Kept apart, so that an editor taking its focus away leaves a hovered row active.
			isHovered: false,
			hasFocus: false,
			// The cell whose tools the keyboard is on shows them all, as a hovered one does. A state rather
			// than :focus-visible, which nothing matches while the focus goes over to the next tool. The
			// keyboard on the value leaves the tools out of sight: they would cover its end and its ring.
			keyboardColumnId: null as string | null,
			/** The labels or the tags the lines of a wrapped cell hold, by the column (vFitItems). */
			fitCounts: {} as { [columnId: string]: number | null },
			/** The cells whose value fades to the muted colour of a save or back from it (grid-cell.css). */
			fadingColumns: {} as { [columnId: string]: boolean },
			/** The tools that wait long enough to show it, by the column: a load or a request they started. */
			pendingTools: {} as { [columnId: string]: string[] },
			/** The step of the cascade the row comes in with as its group is expanded, null for none (grid-table.css). */
			cascadeStep: null as number | null,
			/**
			 * The room of the tools of each cell as the row became active, by the column: a switch turned on or off
			 * under the cursor would move the value it is pressed over. The room follows the tools once it is left.
			 */
			heldToolRoom: null as { [columnId: string]: number } | null,
		};
	},
	computed: {
		isSelected(): boolean
		{
			return this.grid.isRowSelected(this.row.id);
		},
		/** A row the user may not select has no checkbox and is not selected by a click. */
		isSelectable(): boolean
		{
			return this.row.selectable !== false;
		},
		isActive(): boolean
		{
			return this.isHovered || this.hasFocus;
		},
		/**
		 * A row out of the cursor and the focus renders neither its tools nor the button of its menu, so a row
		 * with any of them and without a checkbox is a stop of the keyboard itself: the focus on it brings
		 * them, the next Tab goes to them. Grouped, every row takes the focus from the arrows, out of the order of Tab.
		 */
		tabIndex(): number | null
		{
			const none = this.grid.grouping === null ? null : -1;
			// The grip, as the checkbox, is a stop of the keyboard in the row and brings its tools with the focus.
			if ((this.grid.hasCheckboxColumn && this.isSelectable) || this.grid.hasDragColumn)
			{
				return none;
			}

			const hasMenu = this.grid.hasActionsColumn && (this.context as GridContext).rowActions(this.row).length > 0;
			const hasTools = this.cells.some((cell: CellState): boolean => {
				return cell.tools.length > 0 || cell.emptyAction !== null;
			});

			return hasMenu || hasTools ? 0 : none;
		},
		/**
		 * What every cell shows, worked out once a change of the row or of the columns: the hover, the focus
		 * and an editor render the row again with the cells as they are.
		 */
		cells(): CellState[]
		{
			return this.grid.visibleColumns.map((column: GridColumn, index: number): CellState => {
				return this.getCellState(column, index);
			});
		},
		/** Only the row of the editor renders when an editor opens or closes. */
		editingColumnId(): string | null
		{
			const editingCell = this.grid.editingCell;

			return editingCell?.rowId === this.row.id ? editingCell.columnId : null;
		},
		/**
		 * The cells of the row being saved, as one string: a save renders only its own row, the other
		 * rows get the same empty one.
		 */
		savingColumns(): string
		{
			const prefix = getCellKey(this.row.id, '');

			return this.grid.savingCells
				.filter((key: string): boolean => key.startsWith(prefix))
				.map((key: string): string => `[${key.slice(prefix.length)}]`)
				.join('');
		},
		/** Asked for anew by itself (refreshRow): its values may change any moment. */
		isRefreshing(): boolean
		{
			return this.grid.isRowRefreshing(this.row.id);
		},
		isHighlighted(): boolean
		{
			return this.grid.highlightedIds.includes(this.row.id);
		},
		/** Added on the page since the rows were loaded: it is marked till they are loaded anew. */
		addedState(): { outside: boolean } | null
		{
			return this.grid.addedRows[String(this.row.id)] ?? null;
		},
		hasChildren(): boolean
		{
			return this.grid.isTree && (this.row.childCount ?? 0) > 0;
		},
		isExpanded(): boolean
		{
			return this.hasChildren && this.grid.isRowExpanded(this.row.id);
		},
		/** The first column of the values holds the level of the row in the tree and its arrow. */
		treeColumnId(): string | null
		{
			return this.grid.isTree ? (this.grid.visibleColumns[0]?.id ?? null) : null;
		},
		/** What the cell of the tree renders anew for. */
		treeKey(): string
		{
			if (this.treeColumnId === null)
			{
				return '';
			}

			return `${this.level}:${this.hasChildren}:${this.isExpanded}`;
		},
		cascadeStyle(): { [property: string]: string } | null
		{
			return this.cascadeStep === null ? null : { '--ui-data-grid-cascade-step': String(this.cascadeStep) };
		},
	},
	watch: {
		/** The table keeps a row holding the focus rendered while it is scrolled out of sight. */
		hasFocus(hasFocus: boolean): void
		{
			this.$emit('focusChange', this.row.id, hasFocus);
		},
		/** A value fades as its save starts and ends: only such a change of the colour is animated. */
		savingColumns(saving: string, previous: string): void
		{
			const fading = { ...this.fadingColumns };
			for (const column of this.grid.visibleColumns)
			{
				const key = `[${column.id}]`;
				if (saving.includes(key) !== previous.includes(key))
				{
					fading[column.id] = true;
					this.startFade(column.id);
				}
			}

			this.fadingColumns = fading;
		},
		isActive(isActive: boolean): void
		{
			this.heldToolRoom = isActive
				? Object.fromEntries(this.cells.map((cell: CellState): [string, number] => [cell.column.id, cell.toolRoom]))
				: null;
		},
		isHovered(isHovered: boolean): void
		{
			if (isHovered)
			{
				Event.bind(document, 'pointermove', this.checkHover, { capture: true, passive: true });
			}
			else
			{
				Event.unbind(document, 'pointermove', this.checkHover, { capture: true });
			}
		},
	},
	created(): void
	{
		this.waits.tracker = createPendingTracker((key: string, isShown: boolean): void => {
			this.showPending(key, isShown);
		});
		// Once, as the row is created: Vue runs created() untracked, so the marks of the store render no row anew.
		this.cascadeStep = this.grid.getCascadeStep(this.rowIndex);
	},
	beforeUnmount(): void
	{
		this.waits.tracker?.stop();
		this.fade.timers.forEach((timer: ReturnType<typeof setTimeout>): void => clearTimeout(timer));
		this.fade.timers.clear();
		Event.unbind(document, 'pointermove', this.checkHover, { capture: true });
		if (this.hasFocus)
		{
			this.$emit('focusChange', this.row.id, false);
		}
	},
	methods: {
		getCellState(column: GridColumn, columnIndex: number): CellState
		{
			const meta = getColumnMeta(column);
			const multiline = this.isMultiline(column);
			const isLoading = this.isValueLoading(column);
			const isEmpty = this.isEmpty(column);
			const { editable, action, tools } = this.getCommands(column, isLoading, isEmpty);
			const emptyAction = isEmpty ? action : null;
			const first = tools.findIndex((tool: CellTool): boolean => tool.active || tool.always);
			const restingTools = first === -1 ? [] : tools.slice(first);
			// The tools come over the end of the value while the cell is hovered, so they take no room of it.
			// Room is kept only for the ones that stay on screen. A column aligned to the right keeps room for
			// all the tools its cells may have, in every row and in its header: its values end at the right
			// edge, where the tools would always cover them. While the row is active the room stays as it was.
			const reservedTools = this.heldToolRoom?.[column.id]
				?? (meta.align === 'right' ? getColumnToolCount(column) : restingTools.length);
			const counter = this.row.counters?.[column.id] ?? null;

			const style: { [property: string]: string } = {
				'--ui-data-grid-tools': String(reservedTools),
				'--ui-data-grid-lines': String(getColumnLines(column)),
			};
			const pinnedIndex = this.grid.pinnedIndexes[column.id];
			if (pinnedIndex !== undefined)
			{
				style['--ui-data-grid-sticky-offset'] = `var(${getStickyOffsetVariable(pinnedIndex)})`;
			}

			const value = this.row.values[column.id];
			const view = getCellView(column, value, {
				filterId: (this.context as GridContext).filterId,
				filterValues: this.grid.filterValues,
			});

			return {
				column,
				value,
				rowId: this.row.id,
				view,
				fitItems: getFitItems(view, (count: number | null): void => this.setFitCount(column.id, count)),
				editable,
				emptyAction,
				tools,
				restingTools,
				toolRoom: reservedTools,
				counter,
				isCounterInValue: counter !== null && counter.align !== 'left' && meta.decorInValue === true && !isEmpty,
				isDecorInValue: meta.decorInValue === true && !isEmpty && !isLoading,
				multiline,
				editorInField: getEditorPlace(column) === 'field',
				skeleton: isLoading ? getSkeletonShape(this.grid, column, this.rowIndex, columnIndex) : null,
				classes: {
					'--pinned': this.grid.isPinned(column.id),
					// The quick action of an empty cell is a control 24 high, as a tall value is.
					'--special': (meta.tall || emptyAction !== null) && !multiline,
					'--quick-button': Boolean(emptyAction?.visible) || Boolean(meta.buttonContent),
					'--multiline': multiline,
					'--with-tools': reservedTools > 0,
					'--actions-in-tools': this.actions(column).length > 0,
					'--align-right': meta.align === 'right',
					'--filtered': tools.some((tool: CellTool): boolean => tool.kind === 'filter' && tool.active),
				},
				style,
			};
		},
		/** A cell waiting for its value offers nothing yet. */
		getCommands(
			column: GridColumn,
			isLoading: boolean,
			isEmpty: boolean,
		): { editable: boolean, action: QuickAction | null, tools: CellTool[] }
		{
			if (isLoading)
			{
				return { editable: false, action: null, tools: [] };
			}

			const editable = this.isEditable(column);
			const action = getQuickAction(column, this.row, editable, (this.context as GridContext).dataSource);

			return { editable, action, tools: this.tools(column, action, isEmpty, editable) };
		},
		/**
		 * All that a cell renders by besides itself (v-memo): the hover, the focus, a save or the editor
		 * render only the cells they change, a cell without tools stays as it is under the cursor.
		 */
		cellMemo(cell: CellState): unknown[]
		{
			const columnId = cell.column.id;

			return [
				cell,
				this.isActive && (cell.tools.length > 0 || cell.emptyAction !== null),
				this.keyboardColumnId === columnId,
				this.editingColumnId === columnId,
				this.isSaving(cell.column),
				this.pendingTools[columnId] ?? null,
				this.fadingColumns[columnId] === true,
				this.fitCounts[columnId] ?? null,
				columnId === this.treeColumnId ? this.treeKey : '',
			];
		},
		cellStyle(cell: CellState): { [property: string]: string }
		{
			if (cell.column.id !== this.treeColumnId)
			{
				return cell.style;
			}

			return { ...cell.style, '--ui-data-grid-tree-level': String(this.level) };
		},
		toggleExpanded(): void
		{
			toggleTreeRow(this.grid, (this.context as GridContext).dataSource, this.row.id);
		},
		/**
		 * The arrows on a row of the tree held by the keyboard: right expands it, left collapses it, or goes up
		 * to the row it is a child of.
		 */
		handleTreeKeydown(event: KeyboardEvent): void
		{
			if (event.target !== event.currentTarget || this.treeColumnId === null)
			{
				return;
			}

			const opens = event.key === 'ArrowRight' && this.hasChildren && !this.isExpanded;
			const closes = event.key === 'ArrowLeft' && this.isExpanded;
			if (opens || closes)
			{
				event.preventDefault();
				this.toggleExpanded();
			}
			else if (event.key === 'ArrowLeft' && this.level > 0)
			{
				const nodeKey = this.grid.rowNodes[String(this.row.id)] ?? '';
				const parent = (this.$el as HTMLElement).closest('tbody')?.querySelector<HTMLElement>(
					`[data-testid="ui-data-grid-row-${CSS.escape(nodeKey.slice(2))}"]`,
				);
				if (parent)
				{
					event.preventDefault();
					parent.focus();
				}
			}
		},
		/**
		 * The arrow of a row with children stands by the first line of a value that draws it there, such as a name:
		 * the line keeps to the middle of a row or to its top as the name has its note. Elsewhere, and while the
		 * value is edited, the arrow is in the middle of the cell.
		 */
		isExpanderInValue(cell: CellState): boolean
		{
			return this.hasChildren
				&& cell.column.id === this.treeColumnId
				&& cell.isDecorInValue
				&& this.editingColumnId !== cell.column.id;
		},
		cellClasses(cell: CellState): (string | { [className: string]: boolean })[]
		{
			const isEditing = this.editingColumnId === cell.column.id;

			return [cell.classes, {
				'--tree': cell.column.id === this.treeColumnId,
				'--expander-in-value': this.isExpanderInValue(cell),
				'--tools-shown': this.shownTools(cell).length > 0,
				'--keyboard': this.keyboardColumnId === cell.column.id,
				'--editing': isEditing,
				'--editing-field': isEditing && cell.editorInField,
			}];
		},
		isSaving(column: GridColumn): boolean
		{
			return this.savingColumns !== '' && this.savingColumns.includes(`[${column.id}]`);
		},
		isCellSaving(cell: CellState): boolean
		{
			return this.isSaving(cell.column);
		},
		isCellFading(cell: CellState): boolean
		{
			return this.fadingColumns[cell.column.id] === true;
		},
		/** A little longer than the fade of the colour, so that it runs to its end. */
		startFade(columnId: string): void
		{
			clearTimeout(this.fade.timers.get(columnId));
			this.fade.timers.set(columnId, setTimeout((): void => {
				this.fade.timers.delete(columnId);
				this.fadingColumns = Object.fromEntries(
					Object.entries(this.fadingColumns).filter(([id]: [string, boolean]): boolean => id !== columnId),
				);
			}, FADE_DURATION));
		},
		setFitCount(columnId: string, count: number | null): void
		{
			if ((this.fitCounts[columnId] ?? null) !== count)
			{
				this.fitCounts = { ...this.fitCounts, [columnId]: count };
			}
		},
		shownItems<T>(cell: CellState, items: T[]): T[]
		{
			return getShownItems(items, this.fitCounts[cell.column.id] ?? null);
		},
		hiddenItems(cell: CellState): string[]
		{
			return getHiddenItems(cell.view, this.fitCounts[cell.column.id] ?? null);
		},
		handleItemFilter(cell: CellState, filter: ItemFilter | null): void
		{
			runItemFilter(this.context as GridContext, cell.column, filter);
		},
		openLink(event: MouseEvent, cell: CellState, url: string | undefined): void
		{
			openValueLink(this.context as GridContext, event, cell, url);
		},
		handleToggle(cell: CellState, checked: boolean): void
		{
			saveToggle(this.grid, this.context as GridContext, cell, checked);
		},
		isMultiline(column: GridColumn): boolean
		{
			return getColumnLines(column) > 1;
		},
		isEditable(column: GridColumn): boolean
		{
			return Boolean(column.editable)
				&& this.row.editable !== false
				&& this.row.editableCells?.[column.id] !== false
				&& getColumnMeta(column).editor !== null
				&& Boolean((this.context as GridContext).dataSource.update);
		},
		isEmpty(column: GridColumn): boolean
		{
			return isEmptyValue(this.row.values[column.id]);
		},
		/** A row loaded before its column was turned on has no value of it until the rows are asked for again. */
		isValueLoading(column: GridColumn): boolean
		{
			const loading = this.grid.loadingColumnIds;

			return loading.length > 0 && loading.includes(column.id) && !(column.id in this.row.values);
		},
		skeletonLines(cellShape: SkeletonShape, column: GridColumn): number[]
		{
			return getSkeletonLineWidths(this.grid, cellShape, column);
		},
		skeletonClasses(column: GridColumn): { [className: string]: boolean }
		{
			return getSkeletonContentClasses(column);
		},
		quickActionTitle(column: GridColumn, action: QuickAction): string
		{
			return getQuickActionTitle(column, action);
		},
		quickActionIcon(column: GridColumn, action: QuickAction): string
		{
			return getQuickActionIcon(column, action);
		},
		/**
		 * The quick action a column offers at all times is an outline button s of its own; the one coming
		 * with the hover is a quiet plain button xs.
		 */
		quickActionClass(action: QuickAction): string
		{
			return action.visible ? 'ui-btn-sm --style-outline' : `ui-btn-xs ${PLAIN_STYLE}`;
		},
		/**
		 * An editor opens at once and waits for its popup itself; the button of an action of the server or
		 * of a handler waits for it, and a second click on it meanwhile starts nothing.
		 */
		runQuickAction(column: GridColumn, action: QuickAction, anchor: HTMLElement, byKeyboard: boolean = false): void
		{
			const context = this.context as GridContext;
			if (action.target === 'editor')
			{
				this.grid.startEditing(this.row.id, column.id, byKeyboard);

				return;
			}

			void this.waits.tracker?.run(this.getPendingKey(column.id, QUICK_TOOL_KEY), (): Promise<void> | void => {
				if (action.target === 'server')
				{
					return runServerQuickAction(this.grid, context.dataSource, this.row.id, column.id, action.id);
				}

				return context.quickAction({
					row: this.row,
					column,
					action,
					anchor,
					refresh: (): Promise<void> => context.refreshRow(this.row.id),
				});
			});
		},
		/** A tool that starts a wait, as a filter that brings its field from the server first, waits for it. */
		runTool(cell: CellState, tool: CellTool, anchor: HTMLElement, byKeyboard: boolean): Promise<void> | null | undefined
		{
			if (tool.kind === 'quick')
			{
				tool.run(anchor, byKeyboard);

				return undefined;
			}

			return this.waits.tracker?.run(this.getPendingKey(cell.column.id, tool.key), (): void | Promise<void> => {
				return tool.run(anchor, byKeyboard);
			});
		},
		getPendingKey(columnId: string, toolKey: string): string
		{
			return `${toolKey}/${columnId}`;
		},
		showPending(key: string, isShown: boolean): void
		{
			const separator = key.indexOf('/');
			const toolKey = key.slice(0, separator);
			const columnId = key.slice(separator + 1);
			const rest = (this.pendingTools[columnId] ?? []).filter((item: string): boolean => item !== toolKey);
			const keys = isShown ? [...rest, toolKey] : rest;
			const pendingTools = { ...this.pendingTools };
			if (keys.length > 0)
			{
				pendingTools[columnId] = keys;
			}
			else
			{
				delete pendingTools[columnId];
			}

			this.pendingTools = pendingTools;
		},
		isToolPending(cell: CellState, toolKey: string): boolean
		{
			return this.pendingTools[cell.column.id]?.includes(toolKey) ?? false;
		},
		filterItem(column: GridColumn): FilterItem | null
		{
			// A multiple value filters by the item clicked, a pill by itself.
			const isPill = column.type === CellType.User && column.view === UserView.Pill;
			if (!(this.context as GridContext).filterId || column.multiple || isPill)
			{
				return null;
			}

			return getFilterItem(column, this.row.values[column.id]);
		},
		/** A tool that waits stays on screen when the cursor leaves: it shows the wait to its end. */
		shownTools(cell: CellState): CellTool[]
		{
			return this.isActive || this.pendingTools[cell.column.id] ? cell.tools : cell.restingTools;
		},
		/** A row out of the cursor renders a button only for a tool on screen, a place for the rest. */
		isToolRendered(cell: CellState, tool: CellTool): boolean
		{
			return this.isActive || tool.active || tool.always || this.isToolPending(cell, tool.key);
		},
		isQuickButtonShown(cell: CellState): boolean
		{
			return Boolean(cell.emptyAction?.visible) || this.isActive || this.isToolPending(cell, QUICK_TOOL_KEY);
		},
		/**
		 * Every tool has the blue icon of a tinted button on the plate of the content (body-row.css). A switch
		 * that is on is told by staying on screen; an action of the row that is on stands on a step of blue besides.
		 */
		toolClasses(cell: CellState, tool: CellTool): (string | { [className: string]: boolean })[]
		{
			const isPending = this.isToolPending(cell, tool.key);

			return [
				`--${tool.kind}`,
				TINTED_STYLE,
				{ '--active': tool.active, '--always': tool.always, '--pending': isPending, 'ui-btn-wait': isPending },
			];
		},
		/** A row passing under the cursor during a scroll takes the hover once the scroll has rested, if still under it. */
		handleHover(): void
		{
			if (this.isHovered)
			{
				return;
			}

			if (isScrolling())
			{
				afterScroll(this.handleScrollRest);
			}
			else
			{
				this.isHovered = true;
			}
		},
		/**
		 * A row moved out from under a resting pointer, as a pinned one goes up, hears no mouseleave in Firefox
		 * and Safari: the next move of the pointer elsewhere takes its hover off.
		 */
		checkHover(event: PointerEvent): void
		{
			const row = this.$el as HTMLElement;
			if (!row.contains(event.target as Node) && !row.matches(':hover'))
			{
				this.isHovered = false;
			}
		},
		/**
		 * A row the scroll takes from under the cursor keeps its hover until the scroll rests, as one coming under
		 * it waits for it: a render on every row passing by would take the frames the scroll needs.
		 */
		handleLeave(): void
		{
			if (isScrolling())
			{
				afterScroll(this.handleScrollRest);
			}
			else
			{
				this.isHovered = false;
			}
		},
		handleScrollRest(): void
		{
			const row = this.$el as HTMLElement | null;
			this.isHovered = Boolean(row?.isConnected && row.matches(':hover'));
		},
		handleFocusIn(event: FocusEvent): void
		{
			const target = event.target as HTMLElement;
			// A click on the row focuses it when it is a stop of the keyboard: the row stays a hovered one.
			if (target === this.$el && !target.matches(':focus-visible'))
			{
				return;
			}

			this.hasFocus = true;
			const cell = target.closest('td[data-column-id]') as HTMLElement | null;
			const isTool = target.closest('.ui-data-grid-body-row__tools') !== null;
			this.keyboardColumnId = cell && isTool && target.matches(':focus-visible') ? (cell.dataset.columnId ?? null) : null;
		},
		/**
		 * Let go once the focus has landed: the tools would go in the middle of the move, and Safari puts the focus
		 * of a removed element on its row, so Tab from the last tool of a row would go back to the row.
		 */
		handleFocusOut(event: FocusEvent): void
		{
			const row = this.$el as HTMLElement;
			if (row.contains(event.relatedTarget as Node | null))
			{
				return;
			}

			setTimeout((): void => {
				if (!row.contains(document.activeElement))
				{
					this.hasFocus = false;
					this.keyboardColumnId = null;
				}
			});
		},
		/**
		 * The tools of a cell stand at its edge, each in a place no state changes: first the commands that
		 * come with the hover, the quick action of a filled cell and the pencil, then the switches, the actions
		 * of the row in the order of the source and the filter by the value at the edge. A switch that is on
		 * keeps its place out of the hover, with it and after a press; the hover only adds tools to its left.
		 */
		tools(column: GridColumn, action: QuickAction | null, isEmpty: boolean, editable: boolean): CellTool[]
		{
			const tools: CellTool[] = [];
			const command = { active: false, pressed: null, always: false };
			if (action?.always && !isEmpty)
			{
				tools.push({
					...command,
					key: QUICK_TOOL_KEY,
					kind: 'quick',
					icon: getQuickActionIcon(column, action),
					label: getQuickActionTitle(column, action),
					hint: hint(getQuickActionTitle(column, action)),
					testId: `ui-data-grid-quick-${this.row.id}-${column.id}`,
					run: (anchor: HTMLElement, byKeyboard: boolean): void => {
						this.runQuickAction(column, action, anchor, byKeyboard);
					},
				});
			}

			if (editable && getColumnMeta(column).editor !== 'toggle' && !(isEmpty && action?.target === 'editor'))
			{
				tools.push({
					...command,
					key: 'edit',
					kind: 'edit',
					icon: Outline.EDIT_S,
					label: Loc.getMessage('UI_DATA_GRID_EDIT_CELL', { '#COLUMN#': column.title }) ?? '',
					hint: hint(Loc.getMessage('UI_DATA_GRID_HINT_EDIT') ?? ''),
					testId: `ui-data-grid-edit-${this.row.id}-${column.id}`,
					run: (anchor: HTMLElement, byKeyboard: boolean): void => {
						this.grid.startEditing(this.row.id, column.id, byKeyboard);
					},
				});
			}

			for (const cellAction of this.actions(column))
			{
				tools.push({
					key: `action-${cellAction.id}`,
					kind: 'action',
					icon: cellAction.icon ?? Outline.PIN,
					label: cellAction.title,
					hint: hint(cellAction.title),
					active: cellAction.active,
					pressed: cellAction.active,
					always: !cellAction.hoverOnly,
					testId: `ui-data-grid-action-${this.row.id}-${column.id}-${cellAction.id}`,
					run: (): void => this.handleAction(column, cellAction),
				});
			}

			const filterTool = this.filterTool(column);
			if (filterTool)
			{
				tools.push(filterTool);
			}

			return tools;
		},
		filterTool(column: GridColumn): CellTool | null
		{
			const item = this.filterItem(column);
			if (!item)
			{
				return null;
			}

			const filter = column.filter as ColumnFilter;
			const active = isFilterItemActive(this.grid.filterValues, filter, item);
			const hintText = Loc.getMessage(active ? 'UI_DATA_GRID_HINT_FILTER_REMOVE' : 'UI_DATA_GRID_HINT_FILTER') ?? '';

			return {
				key: 'filter',
				kind: 'filter',
				icon: Outline.FILTER,
				label: Loc.getMessage('UI_DATA_GRID_FILTER_ONLY', { '#VALUE#': item.label }) ?? '',
				hint: hint(hintText),
				active,
				pressed: active,
				always: false,
				testId: `ui-data-grid-filter-${this.row.id}-${column.id}`,
				run: (): Promise<void> => toggleFilterItem((this.context as GridContext).filterId as string, filter, item),
			};
		},
		/** The server may name a counter style with or without the css prefix of ui.cnt. */
		counterStyle(counter: CellCounter): string
		{
			const { style: name = '' } = counter;
			const style = name.startsWith('--style-') ? name : `--style-${name}`;

			return (Object.values(CounterStyle) as string[]).includes(style) ? style : CounterStyle.FILLED_NO_ACCENT;
		},
		actions(column: GridColumn): CellAction[]
		{
			return this.row.actions?.[column.id] ?? [];
		},
		handleAction(column: GridColumn, action: CellAction): void
		{
			void toggleCellAction(this.grid, (this.context as GridContext).dataSource, this.row.id, column.id, action.id);
		},
		/**
		 * Remembered on the press: by the click the editor has already lost its focus or its popup,
		 * and a click that only closes an editor must not select the row.
		 */
		handleRowMouseDown(): void
		{
			this.pointer.closesEditor = this.grid.editingCell !== null;
		},
		handleRowClick(event: MouseEvent): void
		{
			const closesEditor = this.pointer.closesEditor;
			this.pointer.closesEditor = false;
			const ignores = !this.grid.features.selectable || !this.isSelectable || closesEditor;
			if (ignores || isInteractiveTarget(event.target, this.$el as Element))
			{
				return;
			}

			// Shift+click selects the text up to the click as well: the range of rows is what it asks for.
			if (event.shiftKey && this.grid.selectionAnchorId !== null)
			{
				window.getSelection()?.removeAllRanges();
				this.grid.selectRangeTo(this.row.id);

				return;
			}

			if (!window.getSelection()?.toString())
			{
				this.grid.toggleRow(this.row.id);
			}
		},
		handleAnimationEnd(event: AnimationEvent): void
		{
			if (event.animationName === 'ui-data-grid-body-row-highlight')
			{
				this.grid.forgetHighlight(this.row.id);
			}
			// The move of the cells is the longer half of the cascade. Its class goes with it: a row moved in the
			// table would play the cascade again.
			else if (event.animationName === 'ui-data-grid-row-cascade-shift')
			{
				this.cascadeStep = null;
			}
		},
	},
	template: `
		<tr
			class="ui-data-grid-table__row ui-data-grid-body-row"
			:class="{
				'--selected': isSelected,
				'--muted': row.muted === true,
				'--highlighted': isHighlighted,
				'--added': addedState !== null,
				'--outside': addedState?.outside === true,
				'--cascade': cascadeStep !== null,
				'--refreshing': isRefreshing,
			}"
			:style="cascadeStyle"
			:data-testid="'ui-data-grid-row-' + row.id"
			:aria-rowindex="rowIndex + 2"
			:aria-level="treeColumnId === null ? null : level + 1"
			:aria-expanded="hasChildren ? isExpanded : null"
			:aria-busy="isRefreshing || null"
			:tabindex="tabIndex"
			@mouseenter="handleHover"
			@mousemove="handleHover"
			@mouseleave="handleLeave"
			@focusin="handleFocusIn"
			@focusout="handleFocusOut"
			@mousedown="handleRowMouseDown"
			@click="handleRowClick"
			@keydown="handleTreeKeydown"
			@animationend="handleAnimationEnd"
		>
			<td v-if="grid.hasDragColumn" class="ui-data-grid-table__cell --service --drag">
				<RowGrip :row="row" :rowIndex="rowIndex" :level="level"/>
			</td>
			<td v-if="grid.hasCheckboxColumn" class="ui-data-grid-table__cell --service --checkbox">
				<Checkbox
					v-if="isSelectable"
					:modelValue="isSelected"
					:size="CheckboxSize.Md"
					:aria-label="loc('UI_DATA_GRID_SELECT_ROW')"
					:data-testid="'ui-data-grid-row-checkbox-' + row.id"
					@update:modelValue="grid.toggleRow(row.id)"
				/>
			</td>
			<td v-if="grid.hasActionsColumn" class="ui-data-grid-table__cell --service --actions">
				<RowMenu :row="row" :active="isActive"/>
			</td>
			<td
				v-for="cell in cells"
				:key="cell.column.id"
				v-memo="cellMemo(cell)"
				class="ui-data-grid-table__cell"
				:class="cellClasses(cell)"
				:style="cellStyle(cell)"
				:aria-busy="cell.skeleton ? 'true' : null"
				:data-column-id="cell.column.id"
			>
				<template v-if="hasChildren && cell.column.id === treeColumnId && !isExpanderInValue(cell)">
					${EXPANDER}
				</template>
				<CellEditor v-if="editingColumnId === cell.column.id" :row="row" :column="cell.column"/>
				<template v-else-if="cell.skeleton">${getSkeletonCellTemplate('cell.column', 'cell.skeleton')}</template>
				<template v-else>
					<span
						v-if="cell.emptyAction && isQuickButtonShown(cell)"
						class="ui-data-grid-body-row__quick"
						:class="{ '--visible': cell.emptyAction.visible }"
					>
						<button
							type="button"
							:class="[BUTTON_CLASS, quickActionClass(cell.emptyAction), { 'ui-btn-wait': isToolPending(cell, 'quick') }]"
							:aria-busy="isToolPending(cell, 'quick') || null"
							:data-testid="'ui-data-grid-quick-' + row.id + '-' + cell.column.id"
							@mousedown.prevent
							@click="runQuickAction(cell.column, cell.emptyAction, $event.currentTarget, $event.detail === 0)"
						>
							<span class="ui-icon-set" :class="'--' + quickActionIcon(cell.column, cell.emptyAction)"/>
							<span class="ui-btn-text"><span class="ui-btn-text-inner">{{ quickActionTitle(cell.column, cell.emptyAction) }}</span></span>
						</button>
					</span>
					<div v-else-if="cell.counter" class="ui-data-grid-body-row__content">
						<span
							v-if="cell.counter.align === 'left'"
							class="ui-data-grid-body-row__counter"
						>
							<BCounter :value="cell.counter.value" :style="counterStyle(cell.counter)" :size="CounterSize.SMALL"/>
						</span>
						${getCellTemplate({ decor: COUNTER_IN_VALUE + EXPANDER_IN_VALUE, rootClass: 'ui-data-grid-body-row__value' })}
						<span
							v-if="cell.counter.align !== 'left' && !cell.isCounterInValue"
							class="ui-data-grid-body-row__counter"
							:data-testid="'ui-data-grid-counter-' + row.id + '-' + cell.column.id"
						>
							<BCounter :value="cell.counter.value" :style="counterStyle(cell.counter)" :size="CounterSize.SMALL"/>
						</span>
					</div>
					<template v-else>${getCellTemplate({ decor: EXPANDER_IN_VALUE })}</template>
					<span
						v-if="shownTools(cell).length > 0"
						class="ui-data-grid-body-row__tools ui-data-grid__icon-button"
						:class="{ '--pending': Boolean(pendingTools[cell.column.id]) }"
					>
						<template v-for="tool in shownTools(cell)" :key="tool.key">
							<button
								v-if="isToolRendered(cell, tool)"
								v-hint="tool.hint"
								type="button"
								class="ui-data-grid-body-row__tool ui-btn-sm ui-btn-collapsed"
								:class="[BUTTON_CLASS, ...toolClasses(cell, tool)]"
								:aria-label="tool.label"
								:aria-pressed="tool.pressed"
								:aria-busy="isToolPending(cell, tool.key) || null"
								:data-testid="tool.testId"
								@mousedown.prevent
								@click="runTool(cell, tool, $event.currentTarget, $event.detail === 0)"
							><span class="ui-icon-set" :class="'--' + tool.icon"/></button>
							<span v-else class="ui-data-grid-body-row__tool --placeholder" aria-hidden="true"/>
						</template>
					</span>
				</template>
			</td>
		</tr>
	`,
});
