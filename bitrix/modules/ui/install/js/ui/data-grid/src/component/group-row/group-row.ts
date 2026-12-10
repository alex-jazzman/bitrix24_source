import { Loc } from 'main.core';
import { Outline } from 'ui.icon-set.api.core';
import 'ui.icon-set.outline';
import { BMenu } from 'ui.system.menu.vue';
import { Checkbox, CheckboxSize } from 'ui.system.checkbox.vue';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import { defineComponent, type PropType } from 'ui.vue3';

import { GRID_CONTEXT_KEY } from '../../const/const';
import { startAdding } from '../../feature/add-row/add-row';
import { collapseOtherGroups } from '../../feature/change-grouping/change-grouping';
import { getFilterItem, isFilterItemActive, toggleFilterItem } from '../../feature/filter-by-value/filter-by-value';
import { toggleGroup } from '../../feature/load-node/load-node';
import { vHint } from '../../lib/hint/v-hint';
import { hint } from '../../lib/hint/hint';
import { isInteractiveTarget } from '../../lib/interactive-target/interactive-target';
import { readTone } from '../../lib/avatar-tone/avatar-tone';
import { releaseMenuFocus } from '../../lib/focus/release-focus';
import { getButtonNode, type GridMenuItem, type GridMenuOptions } from '../../lib/menu-options/menu-options';
import { useGridStore } from '../../model/grid/grid';
import {
	type ColumnFilter,
	type FilterItem,
	type GridColumn,
	type GridContext,
	type GridGroup,
	type GroupEntry,
} from '../../model/grid/types';
import { GridCell } from '../grid-cell/grid-cell';
import { GroupGrip } from '../group-grip/group-grip';
import { GroupSummary } from './group-summary';

import './group-row.css';

/**
 * The header of a group: its value as a cell of the column draws it, the count of its rows and its totals under
 * their columns. A click or the arrow keys collapse and expand it; its checkbox selects the group whole, the rows
 * not loaded too. Shown in the frame of the grid, it stays at the top while its rows scroll under it.
 *
 * The header seen stuck over the rows of its open group is marked (`stuck`, read by the grid with the scroll) by
 * a denser line. Collapsed from there, the group takes its header back to its place right under the header of the
 * table, so the groups after it come up under it rather than the header going off with the rows.
 */
