import { Loc } from 'main.core';
import { Outline } from 'ui.icon-set.api.core';
import 'ui.icon-set.outline';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import { defineComponent, type PropType } from 'ui.vue3';

import { GRID_CONTEXT_KEY, LoadingState, NodeStatus } from '../../const/const';
import { showMore } from '../../feature/change-query/change-query';
import { loadNode } from '../../feature/load-node/load-node';
import { useGridStore } from '../../model/grid/grid';
import {
	type GridContext,
	type MoreEntry,
	type MoreGroupsEntry,
	type NoticeEntry,
	type PendingEntry,
} from '../../model/grid/types';
import { SkeletonRow } from '../skeleton-row/skeleton-row';

import './node-row.css';

type NodeEntry = PendingEntry | MoreEntry | MoreGroupsEntry | NoticeEntry;

/** The room a level of the tree takes before the rows of the level, px. */
export const TREE_INDENT = 24;

/**
 * What stands for the rows of a group or the children of a row not shown yet: the placeholders of a page on its
 * way, the first of which asks for it as it comes into sight, or the button that brings the next page, and the
 * page of groups after the loaded ones.
 */
export const NodeRow = defineComponent({
	name: 'UiDataGridNodeRow',
	components: {
		SkeletonRow,
		UiButton,
	},
	inject: {
		context: { from: GRID_CONTEXT_KEY },
	},
	props: {
		entry: {
			type: Object as PropType<NodeEntry>,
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
			AirButtonStyle,
			ButtonSize,
			Outline,
		};
	},
	data()
	{
		return {
			/**
			 * The step of the cascade the note or the button comes in with as its group is expanded, null for none
			 * (grid-table.css). The placeholders never take one: the rows replace them.
			 */
			cascadeStep: null as number | null,
		};
	},
	computed: {
		columnCount(): number
		{
			return this.grid.visibleColumns.length + this.grid.serviceColumnCount;
		},
		isLoading(): boolean
		{
			if (this.entry.kind === 'notice')
			{
				return false;
			}

			if (this.entry.kind === 'more-groups')
			{
				return this.grid.loading === LoadingState.Append;
			}

			return this.grid.nodes[this.entry.node]?.status === NodeStatus.Loading;
		},
		buttonText(): string
		{
			if (this.entry.kind === 'more-groups')
			{
				return Loc.getMessage('UI_DATA_GRID_SHOW_MORE_GROUPS') ?? '';
			}

			if (this.entry.kind === 'more' && this.entry.failed)
			{
				return Loc.getMessage('UI_DATA_GRID_LOAD_RETRY') ?? '';
			}

			const count = this.entry.kind === 'more' ? Math.min(this.entry.rest, this.grid.pageSize) : 0;

			return Loc.getMessage('UI_DATA_GRID_SHOW_MORE_ROWS', { '#COUNT#': String(count) }) ?? '';
		},
		/**
		 * The text of the button starts where the values of the rows it brings do: after the service columns, the
		 * padding of a cell and the steps of their level in the tree.
		 */
		contentStyle(): { [property: string]: string }
		{
			const level = this.entry.kind === 'more-groups' ? 0 : this.entry.level;
			const steps = this.grid.isTree && this.entry.kind !== 'more-groups' ? level + 1 : level;

			return {
				'--ui-data-grid-node-offset': `${this.grid.serviceColumnsWidth + steps * TREE_INDENT}px`,
			};
		},
		testId(): string
		{
			if (this.entry.kind === 'notice')
			{
				return `ui-data-grid-notice-${this.entry.rowId}`;
			}

			return this.entry.kind === 'more-groups' ? 'ui-data-grid-more-groups' : `ui-data-grid-more-${this.entry.node}`;
		},
		hasFilter(): boolean
		{
			return Boolean((this.context as GridContext).filterId);
		},
		cascadeStyle(): { [property: string]: string } | null
		{
			return this.cascadeStep === null ? null : { '--ui-data-grid-cascade-step': String(this.cascadeStep) };
		},
	},
	created(): void
	{
		// Once, as the row is created and untracked, as a body row takes it (BodyRow).
		this.cascadeStep = this.grid.getCascadeStep(this.rowIndex);
	},
	mounted(): void
	{
		// Any placeholder in sight asks: scrolled into the middle of a group, its first one is out of the window.
		// The node then loading, the others are not asked for again.
		if (this.entry.kind === 'pending')
		{
			void loadNode(this.grid, (this.context as GridContext).dataSource, this.entry.node);
		}
	},
	methods: {
		resetFilter(): void
		{
			(this.context as GridContext).resetFilter();
		},
		dismiss(): void
		{
			if (this.entry.kind === 'notice')
			{
				this.grid.dismissAdded(this.entry.rowId);
			}
		},
		/** The cascade ends with the move of the cells. Its class goes: a row moved in the table would replay it. */
		handleAnimationEnd(event: AnimationEvent): void
		{
			if (event.animationName === 'ui-data-grid-row-cascade-shift')
			{
				this.cascadeStep = null;
			}
		},
		handleClick(): void
		{
			const dataSource = (this.context as GridContext).dataSource;
			if (this.entry.kind === 'more-groups')
			{
				void showMore(this.grid, dataSource);
			}
			else if (this.entry.kind === 'more')
			{
				// A failed first page is asked for again in place of nothing, a later one under the rows loaded.
				const loadedPages = this.grid.nodes[this.entry.node]?.loadedPages ?? 0;
				void loadNode(this.grid, dataSource, this.entry.node, loadedPages > 0);
			}
		},
	},
	template: `
		<SkeletonRow
			v-if="entry.kind === 'pending'"
			:index="entry.index + 1"
			:aria-rowindex="rowIndex + 2"
			class="ui-data-grid-node-row --pending"
		/>
		<tr
			v-else-if="entry.kind === 'notice'"
			class="ui-data-grid-table__row ui-data-grid-node-row --notice"
			:class="{ '--cascade': cascadeStep !== null }"
			:style="cascadeStyle"
			:aria-rowindex="rowIndex + 2"
			:data-testid="testId"
			@animationend="handleAnimationEnd"
		>
			<td :colspan="columnCount" class="ui-data-grid-table__cell ui-data-grid-node-row__cell">
				<div class="ui-data-grid-node-row__content" :style="contentStyle" role="status">
					<span class="ui-icon-set ui-data-grid-node-row__icon" :class="'--' + Outline.INFO_CIRCLE" aria-hidden="true"/>
					<span class="ui-data-grid-node-row__text">{{ loc('UI_DATA_GRID_ADDED_OUTSIDE_FILTER') }}</span>
					<UiButton
						v-if="hasFilter"
						:text="loc('UI_DATA_GRID_RESET_FILTER')"
						:size="ButtonSize.EXTRA_SMALL"
						:style="AirButtonStyle.PLAIN_ACCENT"
						:dataset="{ testid: testId + '-reset' }"
						@click="resetFilter"
					/>
					<UiButton
						:text="loc('UI_DATA_GRID_HIDE_ROW')"
						:size="ButtonSize.EXTRA_SMALL"
						:style="AirButtonStyle.PLAIN_NO_ACCENT"
						:dataset="{ testid: testId + '-dismiss' }"
						@click="dismiss"
					/>
				</div>
			</td>
		</tr>
		<tr
			v-else
			class="ui-data-grid-table__row ui-data-grid-node-row"
			:class="{ '--cascade': cascadeStep !== null }"
			:style="cascadeStyle"
			:aria-rowindex="rowIndex + 2"
			@animationend="handleAnimationEnd"
		>
			<td :colspan="columnCount" class="ui-data-grid-table__cell ui-data-grid-node-row__cell">
				<div class="ui-data-grid-node-row__content" :style="contentStyle">
					<span v-if="entry.kind === 'more' && entry.failed" class="ui-data-grid-node-row__error">
						{{ loc('UI_DATA_GRID_NODE_LOAD_ERROR') }}
					</span>
					<UiButton
						:text="buttonText"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.PLAIN_NO_ACCENT"
						:dataset="{ testid: testId }"
						:loading="isLoading"
						@click="handleClick"
					/>
				</div>
			</td>
		</tr>
	`,
});
