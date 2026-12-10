import { Loc } from 'main.core';
import { Outline } from 'ui.icon-set.api.core';
import 'ui.icon-set.outline';
import { BMenu, MenuItemDesign } from 'ui.system.menu.vue';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import { defineComponent, type PropType } from 'ui.vue3';

import { vHint } from '../../lib/hint/v-hint';
import { getButtonNode, type GridMenuItem, type GridMenuOptions } from '../../lib/menu-options/menu-options';
import { GRID_CONTEXT_KEY } from '../../const/const';
import { startAdding } from '../../feature/add-row/add-row';
import { useGridStore } from '../../model/grid/grid';
import { type GridContext, type GridRow, type RowAction } from '../../model/grid/types';
import { releaseMenuFocus } from '../../lib/focus/release-focus';
import { hint } from '../../lib/hint/hint';

import './row-menu.css';

/**
 * The menu of a row. The button is a component of its own weight, so a row out of the cursor
 * and the focus shows the same markup without it and takes the button on hover.
 */
export const RowMenu = defineComponent({
	name: 'UiDataGridRowMenu',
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
	props: {
		row: {
			type: Object as PropType<GridRow>,
			required: true,
		},
		active: {
			type: Boolean,
			default: false,
		},
	},
	setup()
	{
		return {
			grid: useGridStore(),
			hint,
			AirButtonStyle,
			ButtonSize,
			Outline,
		};
	},
	data()
	{
		return {
			isMenuShown: false,
			/** Taken when the menu opens: the button is mounted anew with every hover of the row. */
			menuAnchor: null as HTMLElement | null,
			/** The button was asked for by a click on the markup that stands in for it. */
			isButtonForced: false,
		};
	},
	computed: {
		actions(): RowAction[]
		{
			return (this.context as GridContext).rowActions(this.row);
		},
		/** A row of a tree takes a nested row from its menu, when the grid creates rows. */
		canAddChild(): boolean
		{
			return this.grid.isTree && (this.context as GridContext).quickAdd !== null;
		},
		menuOptions(): GridMenuOptions
		{
			const items = this.actions.map((action: RowAction): GridMenuItem => ({
				id: `ui-data-grid-row-action-${action.id}`,
				title: action.title,
				icon: action.icon,
				design: action.isDangerous ? MenuItemDesign.Alert : MenuItemDesign.Default,
				onClick: (): void => action.onClick(this.row),
			}));
			if (this.canAddChild)
			{
				items.unshift({
					id: 'ui-data-grid-row-action-add-child',
					title: Loc.getMessage('UI_DATA_GRID_ADD_CHILD') ?? '',
					icon: Outline.PLUS_M,
					design: MenuItemDesign.Default,
					onClick: (): void => {
						void startAdding(this.grid, (this.context as GridContext).dataSource, { parentId: this.row.id });
					},
				});
			}

			return {
				bindElement: this.menuAnchor as HTMLElement,
				items,
			};
		},
	},
	methods: {
		/**
		 * A click on the markup standing in for the button, of a row the cursor came to during a scroll,
		 * or one that began on it and ended on the button that replaced it, reaches the wrapper only:
		 * the menu opens from the real button all the same.
		 */
		handleWrapperClick(): void
		{
			if (this.isMenuShown)
			{
				return;
			}

			this.isButtonForced = true;
			void this.$nextTick((): void => {
				this.openMenu();
			});
		},
		openMenu(): void
		{
			this.menuAnchor = getButtonNode(this.$refs.button);
			this.isMenuShown = true;
		},
		handleMenuClose(): void
		{
			this.isMenuShown = false;
			this.isButtonForced = false;
			this.menuAnchor = null;
			releaseMenuFocus(this.$refs.wrapper as HTMLElement | undefined);
		},
	},
	template: `
		<span
			v-if="actions.length > 0 || canAddChild"
			ref="wrapper"
			v-hint="hint(loc('UI_DATA_GRID_ROW_ACTIONS'))"
			class="ui-data-grid-row-menu ui-data-grid__icon-button"
			data-ui-tooltip=""
			@click="handleWrapperClick"
		>
			<UiButton
				v-if="active || isMenuShown || isButtonForced"
				ref="button"
				:text="loc('UI_DATA_GRID_ROW_ACTIONS')"
				:leftIcon="Outline.MORE_M"
				:size="ButtonSize.SMALL"
				:style="AirButtonStyle.PLAIN_NO_ACCENT"
				:dataset="{ testid: 'ui-data-grid-row-menu-' + row.id }"
				collapsed
				@click="openMenu"
			/>
			<span
				v-else
				class="ui-btn --air ui-btn-sm --style-plain-no-accent ui-btn-no-caps ui-btn-collapsed --with-icon"
				aria-hidden="true"
				:data-testid="'ui-data-grid-row-menu-' + row.id"
			><span class="ui-icon-set --more-m"/></span>
			<BMenu v-if="isMenuShown" :options="menuOptions" @close="handleMenuClose"/>
		</span>
	`,
});