export const GroupRow = defineComponent({
	name: 'UiDataGridGroupRow',
	directives: {
		hint: vHint,
	},
	components: {
		BMenu,
		GroupGrip,
		Checkbox,
		GridCell,
		GroupSummary,
		UiButton,
	},
	inject: {
		context: { from: GRID_CONTEXT_KEY },
	},
	props: {
		entry: {
			type: Object as PropType<GroupEntry>,
			required: true,
		},
		rowIndex: {
			type: Number,
			default: 0,
		},
		/** The header is the one seen stuck under the header of the table, its group open. */
		stuck: {
			type: Boolean,
			default: false,
		},
		/** How far the next header pushes this stuck one up, px (read by the grid with the scroll). */
		push: {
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
			CheckboxSize,
			Outline,
			hint,
		};
	},
	data()
	{
		return {
			isMenuShown: false,
			menuAnchor: null as HTMLElement | null,
			/** The colour of the picture of the value, the header tinted by it (lib/avatar-tone), or none. */
			tone: null as string | null,
		};
	},
	computed: {
		group(): GridGroup
		{
			return this.entry.group;
		},
		/** The column grouped by, its value on one line: the header is a line high. */
		column(): GridColumn | null
		{
			const column = this.grid.columns.find((item: GridColumn): boolean => item.id === this.grid.grouping?.columnId);

			return column ? { ...column, lines: 1, wrap: false, editable: false } : null;
		},
		emptyTitle(): string
		{
			return this.column?.emptyGroupTitle ?? Loc.getMessage('UI_DATA_GRID_EMPTY_GROUP') ?? '';
		},
		/**
		 * The columns before the first one with a total of the group, the first column aside: the header of the group
		 * spans them. A total of the first column stays under the header, which keeps its room up to the next total.
		 */
		labelSpan(): number
		{
			const columns = this.grid.visibleColumns;
			const aggregates = this.group.aggregates ?? {};
			const first = columns.findIndex((column: GridColumn, index: number): boolean => {
				return index > 0 && aggregates[column.id] !== undefined;
			});

			return first === -1 ? columns.length : first;
		},
		restColumns(): GridColumn[]
		{
			return this.grid.visibleColumns.slice(this.labelSpan);
		},
		/** The columns whose total is a summary of the collapsed group, its people or the bar of its values. */
		summaryColumnIds(): string[]
		{
			const aggregates = this.group.aggregates ?? {};

			return this.restColumns
				.filter((column: GridColumn): boolean => column.aggregate === 'people' || column.aggregate === 'distribution')
				.filter((column: GridColumn): boolean => aggregates[column.id] !== undefined)
				.map((column: GridColumn): string => column.id);
		},
		/** The place of the group among the groups loaded, from one, for a reader that walks the tree grid. */
		groupPosition(): number
		{
			return this.grid.groups.findIndex((item: GridGroup): boolean => item.key === this.group.key) + 1;
		},
		/** The count of the groups, unknown (-1) while more of them may come. */
		groupSetSize(): number
		{
			return this.grid.hasMoreGroups ? -1 : this.grid.groups.length;
		},
		isSelected(): boolean
		{
			return this.grid.isGroupSelected(this.group.key);
		},
		isHighlighted(): boolean
		{
			return this.grid.highlightedGroupKeys.includes(this.group.key);
		},
		/** The rows of the group can be added in it: the composer takes the value of the group. */
		canAdd(): boolean
		{
			return (this.context as GridContext).quickAdd !== null;
		},
		/**
		 * The label keeps clear of the service columns, which stay in place as the table scrolls sideways, and keeps
		 * the padding of its cell: it stays where it stands, by the values of a pinned first column.
		 */
		labelStyle(): { [property: string]: string }
		{
			return { left: `calc(${this.grid.serviceColumnsWidth}px + var(--ui-data-grid-cell-padding-lr))` };
		},
		/** What the menu of a group does with the group: the actions on all the groups are in the menu of the list. */
		menuOptions(): GridMenuOptions
		{
			const items: GridMenuItem[] = [
				{
					id: 'ui-data-grid-group-menu-select',
					title: Loc.getMessage(this.isSelected ? 'UI_DATA_GRID_DESELECT_GROUP_ROWS' : 'UI_DATA_GRID_SELECT_GROUP_ROWS') ?? '',
					onClick: (): void => this.grid.toggleGroupSelected(this.group.key),
				},
				{
					id: 'ui-data-grid-group-menu-collapse-others',
					title: Loc.getMessage('UI_DATA_GRID_COLLAPSE_OTHER_GROUPS') ?? '',
					onClick: (): void => collapseOtherGroups(this.grid, (this.context as GridContext).dataSource, this.group.key),
				},
			];
			if (this.canAdd)
			{
				items.unshift({
					id: 'ui-data-grid-group-menu-add',
					title: Loc.getMessage('UI_DATA_GRID_ADD_TO_GROUP') ?? '',
					icon: Outline.PLUS_M,
					onClick: (): void => this.add(),
				});
			}

			const filterItem = this.filterItem;
			if (filterItem)
			{
				const filter = this.column?.filter as ColumnFilter;
				// The item toggles: a group already in the filter is taken out of it.
				const isActive = isFilterItemActive(this.grid.filterValues, filter, filterItem);
				items.push({
					id: 'ui-data-grid-group-menu-filter',
					title: Loc.getMessage(isActive ? 'UI_DATA_GRID_FILTER_GROUP_REMOVE' : 'UI_DATA_GRID_FILTER_GROUP') ?? '',
					onClick: (): void => {
						const { filterId } = this.context as GridContext;
						toggleFilterItem(filterId as string, filter, filterItem).catch(() => {});
					},
				});
			}

			return {
				bindElement: this.menuAnchor as HTMLElement,
				items,
			};
		},
		/** The value of the group as an item of the filter of the page, for a column that filters by its values. */
		filterItem(): FilterItem | null
		{
			const column = this.column;
			if (!column?.filter || !(this.context as GridContext).filterId || this.group.value === null)
			{
				return null;
			}

			return getFilterItem(column, this.group.value);
		},
	},
	watch: {
		/** Another value has another picture: its tone is read once the value is drawn. */
		'group.value': function(): void
		{
			void this.$nextTick((): void => this.readTone());
		},
	},
	mounted(): void
	{
		this.readTone();
	},
	methods: {
		/** The tone of the picture of the value, read once a picture: a header shown anew takes it at once. */
		readTone(): void
		{
			const key = this.group.key;
			void readTone((this.$el as HTMLElement).querySelector('.ui-data-grid-group-row__value')).then((tone: string | null): void => {
				if (this.group.key === key)
				{
					this.tone = tone;
				}
			});
		},
		toggle(): void
		{
			const isStuck = this.stuck && !this.entry.collapsed;
			toggleGroup(this.grid, (this.context as GridContext).dataSource, this.group.key);
			if (isStuck)
			{
				this.grid.revealGroup(this.group.key);
			}
		},
		add(): void
		{
			void startAdding(this.grid, (this.context as GridContext).dataSource, { group: this.group.key });
		},
		handleAnimationEnd(event: AnimationEvent): void
		{
			if (event.animationName === 'ui-data-grid-group-row-highlight')
			{
				this.grid.forgetGroupHighlight(this.group.key);
			}
		},
		/** A link or a button of the value, such as the name of a project, does its own thing. */
		handleClick(event: MouseEvent): void
		{
			if (!isInteractiveTarget(event.target, this.$el as Element))
			{
				this.toggle();
			}
		},
		handleKeydown(event: KeyboardEvent): void
		{
			if (event.target !== event.currentTarget)
			{
				return;
			}

			const toggles = event.key === 'Enter' || event.key === ' '
				|| (event.key === 'ArrowLeft' && !this.entry.collapsed)
				|| (event.key === 'ArrowRight' && this.entry.collapsed);
			if (toggles)
			{
				event.preventDefault();
				this.toggle();
			}
		},
		openMenu(): void
		{
			this.menuAnchor = getButtonNode(this.$refs.menuButton);
			this.isMenuShown = true;
		},
		handleMenuClose(): void
		{
			this.isMenuShown = false;
			this.menuAnchor = null;
			releaseMenuFocus(this.$refs.menu as HTMLElement | undefined);
		},
	},
	template: `
		<tr
			class="ui-data-grid-table__row ui-data-grid-group-row"
			:class="{
				'--collapsed': entry.collapsed,
				'--selected': isSelected,
				'--highlighted': isHighlighted,
				'--stuck': stuck,
				'--toned': tone !== null,
				'--pushed': push > 0,
			}"
			:style="{ '--ui-data-grid-group-tone': tone ?? null, '--ui-data-grid-group-push': push > 0 ? push + 'px' : null }"
			:aria-rowindex="rowIndex + 2"
			:aria-expanded="!entry.collapsed"
			aria-level="1"
			:aria-posinset="groupPosition"
			:aria-setsize="groupSetSize"
			tabindex="0"
			:data-testid="'ui-data-grid-group-' + group.key"
			@click="handleClick"
			@keydown="handleKeydown"
			@animationend="handleAnimationEnd"
		>
			<td v-if="grid.hasDragColumn" class="ui-data-grid-table__cell --service --drag">
				<GroupGrip v-if="grid.rowDrag?.groups" :entry="entry"/>
			</td>
			<td v-if="grid.hasCheckboxColumn" class="ui-data-grid-table__cell --service --checkbox" @click.stop>
				<Checkbox
					:modelValue="isSelected"
					:size="CheckboxSize.Md"
					:aria-label="loc('UI_DATA_GRID_SELECT_GROUP')"
					:data-testid="'ui-data-grid-group-checkbox-' + group.key"
					@update:modelValue="grid.toggleGroupSelected(group.key)"
				/>
			</td>
			<td v-if="grid.hasActionsColumn" class="ui-data-grid-table__cell --service --actions" @click.stop>
				<span
					ref="menu"
					v-hint="hint(loc('UI_DATA_GRID_GROUP_ACTIONS'))"
					class="ui-data-grid-group-row__menu ui-data-grid__icon-button"
					data-ui-tooltip=""
				>
					<UiButton
						ref="menuButton"
						:text="loc('UI_DATA_GRID_GROUP_ACTIONS')"
						:leftIcon="Outline.MORE_M"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.PLAIN_NO_ACCENT"
						:dataset="{ testid: 'ui-data-grid-group-menu-' + group.key }"
						collapsed
						@click="openMenu"
					/>
					<BMenu v-if="isMenuShown" :options="menuOptions" @close="handleMenuClose"/>
				</span>
			</td>
			<td :colspan="labelSpan" class="ui-data-grid-table__cell ui-data-grid-group-row__label-cell">
				<div class="ui-data-grid-group-row__label" :style="labelStyle">
					<span class="ui-icon-set ui-data-grid-group-row__chevron" :class="'--' + Outline.CHEVRON_DOWN_L"/>
					<span class="ui-data-grid-group-row__value" :class="{ '--empty': group.value === null }">
						<GridCell v-if="group.value !== null && column" :column="column" :value="group.value" :rowId="entry.key"/>
						<template v-else>{{ emptyTitle }}</template>
					</span>
					<span class="ui-data-grid-group-row__count" data-testid="ui-data-grid-group-count">{{ group.count }}</span>
					<span
						v-if="canAdd"
						v-hint="hint(loc('UI_DATA_GRID_ADD_TO_GROUP'))"
						class="ui-data-grid-group-row__add ui-data-grid__icon-button"
						data-ui-tooltip=""
						@click.stop
					>
						<UiButton
							:text="loc('UI_DATA_GRID_ADD_TO_GROUP')"
							:leftIcon="Outline.PLUS_M"
							:size="ButtonSize.SMALL"
							:style="AirButtonStyle.TINTED"
							:dataset="{ testid: 'ui-data-grid-group-add-' + group.key }"
							collapsed
							@click="add"
						/>
					</span>
				</div>
			</td>
			<td
				v-for="column in restColumns"
				:key="column.id"
				class="ui-data-grid-table__cell ui-data-grid-group-row__total"
				:data-column-id="column.id"
			>
				<GroupSummary
					v-if="summaryColumnIds.includes(column.id)"
					:column="column"
					:value="group.aggregates[column.id]"
					:collapsed="entry.collapsed"
					:groupKey="group.key"
				/>
				<GridCell
					v-else-if="group.aggregates && group.aggregates[column.id] !== undefined"
					:column="{ ...column, editable: false }"
					:value="group.aggregates[column.id]"
					:rowId="entry.key"
				/>
			</td>
		</tr>
	`,
});
