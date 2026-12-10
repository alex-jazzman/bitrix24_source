import { defineComponent, type PropType } from 'ui.vue3';

import { GRID_CONTEXT_KEY } from '../../const/const';
import { useGridStore } from '../../model/grid/grid';
import { type CellValue, type GridColumn, type GridContext, type RowId } from '../../model/grid/types';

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
} from './cell-content';

import './grid-cell.css';

/** A little longer than the fade of the colour in grid-cell.css, so that it runs to its end. */
export const FADE_DURATION = 200;

/**
 * A value in a cell of its own, as an editor shows it. The rows of the table draw the same markup
 * (getCellTemplate) without a component for every cell.
 */
export const GridCell = defineComponent({
	name: 'UiDataGridCell',
	directives: CELL_DIRECTIVES,
	components: CELL_COMPONENTS,
	inject: {
		context: { from: GRID_CONTEXT_KEY },
	},
	props: {
		column: {
			type: Object as PropType<GridColumn>,
			required: true,
		},
		value: {
			type: [String, Number, Boolean, Array, Object] as PropType<CellValue>,
			default: null,
		},
		rowId: {
			type: [Number, String] as PropType<RowId>,
			required: true,
		},
		editable: {
			type: Boolean,
			default: false,
		},
		saving: {
			type: Boolean,
			default: false,
		},
	},
	setup()
	{
		return {
			grid: useGridStore(),
			fade: { timer: null as ReturnType<typeof setTimeout> | null },
			...CELL_CONSTANTS,
		};
	},
	data(): { fitCount: number | null, isFading: boolean }
	{
		return {
			fitCount: null,
			isFading: false,
		};
	},
	computed: {
		cell(): CellContent
		{
			const view = getCellView(this.column, this.value, {
				filterId: (this.context as GridContext).filterId,
				filterValues: this.grid.filterValues,
			});

			return {
				column: this.column,
				value: this.value,
				rowId: this.rowId,
				editable: this.editable,
				view,
				fitItems: getFitItems(view, (count: number | null): void => {
					this.fitCount = count;
				}),
			};
		},
	},
	watch: {
		/** The value fades to the muted colour of a save and back (grid-cell.css). */
		saving(): void
		{
			this.isFading = true;
			if (this.fade.timer !== null)
			{
				clearTimeout(this.fade.timer);
			}

			this.fade.timer = setTimeout((): void => {
				this.fade.timer = null;
				this.isFading = false;
			}, FADE_DURATION);
		},
	},
	beforeUnmount(): void
	{
		if (this.fade.timer !== null)
		{
			clearTimeout(this.fade.timer);
		}
	},
	methods: {
		isCellSaving(): boolean
		{
			return this.saving;
		},
		isCellFading(): boolean
		{
			return this.isFading;
		},
		shownItems<T>(cell: CellContent, items: T[]): T[]
		{
			return getShownItems(items, this.fitCount);
		},
		hiddenItems(cell: CellContent): string[]
		{
			return getHiddenItems(cell.view, this.fitCount);
		},
		handleItemFilter(cell: CellContent, filter: ItemFilter | null): void
		{
			runItemFilter(this.context as GridContext, cell.column, filter);
		},
		openLink(event: MouseEvent, cell: CellContent, url: string | undefined): void
		{
			openValueLink(this.context as GridContext, event, cell, url);
		},
		handleToggle(cell: CellContent, checked: boolean): void
		{
			saveToggle(this.grid, this.context as GridContext, cell, checked);
		},
	},
	template: getCellTemplate({ decor: '<template v-if="$slots.decor" #decor><slot name="decor"/></template>' }),
});
