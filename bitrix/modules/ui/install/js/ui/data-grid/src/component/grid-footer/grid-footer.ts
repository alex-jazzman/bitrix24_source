import { Loc } from 'main.core';
import { CounterStyle } from 'ui.cnt';
import { Outline } from 'ui.icon-set.api.core';
import { BIcon } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { BMenu } from 'ui.system.menu.vue';
import { TextXs } from 'ui.system.typography.vue';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import { defineComponent, markRaw } from 'ui.vue3';

import { vButtonAria } from '../../lib/button-aria/v-button-aria';
import { getGroupImageSource, renderGroupImage } from '../../lib/group-image/group-image';
import { getGroupTitle } from '../../lib/group-key/group-key';
import { vHint } from '../../lib/hint/v-hint';
import { getButtonNode, type GridMenuItem, type GridMenuOptions } from '../../lib/menu-options/menu-options';
import { formatCount } from '../../lib/number-format/number-format';
import { getRowRange } from '../../lib/page-range/page-range';
import { getPageSides, type PageSides } from '../../lib/page-slots/page-slots';
import { GRID_CONTEXT_KEY, GRID_VIEW_KEY, PaginationMode } from '../../const/const';
import { openGroup, setGroupsCollapsedInWave } from '../../feature/change-grouping/change-grouping';
import { changePageSize, goToPage } from '../../feature/change-query/change-query';
import { useGridStore } from '../../model/grid/grid';
import { type GridColumn, type GridContext, type GridGroup, type GridView } from '../../model/grid/types';
import { hint } from '../../lib/hint/hint';

import './grid-footer.css';

/** The list of the groups shows about ten of them and scrolls the rest, px: an item of a menu is 37 high. */
const GROUP_LIST_MAX_HEIGHT = 390;

/**
 * One strip under the grid: the rows shown, the page size, and the pages with the steps. The pages are plain
 * numbers in the primary blue around the current one, which is a field: a number typed in it and Enter take the
 * list to that page, so the middle and the end are one step away. Thousands of pages show the first, the
 * neighbours of the current and the last; each side keeps the room of the most it may hold, so the field stands
 * still while paging. A feed has no pages to choose and keeps only the rows in sight; a single page keeps no steps.
 * The page size leaves aria-expanded to its menu: it marks the trigger while open and restores it on close.
 */
