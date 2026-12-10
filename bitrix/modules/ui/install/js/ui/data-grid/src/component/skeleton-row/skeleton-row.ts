import { BCircle, BLine } from 'ui.system.skeleton.vue';
import { defineComponent } from 'ui.vue3';

import { getColumnLines, getColumnMeta, getColumnToolCount, type SkeletonShape } from '../../lib/cell-type/cell-type';
import { getStickyOffsetVariable } from '../../lib/column-layout/column-layout';
import { useGridStore } from '../../model/grid/grid';
import { type GridColumn } from '../../model/grid/types';
import {
	getSkeletonCellTemplate,
	getSkeletonContentClasses,
	getSkeletonLineWidths,
	getSkeletonShape,
	SKELETON_PILL_RADIUS,
} from './skeleton-cell';

/**
 * A placeholder row shaped after the real one: every column gets the silhouette its cell
 * type declares, and the service columns get the checkbox and the row menu.
 */
export const SkeletonRow = defineComponent({
	name: 'UiDataGridSkeletonRow',
	components: {
		BCircle,
		BLine,
	},
	props: {
		index: {
			type: Number,
			default: 0,
		},
	},
	setup()
	{
		return {
			grid: useGridStore(),
			SKELETON_PILL_RADIUS,
		};
	},
	methods: {
		shape(column: GridColumn, columnIndex: number): SkeletonShape
		{
			return getSkeletonShape(this.grid, column, this.index, columnIndex);
		},
		isTall(column: GridColumn): boolean
		{
			return getColumnMeta(column).tall && !this.isMultiline(column);
		},
		isMultiline(column: GridColumn): boolean
		{
			return getColumnLines(column) > 1;
		},
		skeletonLines(cellShape: SkeletonShape, column: GridColumn): number[]
		{
			return getSkeletonLineWidths(this.grid, cellShape, column);
		},
		skeletonClasses(column: GridColumn): { [className: string]: boolean }
		{
			return getSkeletonContentClasses(column);
		},
		/** A column aligned to the right keeps the room of its tools here too, so the bars end where its values do. */
		toolCount(column: GridColumn): number
		{
			return getColumnMeta(column).align === 'right' ? getColumnToolCount(column) : 0;
		},
		cellStyle(column: GridColumn): { [property: string]: string }
		{
			const pinnedIndex = this.grid.pinnedIndexes[column.id];
			const style: { [property: string]: string } = {
				'--ui-data-grid-lines': String(getColumnLines(column)),
				'--ui-data-grid-tools': String(this.toolCount(column)),
			};
			if (pinnedIndex !== undefined)
			{
				style['--ui-data-grid-sticky-offset'] = `var(${getStickyOffsetVariable(pinnedIndex)})`;
			}

			return style;
		},
	},
	template: `
		<tr
			class="ui-data-grid-table__row ui-data-grid-skeleton-row"
			aria-hidden="true"
			data-testid="ui-data-grid-skeleton-row"
		>
			<td v-if="grid.hasDragColumn" class="ui-data-grid-table__cell --service --drag"/>
			<td v-if="grid.hasCheckboxColumn" class="ui-data-grid-table__cell --service --checkbox">
				<div class="ui-data-grid-skeleton-row__content --tall --center">
					<BLine :width="18" :height="18" :radius="4"/>
				</div>
			</td>
			<td v-if="grid.hasActionsColumn" class="ui-data-grid-table__cell --service --actions">
				<div class="ui-data-grid-skeleton-row__content --tall --center --dots">
					<BCircle :size="4"/>
					<BCircle :size="4"/>
					<BCircle :size="4"/>
				</div>
			</td>
			<td
				v-for="(column, columnIndex) in grid.visibleColumns"
				:key="column.id"
				class="ui-data-grid-table__cell"
				:class="{
					'--pinned': grid.isPinned(column.id),
					'--special': isTall(column),
					'--multiline': isMultiline(column),
					'--with-tools': toolCount(column) > 0,
				}"
				:style="cellStyle(column)"
			>
				<template v-for="cellShape in [shape(column, columnIndex)]" :key="column.id">
					${getSkeletonCellTemplate('column', 'cellShape')}
				</template>
			</td>
		</tr>
	`,
});
