import { Type } from 'main.core';
import 'ui.switcher';
import { defineComponent } from 'ui.vue3';

import { GRID_CONTEXT_KEY } from '../../../const/const';
import { saveCell } from '../../../feature/update-cell/update-cell';
import { vOverflowHint } from '../../../lib/overflow-hint/overflow-hint';
import { useGridStore } from '../../../model/grid/grid';
import { type GridContext, type SwitchValue } from '../../../model/grid/types';
import { cellProps } from '../cell-props';

import './switch-cell.css';

/** What the cell shows: the state of the switch, the label beside it and the caption. */
export type SwitchLook = {
	on: boolean,
	text: string,
	caption: string,
};

/**
 * The look of a value: a flag is a switch alone, an object adds its label and caption. A switch
 * turned off is a value too; anything else leaves the cell empty.
 */
export function getSwitchLook(value: SwitchValue | boolean | null): SwitchLook | null
{
	if (Type.isBoolean(value))
	{
		return { on: value, text: '', caption: '' };
	}

	if (!Type.isPlainObject(value))
	{
		return null;
	}

	return {
		on: value.on === true,
		text: Type.isString(value.text) ? value.text : '',
		caption: Type.isString(value.caption) ? value.caption : '',
	};
}

/**
 * A state shown by a switch: a label beside it with a quieter caption under it, or a caption under
 * the switch alone. The switch is the markup of the AIR switcher m without an instance of it. In a
 * column the user may edit it is a button: a click or Space turns it and saves the state, the label
 * and the caption stay. Otherwise it only shows the state: it lets the pointer through to the row and
 * is announced as a read-only switch named by the column.
 */
export const SwitchCell = defineComponent({
	name: 'UiDataGridSwitchCell',
	directives: {
		'overflow-hint': vOverflowHint,
	},
	inject: {
		context: { from: GRID_CONTEXT_KEY },
	},
	props: cellProps,
	setup()
	{
		return { grid: useGridStore() };
	},
	computed: {
		look(): SwitchLook | null
		{
			const value = this.value;

			return getSwitchLook(Type.isBoolean(value) || Type.isPlainObject(value) ? value as SwitchValue | boolean : null);
		},
		isSaving(): boolean
		{
			return this.grid.isSaving(this.rowId, this.column.id);
		},
	},
	methods: {
		/** The state goes the other way at once and is saved; a refused one comes back (feature/update-cell). */
		toggle(): void
		{
			if (!this.look || this.isSaving)
			{
				return;
			}

			const on = !this.look.on;
			const value = this.value;
			void saveCell(this.grid, (this.context as GridContext).dataSource, {
				rowId: this.rowId,
				columnId: this.column.id,
				value: on,
				optimistic: Type.isPlainObject(value) ? { ...(value as SwitchValue), on } : on,
			});
		},
	},
	// The switcher takes no part in the focus: it is no control here. data-switcher-init keeps
	// a page that turns every ui-switcher of it into a control away from it.
	template: `
		<div
			v-if="look"
			class="ui-data-grid-switch-cell"
			:class="{ '--stacked': !look.text && look.caption }"
		>
			<button
				v-if="editable"
				type="button"
				class="ui-data-grid-switch-cell__control --editable"
				role="switch"
				:aria-checked="String(look.on)"
				:aria-label="column.title"
				:aria-busy="isSaving ? 'true' : null"
				:data-testid="'ui-data-grid-switch-' + rowId + '-' + column.id"
				@click="toggle"
			>
				<span
					class="ui-switcher --air ui-switcher-size-md"
					:class="{ 'ui-switcher-off': !look.on }"
					data-switcher-init="y"
					aria-hidden="true"
				><span class="ui-switcher-cursor"/></span>
			</button>
			<span
				v-else
				class="ui-data-grid-switch-cell__control"
				role="switch"
				:aria-checked="String(look.on)"
				aria-readonly="true"
				:aria-label="column.title"
				:data-testid="'ui-data-grid-switch-' + rowId + '-' + column.id"
			>
				<span
					class="ui-switcher --air ui-switcher-size-md"
					:class="{ 'ui-switcher-off': !look.on }"
					data-switcher-init="y"
					aria-hidden="true"
				><span class="ui-switcher-cursor"/></span>
			</span>
			<div v-if="look.text" class="ui-data-grid-switch-cell__lines">
				<span
					v-overflow-hint
					class="ui-text --sm --truncate ui-data-grid-switch-cell__text"
				>{{ look.text }}</span>
				<span
					v-if="look.caption"
					v-overflow-hint
					class="ui-text --2xs --truncate ui-data-grid-switch-cell__caption"
				>{{ look.caption }}</span>
			</div>
			<span
				v-else-if="look.caption"
				v-overflow-hint
				class="ui-text --2xs --truncate ui-data-grid-switch-cell__caption"
			>{{ look.caption }}</span>
		</div>
	`,
});
