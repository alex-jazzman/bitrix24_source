import { Dom } from 'main.core';
import { defineComponent, type PropType } from 'ui.vue3';

import { GridLayout, LoadingState, ServiceColumnWidth } from '../../const/const';
import { getStickyOffsetVariable } from '../../lib/column-layout/column-layout';
import { getWindowParts, type RowWindow, type WindowPart } from '../../lib/row-window/row-window';
import { useGridStore } from '../../model/grid/grid';
import { getGroupEntryIndex, getGroupKeyTarget } from '../../lib/body-entries/body-entries';
import { type BodyEntry, type RowId } from '../../model/grid/types';
import { BodyRow } from '../body-row/body-row';
import { ColumnSettings } from '../column-settings/column-settings';
import { ComposerRow } from '../composer-row/composer-row';
import { GroupRow } from '../group-row/group-row';
import { HeaderCell } from '../header-cell/header-cell';
import { NodeRow } from '../node-row/node-row';
import { SelectAllCell } from '../select-all-cell/select-all-cell';
import { SkeletonRow } from '../skeleton-row/skeleton-row';

import './grid-table.css';

const INITIAL_SKELETON_ROWS = 12;
const APPEND_SKELETON_ROWS = 3;

/** An entry of the body or a spacer standing for the entries left out of the window. */
type BodyItem = {
	key: RowId,
	entry: BodyEntry | null,
	index: number,
	height: number,
};

