import { Loc, Type } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import {
	type CheckboxList,
	type CheckboxListCategory,
	type CheckboxListLang,
	type CheckboxListSection,
} from 'ui.dialogs.checkbox-list';
import { Outline } from 'ui.icon-set.api.core';
import 'ui.icon-set.outline';
import { BMenu } from 'ui.system.menu.vue';
import { AirButtonStyle, Button as UiButton, ButtonSize, ButtonState } from 'ui.vue3.components.button';
import { defineComponent } from 'ui.vue3';

import { GRID_CONTEXT_KEY, SortDirection } from '../../const/const';
import {
	collapseAllGroups,
	expandAllGroups,
	reverseGroups,
	setGrouping,
	setTree,
} from '../../feature/change-grouping/change-grouping';
import { vHint } from '../../lib/hint/v-hint';
import { useGridStore } from '../../model/grid/grid';
import { type GridColumn, type GridContext } from '../../model/grid/types';
import { releaseMenuFocus } from '../../lib/focus/release-focus';
import { hint } from '../../lib/hint/hint';
import { loadExtension, type CheckboxListExports } from '../../lib/load-extension/load-extension';
import { getButtonNode, type GridMenuItem, type GridMenuOptions } from '../../lib/menu-options/menu-options';
import { createPendingTracker, type PendingTracker } from '../../lib/pending/pending';

