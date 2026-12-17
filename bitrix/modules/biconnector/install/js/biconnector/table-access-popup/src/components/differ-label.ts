import { LabelSize, LabelStyle } from 'ui.system.label';
import { Label as UiLabel } from 'ui.system.label.vue';
import { vBTooltip } from 'ui.system.tooltip.vue';
import type { BitrixVueComponentProps } from 'ui.vue3';

/**
 * The label of a card whose values differ between the roles: the card heading tells it in two words, the tooltip
 * explains what Apply does with them. The text is the name of the label, so a reader gets it with the focus.
 */
export const DifferLabel: BitrixVueComponentProps = {
	name: 'BIConnectorTableAccessDifferLabel',
	components: { UiLabel },
	directives: {
		bTooltip: vBTooltip,
	},
	props: {
		id: {
			type: String,
			default: null,
		},
		text: {
			type: String,
			required: true,
		},
	},
	setup(): Object
	{
		return { LabelSize, LabelStyle };
	},
	mounted(): void
	{
		// The label repeats its value in a native title: the tooltip of the design system tells more and stays alone.
		this.$el.querySelector('.ui-system-label')?.removeAttribute('title');
	},
	// language=Vue
	template: `
		<span
			:id="id"
			v-b-tooltip="{ content: text, maxWidth: 320 }"
			class="biconnector-table-access__differ"
			role="img"
			tabindex="0"
			:aria-label="text"
		>
			<UiLabel
				:value="$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_DIFFER_LABEL')"
				:size="LabelSize.SM"
				:style="LabelStyle.TINTED_WARNING"
				aria-hidden="true"
			/>
		</span>
	`,
};
