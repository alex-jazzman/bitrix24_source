import { Reflection } from 'main.core';
import { defineComponent, type PropType } from 'ui.vue3';

import { resolveLabelColor } from 'mail.label.core';

import { type RowLabel } from '../../model/grid/types';

type LeftMenu = { selectLabel: (labelId: number) => void };

// @vue/component
export const LabelChip = defineComponent({
	name: 'MailMessageGridLabelChip',
	props: {
		label: {
			type: Object as PropType<RowLabel>,
			required: true,
		},
	},
	computed: {
		indicatorStyle(): Record<string, string>
		{
			return { backgroundColor: resolveLabelColor(this.label.color) };
		},
	},
	methods: {
		handleSelect(): void
		{
			const home = Reflection.namespace('BX.Mail.Home') as { LeftMenuNode?: LeftMenu };
			home.LeftMenuNode?.selectLabel(this.label.id);
		},
	},
	template: `
		<button
			type="button"
			class="mail-msg-list-label-chip"
			data-testid="mail-list-label-chip"
			:title="label.title"
			:aria-label="label.filterAria"
			@click.stop="handleSelect"
		>
			<span class="mail-label-color-indicator" :style="indicatorStyle" aria-hidden="true"></span>
			<span class="mail-msg-list-label-chip-text">{{ label.name }}</span>
		</button>
	`,
});
