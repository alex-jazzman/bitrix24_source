import { defineComponent, type PropType } from 'ui.vue3';

import { type RowLabel } from '../../model/grid/types';
import { LabelChip } from './label-chip';

const VISIBLE_LABEL_COUNT = 2;

// @vue/component
export const LabelChips = defineComponent({
	name: 'MailMessageGridLabelChips',
	components: { LabelChip },
	props: {
		labels: {
			type: Array as PropType<RowLabel[]>,
			required: true,
		},
		rowId: {
			type: String,
			required: true,
		},
	},
	data(): { expanded: boolean }
	{
		return { expanded: false };
	},
	computed: {
		visibleLabels(): RowLabel[]
		{
			return this.labels.slice(0, VISIBLE_LABEL_COUNT);
		},
		hiddenLabels(): RowLabel[]
		{
			return this.labels.slice(VISIBLE_LABEL_COUNT);
		},
		hiddenNames(): string
		{
			return this.hiddenLabels.map((label: RowLabel): string => label.name).join(', ');
		},
		hiddenPanelId(): string
		{
			return `mail-list-label-hidden-${this.rowId}`;
		},
	},
	watch: {
		labels(): void
		{
			this.expanded = false;
		},
	},
	template: `
		<span class="mail-msg-list-labels" data-testid="mail-list-labels">
			<LabelChip v-for="label in visibleLabels" :key="label.id" :label="label"/>
			<span v-if="hiddenLabels.length > 0" class="mail-msg-list-label-overflow">
				<button
					type="button"
					class="mail-msg-list-label-more"
					data-testid="mail-list-label-more"
					:aria-label="hiddenNames"
					:aria-controls="hiddenPanelId"
					:aria-expanded="String(expanded)"
					@click.stop="expanded = !expanded"
				>+{{ hiddenLabels.length }}</button>
				<span
					:id="hiddenPanelId"
					class="mail-msg-list-label-hidden"
					data-testid="mail-list-label-hidden"
					:hidden="!expanded"
				>
					<LabelChip v-for="label in hiddenLabels" :key="label.id" :label="label"/>
				</span>
			</span>
		</span>
	`,
});
