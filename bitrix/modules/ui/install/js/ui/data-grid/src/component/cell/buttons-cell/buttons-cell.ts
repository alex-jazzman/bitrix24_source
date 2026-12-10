import { Loc, Type } from 'main.core';
import 'ui.icon-set.outline';
import { BMenu } from 'ui.system.menu.vue';
import { defineComponent } from 'ui.vue3';

import { GRID_CONTEXT_KEY } from '../../../const/const';
import { releaseMenuFocus } from '../../../lib/focus/release-focus';
import { hint } from '../../../lib/hint/hint';
import { vHint } from '../../../lib/hint/v-hint';
import { type GridMenuItem, type GridMenuOptions } from '../../../lib/menu-options/menu-options';
import { useGridStore } from '../../../model/grid/grid';
import { type ButtonValue, type GridContext } from '../../../model/grid/types';
import { cellProps } from '../cell-props';
import { pressCellButton } from '../cell-host';

import './buttons-cell.css';

/** The buttons a cell shows; the rest go to the menu of «•••». */
const SHOWN_BUTTONS = 2;

/** The markup of an AIR button s: a cell shows static ones, as a row renders tens of them. */
const BUTTON_CLASS = 'ui-btn --air ui-btn-no-caps ui-btn-sm';

export type ButtonLayout = {
	shown: ButtonValue[],
	rest: ButtonValue[],
};

const isButton = (button: unknown): button is ButtonValue => {
	return Type.isPlainObject(button) && Type.isStringFilled((button as { text?: unknown }).text);
};

/** The buttons of a value: a button has a text to be pressed by. */
export function getButtons(value: unknown): ButtonValue[]
{
	return Type.isArray(value) ? value.filter((button: unknown): button is ButtonValue => isButton(button)) : [];
}

/** Two buttons stand in the cell; with more of them the cell shows the first two and «•••» for the rest. */
export function getButtonLayout(buttons: ButtonValue[]): ButtonLayout
{
	if (buttons.length <= SHOWN_BUTTONS)
	{
		return { shown: buttons, rest: [] };
	}

	return { shown: buttons.slice(0, SHOWN_BUTTONS), rest: buttons.slice(SHOWN_BUTTONS) };
}

/** Every button is outlined, as the quick action a column shows at all times, unless it asks to be filled. */
export function getButtonStyleClass(button: ButtonValue): string
{
	return button.style === 'filled' ? '--style-filled' : '--style-outline';
}

/** The id the host of the grid tells a button by: its own, or its place in the cell. */
export function getButtonId(button: ButtonValue, index: number): string
{
	return button.id ?? String(index);
}

/**
 * AIR buttons s in a row, the ones beyond two in the menu of «•••». A button with a url is a link
 * that opens in the slider, as the links of the grid do; one without tells the host of the grid
 * (DataGridEvent.CellButton). The cell itself changes nothing.
 */
export const ButtonsCell = defineComponent({
	name: 'UiDataGridButtonsCell',
	components: {
		BMenu,
	},
	directives: {
		hint: vHint,
	},
	inject: {
		context: { from: GRID_CONTEXT_KEY },
	},
	props: cellProps,
	setup()
	{
		return {
			grid: useGridStore(),
			hint,
			BUTTON_CLASS,
		};
	},
	data(): { menuOptions: GridMenuOptions | null }
	{
		return {
			menuOptions: null,
		};
	},
	computed: {
		layout(): ButtonLayout
		{
			return getButtonLayout(getButtons(this.value));
		},
		moreTitle(): string
		{
			return Loc.getMessage('UI_DATA_GRID_BUTTONS_MORE') ?? '';
		},
	},
	methods: {
		buttonClass(button: ButtonValue): string
		{
			return `${BUTTON_CLASS} ${getButtonStyleClass(button)}`;
		},
		press(button: ButtonValue, index: number, anchor: HTMLElement, event: MouseEvent | null): void
		{
			pressCellButton(this.context as GridContext, this.grid, {
				rowId: this.rowId,
				column: this.column,
				button,
				buttonId: getButtonId(button, index),
				anchor,
				event,
			});
		},
		handleClick(event: MouseEvent, button: ButtonValue, index: number): void
		{
			this.press(button, index, event.currentTarget as HTMLElement, event);
		},
		/**
		 * The menu is made on the click: a row out of the cursor has no use for it. A click on «•••»
		 * of an open menu closes it on the way, by the autohide of the menu.
		 */
		openMenu(event: MouseEvent): void
		{
			if (this.menuOptions)
			{
				return;
			}

			const anchor = event.currentTarget as HTMLElement;
			const offset = this.layout.shown.length;
			this.menuOptions = {
				bindElement: anchor,
				items: this.layout.rest.map((button: ButtonValue, index: number): GridMenuItem => ({
					id: `ui-data-grid-buttons-menu-${this.rowId}-${this.column.id}-${offset + index}`,
					title: button.text,
					onClick: (): void => this.press(button, offset + index, anchor, null),
				})),
			};
		},
		handleMenuClose(): void
		{
			this.menuOptions = null;
			releaseMenuFocus(this.$refs.more as HTMLElement | undefined);
		},
	},
	// The state of «•••» is static markup: the menu writes it on the button when it opens and gives
	// back the closed one when it closes.
	template: `
		<div
			v-if="layout.shown.length > 0"
			class="ui-data-grid-buttons-cell ui-data-grid__icon-button"
			:data-testid="'ui-data-grid-buttons-' + rowId + '-' + column.id"
		>
			<component
				:is="button.url ? 'a' : 'button'"
				v-for="(button, index) in layout.shown"
				:key="index"
				:type="button.url ? null : 'button'"
				:href="button.url || null"
				:class="buttonClass(button)"
				:data-testid="'ui-data-grid-buttons-item-' + rowId + '-' + column.id + '-' + index"
				@click="handleClick($event, button, index)"
			><span class="ui-btn-text"><span class="ui-btn-text-inner">{{ button.text }}</span></span></component>
			<BMenu v-if="menuOptions" :options="menuOptions" @close="handleMenuClose"/>
			<button
				v-if="layout.rest.length > 0"
				ref="more"
				v-hint="hint(moreTitle)"
				type="button"
				:class="BUTTON_CLASS"
				class="--style-outline ui-btn-collapsed --with-icon"
				:aria-label="moreTitle || null"
				aria-haspopup="menu"
				aria-expanded="false"
				data-ui-tooltip=""
				:data-testid="'ui-data-grid-buttons-more-' + rowId + '-' + column.id"
				@click="openMenu"
			><span class="ui-icon-set --more-m"/></button>
		</div>
	`,
});