export const GridFooter = defineComponent({
	name: 'UiDataGridFooter',
	components: {
		BIcon,
		BMenu,
		TextXs,
		UiButton,
	},
	directives: {
		buttonAria: vButtonAria,
		hint: vHint,
	},
	inject: {
		context: { from: GRID_CONTEXT_KEY },
		view: { from: GRID_VIEW_KEY, default: null },
	},
	setup()
	{
		return {
			hint,
			grid: useGridStore(),
			AirButtonStyle,
			ButtonSize,
			Outline,
			/** What stops the wave of the groups under way. */
			wave: { stop: null as (() => void) | null },
		};
	},
	data()
	{
		return {
			isPageSizeMenuShown: false,
			/** Taken when a menu opens: a switch of the paging mode mounts its button anew. */
			menuAnchor: null as HTMLElement | null,
			/** The list of the groups, taken as it opens: its items hold the pictures of the groups as nodes. */
			groupListOptions: null as GridMenuOptions | null,
			/** Where the wave under way takes the groups, collapsed or not; null while none goes. */
			waveCollapsed: null as boolean | null,
		};
	},
	computed: {
		isPaged(): boolean
		{
			return this.grid.paginationMode === PaginationMode.Pages;
		},
		/** The rows come by groups, each with its own «Show more»: the list has no pages. */
		isGrouped(): boolean
		{
			return this.grid.grouping !== null;
		},
		hasPages(): boolean
		{
			return this.isPaged && !this.isGrouped && this.grid.pageCount > 1;
		},
		/** «Show more» makes the rows a run of pages. */
		firstPage(): number
		{
			return this.isPaged ? this.grid.page : this.grid.visiblePage;
		},
		lastPage(): number
		{
			return this.isPaged ? this.grid.lastLoadedPage : this.grid.visiblePage;
		},
		rangeText(): string
		{
			if (this.isGrouped)
			{
				return this.groupedText;
			}

			const range = getRowRange(this.firstPage, this.lastPage, this.grid.pageSize, this.grid.totalCount);
			if (range === null)
			{
				return '';
			}

			return Loc.getMessage('UI_DATA_GRID_RANGE', {
				'#FROM#': formatCount(range.from),
				'#TO#': formatCount(range.to),
				'#TOTAL#': formatCount(this.grid.totalCount),
			}) ?? '';
		},
		/** The rows of all the groups and the groups loaded, more of which may come. */
		groupedText(): string
		{
			const total = Loc.getMessage('UI_DATA_GRID_GROUPED_TOTAL', { '#COUNT#': formatCount(this.grid.totalCount) }) ?? '';
			const count = this.grid.groups.length;
			const groups = Loc.getMessagePlural('UI_DATA_GRID_GROUP_COUNT', count, {
				'#COUNT#': this.grid.hasMoreGroups ? `${formatCount(count)}+` : formatCount(count),
			}) ?? '';

			return `${total} · ${groups}`;
		},
		/** The rows shown open the list of the groups once some are loaded. */
		hasGroupList(): boolean
		{
			return this.isGrouped && this.grid.groups.length > 0;
		},
		/** «Collapse all» while a group loaded is open; while a wave goes, what it takes the groups to. */
		collapsesAll(): boolean
		{
			if (this.waveCollapsed !== null)
			{
				return !this.waveCollapsed;
			}

			return this.grid.groups.some((group: GridGroup): boolean => !this.grid.collapsedGroupKeys.includes(group.key));
		},
		pageText(): string
		{
			return this.firstPage === this.lastPage ? String(this.firstPage) : `${this.firstPage}–${this.lastPage}`;
		},
		/** Grouped, the size is the portion of rows a group loads at a time, not a page. */
		pageSizeLabel(): string
		{
			const code = this.isGrouped ? 'UI_DATA_GRID_GROUP_PAGE_SIZE' : 'UI_DATA_GRID_PAGE_SIZE';

			return Loc.getMessage(code, { '#COUNT#': String(this.grid.pageSize) }) ?? '';
		},
		/** The field holds a run of pages after «show more»: its name says the run, not one page. */
		pageFieldLabel(): string
		{
			if (this.firstPage === this.lastPage)
			{
				return this.pageLabel(this.firstPage);
			}

			return Loc.getMessage('UI_DATA_GRID_PAGES_OF', {
				'#FROM#': String(this.firstPage),
				'#TO#': String(this.lastPage),
				'#COUNT#': String(this.grid.pageCount),
			}) ?? '';
		},
		pageFieldChars(): number
		{
			return Math.max(String(this.grid.pageCount).length, this.pageText.length);
		},
		/** The pages on each side of the current run; the run itself is the field. */
		pageSides(): PageSides
		{
			return getPageSides(this.firstPage, this.lastPage, this.grid.pageCount);
		},
		/** A slot is as wide as the last page: the numbers of a side do not move as they change. */
		pageSideStyle(): Record<string, number>
		{
			return {
				'--ui-data-grid-footer-side-slots': this.pageSides.room,
				'--ui-data-grid-footer-page-chars': String(this.grid.pageCount).length,
			};
		},
		pageSizeGridMenuOptions(): GridMenuOptions
		{
			return {
				bindElement: this.menuAnchor as HTMLElement,
				items: this.grid.pageSizes.map((size: number): GridMenuItem => ({
					id: `ui-data-grid-page-size-${size}`,
					title: String(size),
					isSelected: size === this.grid.pageSize,
					onClick: (): void => {
						void changePageSize(this.grid, (this.context as GridContext).dataSource, size);
					},
				})),
			};
		},
	},
	watch: {
		// A wave goes over the groups it started with: other groups or another grouping stop it.
		'grid.structureVersion': 'stopWave',
		'grid.grouping': 'stopWave',
	},
	beforeUnmount(): void
	{
		this.stopWave();
	},
	methods: {
		/** The groups loaded, by their names, counts and pictures: a pick opens the group and takes the list to it. */
		openGroupList(): void
		{
			const column = this.grid.columns.find((item: GridColumn): boolean => item.id === this.grid.grouping?.columnId);
			const emptyTitle = column?.emptyGroupTitle ?? Loc.getMessage('UI_DATA_GRID_EMPTY_GROUP') ?? '';
			this.groupListOptions = {
				bindElement: getButtonNode(this.$refs.groupListButton),
				maxHeight: GROUP_LIST_MAX_HEIGHT,
				items: this.grid.groups.map((group: GridGroup): GridMenuItem => {
					const source = getGroupImageSource(group.value);

					return {
						id: `ui-data-grid-group-toc-${group.key}`,
						title: getGroupTitle(group.value, emptyTitle, column?.type),
						counter: {
							value: group.count,
							useAirDesign: true,
							style: CounterStyle.TINTED_NO_ACCENT,
							maxValue: Number.MAX_SAFE_INTEGER,
						},
						svg: source === null ? undefined : markRaw(renderGroupImage(source, 'ui-data-grid-footer__group-image')),
						onClick: (): void => {
							this.stopWave();
							openGroup(this.grid, (this.context as GridContext).dataSource, group.key);
						},
					};
				}),
			};
		},
		/**
		 * The groups go the other way, as a wave down from the group of the first row seen; a press again turns it.
		 * Without the motion the groups change at once.
		 */
		toggleAllGroups(): void
		{
			const collapsed = this.collapsesAll;
			this.stopWave();
			this.waveCollapsed = collapsed;
			const stop = setGroupsCollapsedInWave(this.grid, {
				collapsed,
				fromGroupKey: (this.view as GridView | null)?.getSeenGroupKey() ?? null,
				animated: !matchMedia('(prefers-reduced-motion: reduce)').matches,
				onEnd: (): void => {
					this.wave.stop = null;
					this.waveCollapsed = null;
				},
			});
			// A wave without the motion has ended already.
			this.wave.stop = this.waveCollapsed === null ? null : stop;
		},
		stopWave(): void
		{
			this.wave.stop?.();
			this.wave.stop = null;
			this.waveCollapsed = null;
		},
		openPageSizeMenu(): void
		{
			this.menuAnchor = getButtonNode(this.$refs.pageSizeButton);
			this.isPageSizeMenuShown = true;
		},
		handlePage(page: number): void
		{
			void goToPage(this.grid, (this.context as GridContext).dataSource, page);
		},
		pageLabel(page: number | string): string
		{
			return Loc.getMessage('UI_DATA_GRID_PAGE_OF', {
				'#PAGE#': String(page),
				'#COUNT#': String(this.grid.pageCount),
			}) ?? '';
		},
		/** A number out of the pages goes to the nearest of them; anything else leaves the page as it is. */
		handlePageField(event: KeyboardEvent): void
		{
			const field = event.target as HTMLInputElement;
			if (event.key === 'Escape')
			{
				field.value = this.pageText;
				field.blur();

				return;
			}

			if (event.key !== 'Enter')
			{
				return;
			}

			const page = Number.parseInt(field.value, 10);
			if (Number.isNaN(page))
			{
				field.value = this.pageText;

				return;
			}

			const target = Math.min(Math.max(page, 1), this.grid.pageCount);
			field.value = String(target);
			if (target !== this.firstPage || this.firstPage !== this.lastPage)
			{
				this.handlePage(target);
			}
		},
		/** A number typed and left without Enter goes: the field shows the current page again. */
		resetPageField(event: FocusEvent): void
		{
			const field = event.target as HTMLInputElement;
			field.value = this.pageText;
		},
	},
	template: `
		<div
			class="ui-data-grid-footer"
			:class="['--density-' + grid.density, { '--paged': hasPages }]"
			data-testid="ui-data-grid-footer"
		>
			<div class="ui-data-grid-footer__part --range">
				<span
					v-if="hasGroupList"
					v-button-aria="{ 'aria-haspopup': 'menu' }"
					class="ui-data-grid-footer__control --groups"
				>
					<UiButton
						ref="groupListButton"
						:text="rangeText"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.PLAIN_NO_ACCENT"
						:dataset="{ testid: 'ui-data-grid-range' }"
						dropdown
						@click="openGroupList"
					/>
				</span>
				<TextXs
					v-else
					class="ui-data-grid-footer__range"
					data-testid="ui-data-grid-range"
					:aria-live="isPaged ? 'polite' : null"
				>{{ rangeText }}</TextXs>
			</div>
			<div v-if="isPaged || isGrouped" class="ui-data-grid-footer__part --page-size">
				<TextXs class="ui-data-grid-footer__label --page-size">
					{{ loc(isGrouped ? 'UI_DATA_GRID_GROUP_PAGE_SIZE_LABEL' : 'UI_DATA_GRID_PAGE_SIZE_LABEL') }}
				</TextXs>
				<span
					v-button-aria="{
						'aria-label': pageSizeLabel,
						'aria-haspopup': 'menu',
					}"
					class="ui-data-grid-footer__control"
				>
					<UiButton
						ref="pageSizeButton"
						:text="String(grid.pageSize)"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.PLAIN_NO_ACCENT"
						:dataset="{ testid: 'ui-data-grid-page-size' }"
						dropdown
						@click="openPageSizeMenu"
					/>
				</span>
			</div>
			<nav
				v-if="hasPages"
				class="ui-data-grid-footer__pages"
				:aria-label="loc('UI_DATA_GRID_PAGINATION')"
			>
				<button
					v-hint="hint(loc('UI_DATA_GRID_PREV_PAGE'))"
					type="button"
					class="ui-data-grid-footer__step"
					data-ui-tooltip=""
					data-testid="ui-data-grid-prev-page"
					:aria-label="loc('UI_DATA_GRID_PREV_PAGE')"
					:disabled="grid.page === 1"
					@click="handlePage(grid.page - 1)"
				>
					<BIcon :name="Outline.CHEVRON_LEFT_L" :size="20" color="currentColor"/>
				</button>
				<template v-for="side in ['before', 'after']" :key="side">
					<span
						class="ui-data-grid-footer__side"
						:class="'--' + side"
						:style="pageSideStyle"
					>
						<template
							v-for="(pageSlot, index) in pageSides[side]"
							:key="pageSlot === null ? 'gap-' + index : pageSlot"
						>
							<TextXs
								v-if="pageSlot === null"
								class="ui-data-grid-footer__gap"
								aria-hidden="true"
							>…</TextXs>
							<button
								v-else
								type="button"
								class="ui-data-grid-footer__page-number"
								:aria-label="pageLabel(pageSlot)"
								:data-testid="'ui-data-grid-page-' + pageSlot"
								@click="handlePage(pageSlot)"
							>{{ pageSlot }}</button>
						</template>
					</span>
					<input
						v-if="side === 'before'"
						class="ui-data-grid-footer__page-field"
						type="text"
						inputmode="numeric"
						autocomplete="off"
						:value="pageText"
						:style="{ '--ui-data-grid-footer-field-chars': pageFieldChars }"
						:aria-label="pageFieldLabel"
						data-testid="ui-data-grid-page"
						@focus="$event.target.select()"
						@keydown="handlePageField"
						@blur="resetPageField"
					>
				</template>
				<button
					v-hint="hint(loc('UI_DATA_GRID_NEXT_PAGE'))"
					type="button"
					class="ui-data-grid-footer__step"
					data-ui-tooltip=""
					data-testid="ui-data-grid-next-page"
					:aria-label="loc('UI_DATA_GRID_NEXT_PAGE')"
					:disabled="!grid.hasMorePages"
					@click="handlePage(grid.lastLoadedPage + 1)"
				>
					<BIcon :name="Outline.CHEVRON_RIGHT_L" :size="20" color="currentColor"/>
				</button>
			</nav>
			<span v-if="hasGroupList" class="ui-data-grid-footer__control">
				<UiButton
					:text="loc(collapsesAll ? 'UI_DATA_GRID_COLLAPSE_ALL' : 'UI_DATA_GRID_EXPAND_ALL')"
					:size="ButtonSize.SMALL"
					:style="AirButtonStyle.PLAIN_NO_ACCENT"
					:dataset="{ testid: 'ui-data-grid-toggle-groups' }"
					@click="toggleAllGroups"
				/>
			</span>
			<BMenu
				v-if="isPageSizeMenuShown"
				:options="pageSizeGridMenuOptions"
				@close="isPageSizeMenuShown = false"
			/>
			<BMenu
				v-if="groupListOptions"
				:options="groupListOptions"
				@close="groupListOptions = null"
			/>
		</div>
	`,
});
