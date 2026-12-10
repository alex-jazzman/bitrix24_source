import { Type } from 'main.core';
import { Chip, ChipDesign, ChipSize } from 'ui.system.chip.vue';
import { defineComponent } from 'ui.vue3';

import { vOverflowHint } from '../../../lib/overflow-hint/overflow-hint';
import { type ProgressValue } from '../../../model/grid/types';
import { cellProps } from '../cell-props';

const DESIGN_BY_STYLE: { [style: string]: string } = {
	default: ChipDesign.Tinted,
	success: ChipDesign.OutlineSuccess,
	warning: ChipDesign.TintedWarning,
	alert: ChipDesign.TintedAlert,
};

/**
 * A share done as a percent chip, the way the product lists show progress, or as items done
 * out of all when the value counts them. The round progress of the design system is a pie
 * diagram too large for a row.
 */
export const ProgressCell = defineComponent({
	name: 'UiDataGridProgressCell',
	components: {
		Chip,
	},
	directives: {
		'overflow-hint': vOverflowHint,
	},
	props: cellProps,
	setup()
	{
		return {
			ChipSize,
		};
	},
	computed: {
		progress(): ProgressValue | null
		{
			if (Type.isNumber(this.value))
			{
				return { value: this.value as number };
			}

			return Type.isPlainObject(this.value) ? this.value as ProgressValue : null;
		},
		percent(): number
		{
			return Math.min(100, Math.max(0, Math.round(this.progress?.value ?? 0)));
		},
		text(): string
		{
			const { done, total } = this.progress ?? {};

			return Type.isNumber(done) && Type.isNumber(total) ? `${done}/${total}` : `${this.percent}%`;
		},
		design(): string
		{
			return DESIGN_BY_STYLE[this.progress?.style ?? 'default'] ?? ChipDesign.Tinted;
		},
	},
	template: `
		<Chip
			v-if="progress"
			v-overflow-hint
			:text="text"
			:design="design"
			:size="ChipSize.Xs"
			:data-testid="'ui-data-grid-progress-' + rowId"
			rounded
		/>
	`,
});
