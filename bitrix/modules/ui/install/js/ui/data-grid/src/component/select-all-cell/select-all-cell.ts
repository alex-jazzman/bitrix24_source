import { Checkbox, CheckboxSize } from 'ui.system.checkbox.vue';
import { defineComponent } from 'ui.vue3';

import { useGridStore } from '../../model/grid/grid';

export const SelectAllCell = defineComponent({
	name: 'UiDataGridSelectAllCell',
	components: {
		Checkbox,
	},
	setup()
	{
		return {
			grid: useGridStore(),
			CheckboxSize,
		};
	},
	template: `
		<th class="ui-data-grid-table__cell ui-data-grid-table__header-cell --service --checkbox" scope="col">
			<Checkbox
				:modelValue="grid.isPageSelected"
				:indeterminate="grid.isPagePartiallySelected"
				:disabled="grid.selectableRows.length === 0"
				:size="CheckboxSize.Md"
				:aria-label="loc('UI_DATA_GRID_SELECT_PAGE')"
				data-testid="ui-data-grid-select-page"
				@update:modelValue="grid.setPageSelected($event)"
			/>
		</th>
	`,
});
