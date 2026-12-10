import { Dom, Event, Loc, Type } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { BMenu } from 'ui.system.menu.vue';
import { Text2Xs } from 'ui.system.typography.vue';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import { defineComponent, type PropType } from 'ui.vue3';

import { hideHint, showHint, vHint } from '../../lib/hint/v-hint';
import { getButtonNode, type GridMenuItem, type GridMenuOptions } from '../../lib/menu-options/menu-options';
import { ColumnWidth, GRID_CONTEXT_KEY, GridDensity, SortDirection, type SortDirectionValue } from '../../const/const';
import { setGrouping } from '../../feature/change-grouping/change-grouping';
import { clearSort, sortByColumn } from '../../feature/change-query/change-query';
import { canWrapColumn, getColumnMeta, getColumnToolCount, getWrapToggle } from '../../lib/cell-type/cell-type';
import { trackColumnDrag } from '../../lib/column-drag/column-drag';
import { fitColumnWidth, getStickyOffsetVariable } from '../../lib/column-layout/column-layout';
import { useGridStore } from '../../model/grid/grid';
import { type GridColumn, type GridContext } from '../../model/grid/types';
import { releaseMenuFocus } from '../../lib/focus/release-focus';
import { getMarkupText, hint, type HintValue } from '../../lib/hint/hint';
import { vOverflowHint } from '../../lib/overflow-hint/overflow-hint';

import './header-cell.css';

const HEADER_CONTROLS_WIDTH = 48;

let lastHintId = 0;

