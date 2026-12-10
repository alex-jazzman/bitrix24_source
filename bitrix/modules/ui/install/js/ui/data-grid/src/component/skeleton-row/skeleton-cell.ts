import { BCircle, BLine } from 'ui.system.skeleton.vue';
import { type Component } from 'ui.vue3';

import { GridDensity } from '../../const/const';
import { getColumnLines, getColumnMeta, isTitleOfThreeLines, type SkeletonShape } from '../../lib/cell-type/cell-type';
import { type GridStore } from '../../model/grid/grid';
import { type GridColumn } from '../../model/grid/types';

import './skeleton-row.css';

/** Both side paddings of a cell by density: --ui-data-grid-cell-padding-lr twice. */
const CELL_PADDING: { [density: string]: number } = {
	[GridDensity.Large]: 36,
	[GridDensity.Medium]: 16,
};
const SHARES = [0.62, 0.78, 0.5, 0.7, 0.56];

/** Rounds a bar of any height into a pill. */
export const SKELETON_PILL_RADIUS = 99;

export const SKELETON_COMPONENTS: { [name: string]: Component } = {
	BCircle,
	BLine,
};

function getRoom(grid: GridStore, column: GridColumn): number
{
	return Math.max(24, grid.getColumnWidth(column.id) - CELL_PADDING[grid.density]);
}

/** The silhouette the type of the column declares, its length varied by the row and the column. */
export function getSkeletonShape(
	grid: GridStore,
	column: GridColumn,
	rowIndex: number,
	columnIndex: number,
): SkeletonShape
{
	const share = SHARES[(rowIndex * 3 + columnIndex) % SHARES.length];

	return getColumnMeta(column).skeleton(getRoom(grid, column), share);
}

/** A cell of two lines gets two bars, the second one shorter, and its avatar if it has one. */
export function getSkeletonLineWidths(grid: GridStore, cellShape: SkeletonShape, column: GridColumn): number[]
{
	const room = getRoom(grid, column);
	const width = 'width' in cellShape ? Math.min(cellShape.width, room) : Math.round(room * 0.6);
	const first = Math.max(24, cellShape.kind === 'user' ? width - 8 : width);

	return [first, Math.max(20, Math.round(first * 0.6))];
}

export function getSkeletonContentClasses(column: GridColumn): { [className: string]: boolean }
{
	const meta = getColumnMeta(column);
	const multiline = getColumnLines(column) > 1;

	return {
		'--right': meta.align === 'right',
		'--center': meta.align === 'center',
		'--tall': meta.tall && !multiline,
		'--multiline': multiline,
		'--title-three-lines': isTitleOfThreeLines(column),
	};
}

/**
 * The placeholder of one cell, shared by the placeholder rows and by a row waiting for the values of a column.
 * The component that renders it gives the expressions of the column and of its shape, and the methods
 * skeletonLines(shape, column) and skeletonClasses(column) and the constant SKELETON_PILL_RADIUS.
 */
export function getSkeletonCellTemplate(column: string, shape: string): string
{
	return `
		<div class="ui-data-grid-skeleton-row__content" :class="skeletonClasses(${column})">
			<template v-if="skeletonClasses(${column})['--multiline']">
				<BCircle v-if="${shape}.kind === 'user'" :size="32"/>
				<div class="ui-data-grid-skeleton-row__lines">
					<template v-if="${shape}.kind === 'stage'">
						<BLine :width="${shape}.width" :height="4" :radius="2"/>
						<BLine :width="Math.round(${shape}.width * 0.7)" :height="8" :radius="4"/>
					</template>
					<template v-else>
						<BLine
							v-for="(width, lineIndex) in skeletonLines(${shape}, ${column})"
							:key="lineIndex"
							:width="width"
							:height="lineIndex === 0 ? 10 : 8"
							:radius="lineIndex === 0 ? SKELETON_PILL_RADIUS : 4"
						/>
					</template>
				</div>
			</template>
			<template v-else-if="${shape}.kind === 'user'">
				<BCircle :size="24"/>
				<BLine :width="${shape}.width" :height="10" :radius="SKELETON_PILL_RADIUS"/>
			</template>
			<div v-else-if="${shape}.kind === 'users'" class="ui-data-grid-skeleton-row__stack">
				<BCircle v-for="index in ${shape}.count" :key="index" :size="24"/>
			</div>
			<BLine v-else-if="${shape}.kind === 'pill'" :width="${shape}.width" :height="20" :radius="10"/>
			<template v-else-if="${shape}.kind === 'pills'">
				<BLine :width="${shape}.width" :height="20" :radius="10"/>
				<BLine :width="${shape}.width + 10" :height="20" :radius="10"/>
			</template>
			<BLine v-else-if="${shape}.kind === 'check'" :width="16" :height="16" :radius="4"/>
			<BLine v-else-if="${shape}.kind === 'square'" :width="${shape}.size" :height="${shape}.size" :radius="6"/>
			<div v-else-if="${shape}.kind === 'stage'" class="ui-data-grid-skeleton-row__stage">
				<BLine :width="${shape}.width" :height="4" :radius="2"/>
				<BLine :width="Math.round(${shape}.width * 0.7)" :height="8" :radius="4"/>
			</div>
			<template v-else-if="${shape}.kind === 'file'">
				<BLine :width="20" :height="24" :radius="4"/>
				<BLine :width="${shape}.width" :height="10" :radius="SKELETON_PILL_RADIUS"/>
			</template>
			<BLine v-else :width="${shape}.width" :height="10" :radius="SKELETON_PILL_RADIUS"/>
		</div>
	`;
}
