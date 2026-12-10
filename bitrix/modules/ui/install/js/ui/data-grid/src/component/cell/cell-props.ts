import { type PropType } from 'ui.vue3';

import { type CellValue, type GridColumn, type RowId } from '../../model/grid/types';

/** The props every cell renderer takes, the same as the generic cell hands over. */
export const cellProps = {
	column: {
		type: Object as PropType<GridColumn>,
		required: true as const,
	},
	value: {
		type: [String, Number, Boolean, Array, Object] as PropType<CellValue>,
		default: null,
	},
	rowId: {
		type: [Number, String] as PropType<RowId>,
		required: true as const,
	},
	editable: {
		type: Boolean,
		default: false,
	},
	/** How many lines the cell may take. */
	lines: {
		type: Number,
		default: 1,
	},
};
