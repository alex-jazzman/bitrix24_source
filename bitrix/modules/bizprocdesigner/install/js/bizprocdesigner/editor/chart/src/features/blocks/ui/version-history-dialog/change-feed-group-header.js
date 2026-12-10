import { Chip, ChipDesign, ChipSize } from 'ui.system.chip.vue';
import { TextSm, TextXs } from 'ui.system.typography.vue';

// @vue/component
export const ChangeFeedGroupHeader = {
	name: 'BizprocdesignerChangeFeedGroupHeader',
	components: {
		Chip,
		TextSm,
		TextXs,
	},
	props: {
		/** @type GroupHeaderRow */
		row: {
			type: Object,
			required: true,
		},
	},
	setup(): Object
	{
		return {
			ChipDesign,
			ChipSize,
		};
	},
	template: `
		<li
			class="bizprocdesigner-change-history__group-header"
			data-testid="bizprocdesigner-editor-change-history-group"
		>
			<TextSm accent>{{ row.day }}</TextSm>
			<Chip
				v-if="row.authorTypeLabel"
				tabindex="-1"
				:text="row.authorTypeLabel"
				:size="ChipSize.Xs"
				:design="ChipDesign.OutlineNoAccent"
			/>
			<TextXs v-if="row.author" wrap="break-words">{{ row.author }}</TextXs>
			<TextXs v-if="row.aiInitiator" wrap="break-words">{{ row.aiInitiator }}</TextXs>
		</li>
	`,
};