export const GridTable = defineComponent({
	name: 'UiDataGridTable',
	components: {
		BodyRow,
		ColumnSettings,
		ComposerRow,
		GroupRow,
		HeaderCell,
		NodeRow,
		SelectAllCell,
		SkeletonRow,
	},
	props: {
		rowWindow: {
			type: Object as PropType<RowWindow | null>,
			default: null,
		},
		/** The mean height of a row, for the placeholders. */
		rowHeight: {
			type: Number,
			default: 0,
		},
		/** The tops of the rows the window counts by, for the spacers between the rows kept out of it. */
		rowTops: {
			type: Array as PropType<number[]>,
			default: (): number[] => [],
		},
		/** The group whose header is seen stuck over its rows (App reads it with the scroll). */
		stuckGroupKey: {
			type: String as PropType<string | null>,
			default: null,
		},
		/** The stuck header the next one pushes up, and by how much, px (App reads it with the scroll). */
		groupPush: {
			type: Object as PropType<{ key: string, push: number } | null>,
			default: null,
		},
	},
	emits: ['rendered'],
	setup()
	{
		return {
			grid: useGridStore(),
			ServiceColumnWidth,
		};
	},
	data()
	{
		return {
			frozenRowCount: 0,
			frozenRowHeight: null as number | null,
			/** The height from the top of the rows to the bottom of what is seen of them, when the rows were replaced. */
			frozenRoom: null as number | null,
			/** The rows holding the focus: kept rendered while the window goes past them. */
			focusedRowIds: [] as RowId[],
		};
	},
	computed: {
		/**
		 * The entries out of the window that stay rendered: the rows holding the focus or an editor, which would
		 * go with them, the row or the header of the group dragged, whose grip holds the pointer or the keyboard, and
		 * the header of the group the window is in, which stands at the top as its rows scroll.
		 */
		keptRowIndexes(): number[]
		{
			const ids = new Set(this.focusedRowIds.map(String));
			if (this.grid.editingCell)
			{
				ids.add(String(this.grid.editingCell.rowId));
			}

			if (this.grid.draggingRowId !== null)
			{
				ids.add(String(this.grid.draggingRowId));
			}

			const indexes: number[] = [];
			const entryIndexes = this.grid.entryIndexes;
			ids.forEach((id: string): void => {
				const index = entryIndexes.get(id);
				if (index !== undefined)
				{
					indexes.push(index);
				}
			});
			if (this.grid.draggingGroupKey !== null)
			{
				const key = this.grid.draggingGroupKey;
				const header = this.grid.bodyEntries.findIndex((entry: BodyEntry): boolean => {
					return entry.kind === 'group' && entry.group.key === key;
				});
				if (header !== -1)
				{
					indexes.push(header);
				}
			}

			// The composer keeps its text and its focus while the window goes past it.
			const composer = this.grid.bodyEntries.findIndex((entry: BodyEntry): boolean => entry.kind === 'composer');
			if (composer !== -1)
			{
				indexes.push(composer);
			}

			if (this.rowWindow && this.grid.grouping !== null)
			{
				const header = getGroupEntryIndex(this.grid.bodyEntries, this.rowWindow.start);
				if (header !== -1 && header < this.rowWindow.start)
				{
					indexes.push(header);
				}
			}

			return indexes.sort((a: number, b: number): number => a - b);
		},
		bodyItems(): BodyItem[]
		{
			const entries = this.grid.bodyEntries;
			if (!this.rowWindow)
			{
				return entries.map((entry: BodyEntry, index: number): BodyItem => {
					return { key: entry.key, entry, index, height: 0 };
				});
			}

			const { parts, after } = getWindowParts(this.rowWindow, this.rowTops, this.keptRowIndexes);
			const items: BodyItem[] = [];
			parts.forEach((part: WindowPart, partIndex: number): void => {
				if (part.before > 0)
				{
					items.push({ key: `ui-data-grid-spacer-${partIndex}`, entry: null, index: -1, height: part.before });
				}

				for (let index = part.start; index < part.end; index++)
				{
					items.push({ key: entries[index].key, entry: entries[index], index, height: 0 });
				}
			});
			if (after > 0)
			{
				items.push({ key: 'ui-data-grid-spacer-after', entry: null, index: -1, height: after });
			}

			return items;
		},
		columnCount(): number
		{
			return this.grid.visibleColumns.length + this.grid.serviceColumnCount;
		},
		isReplacing(): boolean
		{
			return this.grid.loading === LoadingState.Replace;
		},
		/** The placeholders the rows on their way take the place of. */
		skeletonTotal(): number
		{
			if (this.isReplacing)
			{
				const expected = Math.min(this.grid.pageSize, this.grid.totalCount - (this.grid.page - 1) * this.grid.pageSize);

				return expected > 0 ? expected : (this.frozenRowCount || Math.min(this.grid.pageSize, INITIAL_SKELETON_ROWS));
			}

			return this.grid.loading === LoadingState.Append ? APPEND_SKELETON_ROWS : 0;
		},
		skeletonHeight(): number
		{
			return this.frozenRowHeight ?? this.rowHeight;
		},
		/**
		 * Only the placeholders that are seen are rendered, each of them animated: the place of the rest
		 * goes to a spacer, so the table keeps its height for the rows to come.
		 */
		skeletonCount(): number
		{
			if (!this.isReplacing || this.frozenRoom === null || this.skeletonHeight <= 0)
			{
				return this.skeletonTotal;
			}

			return Math.min(this.skeletonTotal, Math.ceil(this.frozenRoom / this.skeletonHeight) + 1);
		},
		skeletonSpacer(): number
		{
			return (this.skeletonTotal - this.skeletonCount) * this.skeletonHeight;
		},
		tableStyle(): { [property: string]: string }
		{
			const style: { [property: string]: string } = {
				// What the columns leave of the container goes to a growing column, or else to the filler
				// of the header, so the header plate reaches the edge of the grid.
				width: `max(100%, ${this.grid.tableWidth}px)`,
				'--ui-data-grid-drag-column-width': `${this.grid.hasDragColumn ? ServiceColumnWidth.Drag : 0}px`,
				'--ui-data-grid-checkbox-column-width': `${this.grid.hasCheckboxColumn ? ServiceColumnWidth.Checkbox : 0}px`,
			};
			// The offsets of the pinned columns by their places, which the cells of the rows refer to (BodyRow).
			const offsets = this.grid.stickyOffsets;
			for (const [columnId, index] of Object.entries(this.grid.pinnedIndexes))
			{
				style[getStickyOffsetVariable(index)] = `${offsets[columnId]}px`;
			}

			return style;
		},
		tableClasses(): { [className: string]: boolean }
		{
			return {
				[`--density-${this.grid.density}`]: true,
				'--sticky-header': this.grid.layout === GridLayout.Viewport,
			};
		},
	},
	watch: {
		'grid.loading': {
			// Read before the rows leave the DOM: the placeholders take exactly their place,
			// so the table keeps its height while the next page is on its way.
			flush: 'pre',
			handler(loading: string): void
			{
				if (loading !== LoadingState.Replace)
				{
					return;
				}

				// The rows alone: the spacers of the feed stand for the rows left out and would
				// stretch every placeholder by their height.
				const rows = [...((this.$el as HTMLTableElement).tBodies[0]?.rows ?? [])]
					.filter((row: HTMLTableRowElement): boolean => Dom.hasClass(row, 'ui-data-grid-body-row'));
				const height = rows.reduce((sum: number, row: HTMLTableRowElement): number => sum + row.offsetHeight, 0);
				this.frozenRowCount = rows.length;
				this.frozenRowHeight = rows.length > 0 ? height / rows.length : null;
				this.frozenRoom = this.getRoom();
			},
		},
	},
	/** The rows are in the DOM and not painted yet: the window measures the ones it has brought. */
	updated(): void
	{
		this.$emit('rendered');
	},
	methods: {
		/**
		 * From the top of the rows to the bottom of the area they are seen in: the frame of the viewport layout,
		 * which goes back to its top for the new rows, or the window.
		 */
		getRoom(): number
		{
			const table = this.$el as HTMLTableElement;
			const header = table.tHead?.offsetHeight ?? 0;
			if (this.grid.layout === GridLayout.Viewport)
			{
				const viewport = table.parentElement as HTMLElement;

				return Math.max(0, viewport.clientHeight - header);
			}

			const top = table.getBoundingClientRect().top + header;

			return Math.max(0, document.documentElement.clientHeight - top);
		},
		handleRowFocus(rowId: RowId, hasFocus: boolean): void
		{
			const rest = this.focusedRowIds.filter((id: RowId): boolean => id !== rowId);
			this.focusedRowIds = hasFocus ? [...rest, rowId] : rest;
		},
		/**
		 * The arrows on a header or a row of a grouped list move the focus over the headers and the rows, as in a tree
		 * grid; the header and a row of the tree take their own keys first, a control in a row keeps them. The view
		 * moves only as much as it takes (App.handleFocusIn); a header out of the window is brought into sight.
		 */
		handleBodyKeydown(event: KeyboardEvent): void
		{
			const row = event.target as HTMLElement;
			const body = event.currentTarget as HTMLElement;
			if (
				this.grid.grouping === null
				|| event.defaultPrevented
				|| event.ctrlKey
				|| event.metaKey
				|| event.shiftKey
				|| row.parentElement !== body
			)
			{
				return;
			}

			const entries = this.grid.bodyEntries;
			const target = getGroupKeyTarget(entries, Number(row.getAttribute('aria-rowindex')) - 2, event.key, event.altKey);
			if (target === null)
			{
				return;
			}

			// Taken with nowhere to go too: the frame does not scroll by the arrow instead.
			event.preventDefault();
			if (target === -1)
			{
				return;
			}

			const element = body.querySelector<HTMLElement>(`:scope > tr[aria-rowindex="${target + 2}"]`);
			const entry = entries[target];
			if (element)
			{
				element.focus({ preventScroll: true });
			}
			else if (entry.kind === 'group')
			{
				this.grid.revealGroup(entry.group.key, { smooth: false, align: 'nearest', focus: true, highlight: false });
			}
		},
	},
	template: `
		<table
			class="ui-data-grid-table"
			:class="tableClasses"
			data-testid="ui-data-grid-table"
			:role="grid.isStructured ? 'treegrid' : null"
			:style="tableStyle"
			:aria-rowcount="grid.totalCount + 1"
			:aria-busy="grid.isLoading"
		>
			<colgroup>
				<col v-if="grid.hasDragColumn" :style="{ width: ServiceColumnWidth.Drag + 'px' }"/>
				<col v-if="grid.hasCheckboxColumn" :style="{ width: ServiceColumnWidth.Checkbox + 'px' }"/>
				<col v-if="grid.hasActionsColumn" :style="{ width: ServiceColumnWidth.Actions + 'px' }"/>
				<col
					v-for="column in grid.visibleColumns"
					:key="column.id"
					:style="column.id === grid.growColumnId ? null : { width: grid.getColumnWidth(column.id) + 'px' }"
				/>
				<col v-if="!grid.growColumnId"/>
			</colgroup>
			<thead>
				<tr class="ui-data-grid-table__row">
					<th
						v-if="grid.hasDragColumn"
						class="ui-data-grid-table__cell ui-data-grid-table__header-cell --service --drag"
						scope="col"
					/>
					<SelectAllCell v-if="grid.hasCheckboxColumn"/>
					<ColumnSettings v-if="grid.hasActionsColumn"/>
					<HeaderCell v-for="column in grid.visibleColumns" :key="column.id" :column="column"/>
					<td
						v-if="!grid.growColumnId"
						class="ui-data-grid-table__cell ui-data-grid-table__header-cell --filler"
						aria-hidden="true"
					/>
				</tr>
			</thead>
			<tbody @keydown="handleBodyKeydown">
				<template v-if="!isReplacing">
					<template v-for="item in bodyItems" :key="item.key">
						<tr v-if="!item.entry" class="ui-data-grid-table__spacer" aria-hidden="true">
							<td :colspan="columnCount" :style="{ height: item.height + 'px' }"/>
						</tr>
						<BodyRow
							v-else-if="item.entry.kind === 'row'"
							:row="item.entry.row"
							:rowIndex="item.index"
							:level="item.entry.level"
							@focusChange="handleRowFocus"
						/>
						<GroupRow
							v-else-if="item.entry.kind === 'group'"
							:entry="item.entry"
							:rowIndex="item.index"
							:stuck="item.entry.group.key === stuckGroupKey"
							:push="groupPush && groupPush.key === item.entry.group.key ? groupPush.push : 0"
						/>
						<ComposerRow v-else-if="item.entry.kind === 'composer'" :entry="item.entry" :rowIndex="item.index"/>
						<NodeRow v-else :entry="item.entry" :rowIndex="item.index"/>
					</template>
				</template>
				<SkeletonRow
					v-for="index in skeletonCount"
					:key="'skeleton-' + index"
					:index="index"
					:style="frozenRowHeight && isReplacing ? { height: frozenRowHeight + 'px' } : null"
				/>
				<tr v-if="skeletonSpacer > 0" class="ui-data-grid-table__spacer" aria-hidden="true">
					<td :colspan="columnCount" :style="{ height: skeletonSpacer + 'px' }"/>
				</tr>
			</tbody>
		</table>
	`,
});
