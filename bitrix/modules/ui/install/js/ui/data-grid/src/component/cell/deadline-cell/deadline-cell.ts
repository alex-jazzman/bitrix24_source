import { Type } from 'main.core';
import { Outline } from 'ui.icon-set.api.core';
import 'ui.icon-set.outline';
import { Chip, ChipDesign, ChipSize } from 'ui.system.chip.vue';
import { defineComponent } from 'ui.vue3';

import { formatDueDate } from '../../../lib/date-format/date-format';
import { vOverflowHint } from '../../../lib/overflow-hint/overflow-hint';
import { type DeadlineSize, type DeadlineState, type DeadlineStyle, type DeadlineValue } from '../../../model/grid/types';
import { cellProps } from '../cell-props';

const DESIGN_BY_STATE: { [state in DeadlineState]: string } = {
	overdue: ChipDesign.TintedAlert,
	today: ChipDesign.TintedWarning,
	soon: ChipDesign.OutlineAccent,
	none: ChipDesign.OutlineNoAccent,
	done: ChipDesign.OutlineNoAccent,
};

const DESIGN_BY_STYLE: { [style in DeadlineStyle]: string } = {
	tinted: ChipDesign.Tinted,
	tintedSuccess: ChipDesign.TintedSuccess,
	tintedWarning: ChipDesign.TintedWarning,
	tintedAlert: ChipDesign.TintedAlert,
	tintedNoAccent: ChipDesign.TintedNoAccent,
};

const SIZES: { [size in DeadlineSize]: string } = {
	xs: ChipSize.Xs,
	s: ChipSize.Sm,
};

/**
 * A due date as a chip coloured by how close it is: overdue, today, soon, later. A met
 * deadline stays neutral and carries a check. The days next to today go by their names,
 * and the time is shown when the date has one. A source that draws the deadline in its own
 * list, as the tasks do, gives the text and the colour of its chip: then the check is its own.
 */
export const DeadlineCell = defineComponent({
	name: 'UiDataGridDeadlineCell',
	components: {
		Chip,
	},
	directives: {
		'overflow-hint': vOverflowHint,
	},
	props: cellProps,
	computed: {
		deadline(): DeadlineValue | null
		{
			return Type.isPlainObject(this.value) ? this.value as DeadlineValue : null;
		},
		sourceDesign(): string | null
		{
			const style = this.deadline?.style;

			return style ? (DESIGN_BY_STYLE[style] ?? null) : null;
		},
		text(): string
		{
			const text = this.deadline?.text;
			if (Type.isStringFilled(text))
			{
				return text;
			}

			const seconds = this.deadline?.value;
			if (!Type.isNumber(seconds))
			{
				return '';
			}

			// A date-only deadline arrives as midnight of the server zone; the time is shown on request only.
			return formatDueDate(seconds, this.deadline?.withTime ?? this.column.view === 'datetime');
		},
		design(): string
		{
			return this.sourceDesign ?? DESIGN_BY_STATE[this.deadline?.state ?? 'none'] ?? ChipDesign.OutlineNoAccent;
		},
		icon(): string | null
		{
			return this.sourceDesign === null && this.deadline?.state === 'done' ? Outline.CHECK_M : null;
		},
		size(): string
		{
			return SIZES[this.deadline?.size ?? 'xs'] ?? ChipSize.Xs;
		},
	},
	template: `
		<Chip
			v-if="text"
			v-overflow-hint
			:text="text"
			:design="design"
			:icon="icon"
			:size="size"
			:data-testid="'ui-data-grid-deadline-' + rowId"
			:data-state="deadline.state"
			rounded
		/>
	`,
});