export const HeaderCell = defineComponent({
	name: 'UiDataGridHeaderCell',
	components: {
		BIcon,
		BMenu,
		Text2Xs,
		UiButton,
	},
	directives: {
		'overflow-hint': vOverflowHint,
		hint: vHint,
	},
	inject: {
		context: { from: GRID_CONTEXT_KEY },
	},
	props: {
		column: {
			type: Object as PropType<GridColumn>,
			required: true,
		},
	},
	setup()
	{
		return {
			hint,
			grid: useGridStore(),
			AirButtonStyle,
			ButtonSize,
			Outline,
		};
	},
	data()
	{
		lastHintId += 1;

		return {
			isMenuShown: false,
			isResizing: false,
			hintId: `ui-data-grid-column-hint-${lastHintId}`,
		};
	},
	computed: {
		isPinned(): boolean
		{
			return this.grid.isPinned(this.column.id);
		},
		/** The last pinned column borders the scrolled part of the table. */
		isLastPinned(): boolean
		{
			const pinned = this.grid.pinnedColumns;

			return pinned.length > 0 && pinned[pinned.length - 1].id === this.column.id;
		},
		/** The title of a column aligned to the right ends where its values do. */
		isNumeric(): boolean
		{
			return getColumnMeta(this.column).align === 'right';
		},
		/** Such a column keeps room for the tools of its cells at the right edge, and its menu stands in it. */
		toolCount(): number
		{
			return this.isNumeric ? getColumnToolCount(this.column) : 0;
		},
		/** The rows can be grouped by the column: it says so and the data source gives the groups. */
		canGroup(): boolean
		{
			return Boolean(this.column.groupable) && Type.isFunction((this.context as GridContext).dataSource.fetchGroups);
		},
		hasHint(): boolean
		{
			return Type.isStringFilled(this.column.hint);
		},
		columnHint(): HintValue
		{
			const value = hint(this.column.hint ?? '');

			return value === '' ? '' : { ...value, html: this.column.hintHtml === true };
		},
		/** What a screen reader tells of the sign: the text of the hint, markup or not. */
		hintText(): string
		{
			const text = this.column.hint ?? '';

			return this.column.hintHtml === true ? getMarkupText(text) : text;
		},
		sortDirection(): SortDirectionValue | null
		{
			const sort = this.grid.shownSort;

			return sort?.columnId === this.column.id ? sort.direction : null;
		},
		ariaSort(): string | null
		{
			if (!this.column.sortable)
			{
				return null;
			}

			if (this.sortDirection === null)
			{
				return 'none';
			}

			return this.sortDirection === SortDirection.Asc ? 'ascending' : 'descending';
		},
		sortIcon(): string
		{
			return this.sortDirection === SortDirection.Desc ? Outline.ARROW_DOWN_M : Outline.ARROW_TOP_M;
		},
		cellStyle(): { [property: string]: string }
		{
			const pinnedIndex = this.grid.pinnedIndexes[this.column.id];
			const style: { [property: string]: string } = { '--ui-data-grid-tools': String(this.toolCount) };
			if (pinnedIndex !== undefined)
			{
				style['--ui-data-grid-sticky-offset'] = `var(${getStickyOffsetVariable(pinnedIndex)})`;
			}

			return style;
		},
		/** The columns of its part, pinned or not, in their order: it moves among them only. */
		partIds(): string[]
		{
			return this.grid.visibleColumns
				.filter((column: GridColumn): boolean => this.grid.isPinned(column.id) === this.isPinned)
				.map((column: GridColumn): string => column.id);
		},
		/** The title drags its column, and shows the grip for it, when the part has another place for it. */
		isMovable(): boolean
		{
			return this.grid.features.movable && this.partIds.length > 1;
		},
		/** The grip stands in the side padding of the title, which the compact density makes narrow. */
		dragIconSize(): number
		{
			return this.grid.density === GridDensity.Medium ? 16 : 20;
		},
		/**
		 * A step of the column to the left or to the right within its part, the keyboard way to drag it. The items
		 * name the sides of the screen: in a right-to-left table the left one is the next place, not the previous.
		 */
		moveMenuItems(): GridMenuItem[]
		{
			if (!this.grid.features.movable)
			{
				return [];
			}

			const isRtl = getComputedStyle(this.$el as HTMLElement).direction === 'rtl';
			const sides = [
				{ side: 'left', step: isRtl ? 1 : -1, phrase: 'UI_DATA_GRID_MOVE_COLUMN_LEFT', icon: Outline.ARROW_LEFT_M },
				{ side: 'right', step: isRtl ? -1 : 1, phrase: 'UI_DATA_GRID_MOVE_COLUMN_RIGHT', icon: Outline.ARROW_RIGHT_M },
			] as const;

			return sides.flatMap(({ side, step, phrase, icon }): GridMenuItem[] => {
				const neighborId = this.grid.getColumnNeighbor(this.column.id, step);
				if (neighborId === null)
				{
					return [];
				}

				return [{
					id: `ui-data-grid-column-menu-move-${side}`,
					title: Loc.getMessage(phrase) ?? '',
					icon,
					onClick: (): void => this.grid.moveColumn(this.column.id, neighborId),
				}];
			});
		},
		/**
		 * A column the user sorted by gives the rows their own order back: a click on its title only toggles the
		 * direction. The order of the source (defaultSort) has nothing to reset.
		 */
		sortResetItems(): GridMenuItem[]
		{
			if (this.grid.sort?.columnId !== this.column.id)
			{
				return [];
			}

			return [{
				id: 'ui-data-grid-column-menu-sort-reset',
				title: Loc.getMessage('UI_DATA_GRID_SORT_RESET') ?? '',
				icon: Outline.CROSS_M,
				onClick: (): void => {
					void clearSort(this.grid, (this.context as GridContext).dataSource);
				},
			}];
		},
		menuOptions(): GridMenuOptions
		{
			const items: GridMenuItem[] = [];
			if (this.column.sortable)
			{
				items.push(
					{
						id: 'ui-data-grid-column-menu-sort-asc',
						title: Loc.getMessage('UI_DATA_GRID_SORT_ASC') ?? '',
						icon: Outline.ARROW_TOP_M,
						isSelected: this.sortDirection === SortDirection.Asc,
						onClick: (): void => {
							void this.sort(SortDirection.Asc);
						},
					},
					{
						id: 'ui-data-grid-column-menu-sort-desc',
						title: Loc.getMessage('UI_DATA_GRID_SORT_DESC') ?? '',
						icon: Outline.ARROW_DOWN_M,
						isSelected: this.sortDirection === SortDirection.Desc,
						onClick: (): void => {
							void this.sort(SortDirection.Desc);
						},
					},
					...this.sortResetItems,
				);
			}

			if (canWrapColumn(this.column))
			{
				const { isWrapped, lines, wrap } = getWrapToggle(this.column);
				items.push({
					id: 'ui-data-grid-column-menu-wrap',
					title: Loc.getMessage('UI_DATA_GRID_WRAP_TEXT') ?? '',
					icon: Outline.ALIGN_JUSTIFY,
					isSelected: isWrapped,
					onClick: (): void => {
						this.grid.setColumnLines(this.column.id, lines, wrap);
					},
				});
			}

			if (this.canGroup)
			{
				const isGrouped = this.grid.grouping?.columnId === this.column.id;
				items.push({
					id: 'ui-data-grid-column-menu-group',
					title: Loc.getMessage(isGrouped ? 'UI_DATA_GRID_UNGROUP' : 'UI_DATA_GRID_GROUP_BY') ?? '',
					icon: Outline.LAYERS,
					isSelected: isGrouped,
					onClick: (): void => {
						const grouping = isGrouped ? null : { columnId: this.column.id, direction: SortDirection.Asc };
						void setGrouping(this.grid, (this.context as GridContext).dataSource, grouping);
					},
				});
			}

			items.push(
				{
					id: 'ui-data-grid-column-menu-pin',
					title: Loc.getMessage(this.isPinned ? 'UI_DATA_GRID_UNPIN_COLUMN' : 'UI_DATA_GRID_PIN_COLUMN') ?? '',
					icon: this.isPinned ? Outline.UNPIN : Outline.PIN,
					onClick: (): void => this.grid.setColumnPinned(this.column.id, !this.isPinned),
				},
				...this.moveMenuItems,
			);
			if (!this.grid.lockedColumnIds.includes(this.column.id))
			{
				items.push({
					id: 'ui-data-grid-column-menu-hide',
					title: Loc.getMessage('UI_DATA_GRID_HIDE_COLUMN') ?? '',
					icon: Outline.CROSSED_EYE,
					onClick: (): void => this.grid.toggleColumnVisibility(this.column.id),
				});
			}

			return {
				bindElement: getButtonNode(this.$refs.menuButton),
				items,
			};
		},
	},
	methods: {
		handleMenuClose(): void
		{
			this.isMenuShown = false;
			releaseMenuFocus(this.$refs.menuWrapper as HTMLElement | undefined);
		},
		sort(direction: SortDirectionValue | null = null): Promise<void>
		{
			return sortByColumn(this.grid, (this.context as GridContext).dataSource, this.column.id, direction);
		},
		/**
		 * A title dragged sideways moves its column within its part; a press without a move stays a click.
		 * A press on the grip takes the column at once: the grip does not sort.
		 */
		handleDragStart(event: PointerEvent): void
		{
			const target = event.target as HTMLElement;
			const isControl = Boolean(target.closest(
				'.ui-data-grid-header-cell__resizer, .ui-data-grid-header-cell__menu, .ui-data-grid-header-cell__hint',
			));
			if (!this.isMovable || event.button !== 0 || event.pointerType === 'touch' || isControl)
			{
				return;
			}

			trackColumnDrag(event, {
				header: this.$el as HTMLElement,
				columnId: this.column.id,
				partIds: this.partIds,
				isPinned: this.isPinned,
				isImmediate: Boolean(target.closest('.ui-data-grid-header-cell__drag')),
				onDrop: (targetId: string): Promise<void> => {
					this.grid.moveColumn(this.column.id, targetId);

					return this.$nextTick();
				},
			});
		},
		/**
		 * The hint belongs to an element hidden from a screen reader: its tooltip adds itself to aria-describedby
		 * of that element, and the button keeps the one description that is always there.
		 */
		getHintTarget(): HTMLElement | undefined
		{
			return (this.$refs.hintIcon ?? this.$refs.hintSign) as HTMLElement | undefined;
		},
		/** The keyboard on the button the hint is told by shows the hint. */
		handleHintOwnerFocus(event: FocusEvent): void
		{
			if ((event.currentTarget as HTMLElement).matches(':focus-visible'))
			{
				showHint(this.getHintTarget());
			}
		},
		handleHintOwnerBlur(): void
		{
			hideHint(this.getHintTarget());
		},
		/** The room the sign of the hint takes beside the title, the gap before it included. */
		getHintWidth(): number
		{
			const sign = this.$refs.hintSign as HTMLElement | undefined;
			if (!sign)
			{
				return 0;
			}

			const content = sign.parentElement as HTMLElement;

			return sign.offsetWidth + (parseFloat(getComputedStyle(content).columnGap) || 0);
		},
		handleResizeStart(event: PointerEvent): void
		{
			event.preventDefault();

			const handle = event.currentTarget as HTMLElement;
			const startX = event.clientX;
			const startWidth = this.grid.getColumnWidth(this.column.id);
			const isRtl = document.dir === 'rtl';

			const handleMove = (moveEvent: PointerEvent): void => {
				const delta = moveEvent.clientX - startX;
				this.grid.setColumnWidth(this.column.id, startWidth + (isRtl ? -delta : delta));
			};

			const handleEnd = (): void => {
				this.isResizing = false;
				Event.unbind(handle, 'pointermove', handleMove);
				Event.unbind(handle, 'pointerup', handleEnd);
				Event.unbind(handle, 'pointercancel', handleEnd);
			};

			this.isResizing = true;
			handle.setPointerCapture(event.pointerId);
			Event.bind(handle, 'pointermove', handleMove);
			Event.bind(handle, 'pointerup', handleEnd);
			Event.bind(handle, 'pointercancel', handleEnd);
		},
		handleAutofit(): void
		{
			const table = (this.$el as HTMLElement).closest('table');
			if (!table)
			{
				return;
			}

			const selector = `[data-column-id="${CSS.escape(this.column.id)}"] [data-autofit]`;
			Dom.addClass(table, '--measuring');
			const contentWidths = [...table.querySelectorAll(selector)].map(
				(node: Element): number => (node as HTMLElement).offsetWidth,
			);
			Dom.removeClass(table, '--measuring');

			const style = getComputedStyle(this.$el as HTMLElement);
			const padding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
			const headerWidth = (contentWidths.shift() ?? 0) + HEADER_CONTROLS_WIDTH + this.getHintWidth();

			this.grid.setColumnWidth(
				this.column.id,
				fitColumnWidth([headerWidth, ...contentWidths], padding, ColumnWidth.Min),
			);
		},
	},
	template: `
		<th
			class="ui-data-grid-table__cell ui-data-grid-table__header-cell ui-data-grid-header-cell"
			:class="{
				'--pinned': isPinned,
				'--pinned-last': isLastPinned,
				'--numeric': isNumeric,
				'--with-tools': toolCount > 0,
				'--with-menu': grid.features.columnMenu,
				'--with-hint': hasHint,
				'--sorted': sortDirection !== null,
				'--menu-shown': isMenuShown,
				'--resizing': isResizing,
			}"
			:style="cellStyle"
			:aria-sort="ariaSort"
			:data-column-id="column.id"
			:data-testid="'ui-data-grid-header-' + column.id"
			scope="col"
			@pointerdown="handleDragStart"
		>
			<span
				v-if="isMovable"
				class="ui-data-grid-header-cell__drag"
				aria-hidden="true"
				:data-testid="'ui-data-grid-header-drag-' + column.id"
			>
				<BIcon :name="Outline.DRAG_S" :size="dragIconSize" color="var(--ui-color-accent-main-primary)"/>
			</span>
			<div class="ui-data-grid-header-cell__content">
				<button
					v-if="column.sortable"
					type="button"
					class="ui-data-grid-header-cell__sort"
					:aria-describedby="hasHint ? hintId : null"
					:data-testid="'ui-data-grid-header-sort-' + column.id"
					@click="sort()"
					@focus="handleHintOwnerFocus"
					@blur="handleHintOwnerBlur"
				>
					<Text2Xs
						v-overflow-hint
						accent
						wrap="truncate"
						className="ui-data-grid-header-cell__title"
						data-autofit
					>{{ column.title }}</Text2Xs>
					<span
						v-if="hasHint"
						ref="hintSign"
						v-hint="columnHint"
						class="ui-data-grid-header-cell__hint"
						aria-hidden="true"
						:data-testid="'ui-data-grid-header-hint-' + column.id"
						@click.stop
					>
						<BIcon :name="Outline.QUESTION" :size="16"/>
					</span>
					<BIcon :name="sortIcon" :size="16" class="ui-data-grid-header-cell__sort-icon"/>
				</button>
				<Text2Xs
					v-else
					v-overflow-hint
					accent
					wrap="truncate"
					className="ui-data-grid-header-cell__title"
					data-autofit
				>{{ column.title }}</Text2Xs>
				<button
					v-if="hasHint && !column.sortable"
					ref="hintSign"
					type="button"
					class="ui-data-grid-header-cell__hint"
					:aria-label="loc('UI_DATA_GRID_COLUMN_HINT', { '#COLUMN#': column.title })"
					:aria-describedby="hintId"
					:data-testid="'ui-data-grid-header-hint-' + column.id"
					@focus="handleHintOwnerFocus"
					@blur="handleHintOwnerBlur"
				>
					<span
						ref="hintIcon"
						v-hint="columnHint"
						class="ui-data-grid-header-cell__hint-icon"
						aria-hidden="true"
					>
						<BIcon :name="Outline.QUESTION" :size="16"/>
					</span>
				</button>
				<span v-if="hasHint" :id="hintId" hidden>{{ hintText }}</span>
				<span
					v-if="grid.features.columnMenu"
					ref="menuWrapper"
					v-hint="hint(loc('UI_DATA_GRID_COLUMN_ACTIONS', { '#COLUMN#': column.title }))"
					class="ui-data-grid-header-cell__menu ui-data-grid__icon-button"
					data-ui-tooltip=""
				>
					<UiButton
						ref="menuButton"
						:text="loc('UI_DATA_GRID_COLUMN_ACTIONS', { '#COLUMN#': column.title })"
						:leftIcon="Outline.MORE_M"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.PLAIN_NO_ACCENT"
						:dataset="{ testid: 'ui-data-grid-header-menu-' + column.id }"
						collapsed
						@click="isMenuShown = true"
					/>
				</span>
				<BMenu v-if="isMenuShown" :options="menuOptions" @close="handleMenuClose"/>
			</div>
			<div
				v-if="grid.features.resizable"
				class="ui-data-grid-header-cell__resizer"
				aria-hidden="true"
				:data-testid="'ui-data-grid-header-resizer-' + column.id"
				@pointerdown="handleResizeStart"
				@dblclick="handleAutofit"
			/>
		</th>
	`,
});