export const ColumnSettings = defineComponent({
	name: 'UiDataGridColumnSettings',
	components: {
		BMenu,
		UiButton,
	},
	directives: {
		hint: vHint,
	},
	inject: {
		context: { from: GRID_CONTEXT_KEY },
	},
	setup()
	{
		return {
			hint,
			grid: useGridStore(),
			dialog: {
				instance: null as CheckboxList | null,
				tracker: null as PendingTracker | null,
				isUnmounted: false,
				/** «Default» was pressed in the dialog: applied, it puts the whole grid back as the code has it. */
				isResetting: false,
			},
			AirButtonStyle,
			ButtonSize,
			ButtonState,
			Outline,
		};
	},
	data()
	{
		return {
			/** The dialog loads long enough to show it: the gear waits, as a button of the platform does. */
			isLoading: false,
			isMenuShown: false,
		};
	},
	computed: {
		/** The columns the rows can be grouped by, for a source that gives the groups. */
		groupableColumns(): GridColumn[]
		{
			if (!Type.isFunction((this.context as GridContext).dataSource.fetchGroups))
			{
				return [];
			}

			return this.grid.columns.filter((column: GridColumn): boolean => Boolean(column.groupable));
		},
		/** The gear opens a menu of the settings of the list when there is more to set than the columns. */
		hasMenu(): boolean
		{
			return this.groupableColumns.length > 0 || this.grid.features.tree;
		},
		buttonText(): string
		{
			return Loc.getMessage(this.hasMenu ? 'UI_DATA_GRID_GRID_SETTINGS' : 'UI_DATA_GRID_COLUMN_SETTINGS') ?? '';
		},
		menuOptions(): GridMenuOptions
		{
			const dataSource = (this.context as GridContext).dataSource;
			const grouped = this.grid.grouping?.columnId ?? null;
			const items: GridMenuItem[] = [{
				id: 'ui-data-grid-settings-columns',
				title: Loc.getMessage('UI_DATA_GRID_COLUMN_SETTINGS') ?? '',
				icon: Outline.SETTINGS_M,
				onClick: (): void => this.handleOpen(),
			}];
			if (this.groupableColumns.length > 0)
			{
				items.push(
					{
						id: 'ui-data-grid-settings-no-grouping',
						sectionCode: 'grouping',
						title: Loc.getMessage('UI_DATA_GRID_NO_GROUPING') ?? '',
						isSelected: grouped === null,
						onClick: (): void => {
							void setGrouping(this.grid, dataSource, null);
						},
					},
					...this.groupableColumns.map((column: GridColumn): GridMenuItem => ({
						id: `ui-data-grid-settings-group-${column.id}`,
						sectionCode: 'grouping',
						title: column.title,
						isSelected: grouped === column.id,
						onClick: (): void => {
							void setGrouping(this.grid, dataSource, { columnId: column.id, direction: SortDirection.Asc });
						},
					})),
				);
			}

			if (grouped !== null)
			{
				items.push(
					{
						id: 'ui-data-grid-settings-collapse-all',
						sectionCode: 'groups',
						title: Loc.getMessage('UI_DATA_GRID_COLLAPSE_ALL_GROUPS') ?? '',
						onClick: (): void => collapseAllGroups(this.grid),
					},
					{
						id: 'ui-data-grid-settings-expand-all',
						sectionCode: 'groups',
						title: Loc.getMessage('UI_DATA_GRID_EXPAND_ALL_GROUPS') ?? '',
						onClick: (): void => expandAllGroups(this.grid),
					},
					{
						id: 'ui-data-grid-settings-reverse-groups',
						sectionCode: 'groups',
						title: Loc.getMessage('UI_DATA_GRID_REVERSE_GROUPS') ?? '',
						onClick: (): void => {
							void reverseGroups(this.grid, dataSource);
						},
					},
				);
			}

			if (this.grid.features.tree)
			{
				items.push({
					id: 'ui-data-grid-settings-tree',
					sectionCode: 'tree',
					title: Loc.getMessage('UI_DATA_GRID_SHOW_TREE') ?? '',
					isSelected: this.grid.isTree,
					onClick: (): void => {
						void setTree(this.grid, dataSource, !this.grid.isTree);
					},
				});
			}

			return {
				bindElement: getButtonNode(this.$refs.button),
				items,
				sections: [
					{ code: 'grouping', title: Loc.getMessage('UI_DATA_GRID_GROUPING') ?? '' },
					{ code: 'groups' },
					{ code: 'tree' },
				],
			};
		},
	},
	created(): void
	{
		this.dialog.tracker = createPendingTracker((key: string, isShown: boolean): void => {
			this.isLoading = isShown;
		});
	},
	beforeUnmount(): void
	{
		this.dialog.isUnmounted = true;
		this.dialog.tracker?.stop();
		this.dialog.instance?.destroy();
	},
	methods: {
		/** The groups of the columns in their order, as the column settings of the old grid show them. */
		getSections(): CheckboxListSection[]
		{
			const sections: Map<string, CheckboxListSection> = new Map();
			for (const column of this.grid.columns)
			{
				if (column.section && !sections.has(column.section.id))
				{
					sections.set(column.section.id, { key: column.section.id, title: column.section.title, value: true });
				}
			}

			return [...sections.values()];
		},
		handleClick(): void
		{
			if (this.hasMenu)
			{
				this.isMenuShown = true;
			}
			else
			{
				this.handleOpen();
			}
		},
		handleMenuClose(): void
		{
			this.isMenuShown = false;
		},
		/** A click while the dialog loads starts no second load. */
		handleOpen(): void
		{
			this.dialog.tracker?.run('dialog', (): Promise<CheckboxListExports> => {
				return loadExtension<CheckboxListExports>('ui.dialogs.checkbox-list');
			})
				?.then(({ CheckboxList }): void => {
					if (!this.dialog.isUnmounted)
					{
						this.openDialog(CheckboxList);
					}
				})
				.catch((): void => {});
		},
		openDialog(CheckboxList: CheckboxListExports['CheckboxList']): void
		{
			this.dialog.instance?.destroy();
			this.dialog.isResetting = false;
			const sections = this.getSections();
			this.dialog.instance = new CheckboxList({
				columnCount: 3,
				// The dialog falls back to its own phrases for the keys that are not passed.
				lang: {
					title: Loc.getMessage('UI_DATA_GRID_COLUMN_SETTINGS_TITLE') ?? '',
				} as CheckboxListLang,
				sections: sections.length > 0 ? sections : undefined,
				categories: sections.map((section: CheckboxListSection): CheckboxListCategory => ({
					title: section.title,
					sectionKey: section.key,
					key: section.key,
				})),
				options: this.grid.columns.map((column: GridColumn) => ({
					id: column.id,
					title: column.title,
					value: this.grid.visibleColumns.includes(column),
					defaultValue: !column.hidden || this.grid.lockedColumnIds.includes(column.id),
					locked: this.grid.lockedColumnIds.includes(column.id),
					categoryKey: column.section?.id ?? '',
				})),
				events: {
					onDefault: (): void => {
						this.dialog.isResetting = true;
					},
					onApply: (event: BaseEvent): void => {
						const shown: string[] = event.getData().fields ?? [];
						if (this.dialog.isResetting)
						{
							// The order, the widths, the wrapping, the sort and the page size go back at once; the
							// columns shown are the ones of the dialog, set after its default.
							void (this.context as GridContext).resetSettings();
						}

						this.grid.setHiddenColumnIds(
							this.grid.columns
								.map((column: GridColumn): string => column.id)
								.filter((id: string): boolean => !shown.includes(id)),
						);
					},
				},
				params: {
					useSearch: true,
					useSectioning: sections.length > 0,
					closeAfterApply: true,
					showBackToDefaultSettings: true,
					destroyPopupAfterClose: true,
				},
			});
			// The dialog closes its popup or destroys it, depending on its settings: either reaches here.
			const release = (): void => {
				releaseMenuFocus(this.$refs.wrapper as HTMLElement | undefined);
			};
			this.dialog.instance.getPopup().subscribe('onClose', release);
			this.dialog.instance.getPopup().subscribe('onDestroy', release);
			this.dialog.instance.show();
		},
	},
	template: `
		<th class="ui-data-grid-table__cell ui-data-grid-table__header-cell --service --actions" scope="col">
			<span
				v-if="grid.features.columnSettings"
				ref="wrapper"
				v-hint="hint(buttonText)"
				class="ui-data-grid-column-settings ui-data-grid__icon-button"
				data-ui-tooltip=""
				:aria-busy="isLoading || null"
			>
				<UiButton
					ref="button"
					:text="buttonText"
					:leftIcon="Outline.SETTINGS_M"
					:size="ButtonSize.SMALL"
					:style="AirButtonStyle.PLAIN_NO_ACCENT"
					:state="isLoading ? ButtonState.WAITING : null"
					:dataset="{ testid: 'ui-data-grid-column-settings' }"
					collapsed
					@click="handleClick"
				/>
				<BMenu v-if="isMenuShown" :options="menuOptions" @close="handleMenuClose"/>
			</span>
		</th>
	`,
});
