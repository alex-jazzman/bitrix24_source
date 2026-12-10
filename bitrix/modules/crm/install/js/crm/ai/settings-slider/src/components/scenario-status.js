import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { LabelSize, LabelStyle } from 'ui.system.label';

/*
	The markup of the DS label (ui.system.label Label.render()) with the BitrixGPT glyph in front of the value of a
	working status: UiLabel has no "icon + text" mode, its --icon-mode hides the value.
*/
// @vue/component
export const ScenarioStatus = {
	name: 'ScenarioStatus',
	components: {
		BIcon,
	},
	props: {
		isWorking: {
			type: Boolean,
			required: true,
		},
		text: {
			type: String,
			required: true,
		},
	},
	computed: {
		labelClassName(): string[]
		{
			return [
				'ui-system-label',
				`--size-${LabelSize.MD}`,
				`--style-${this.isWorking ? LabelStyle.TINTED_BITRIX_GPT : LabelStyle.TINTED_NO_ACCENT}`,
				'crm-ai-settings-slider__status',
			];
		},

		glyphName(): string
		{
			return Outline.BITRIX_GPT;
		},
	},
	// language=Vue
	template: `
		<div :class="labelClassName" :title="text">
			<div class="ui-system-label__inner">
				<BIcon
					v-if="isWorking"
					:name="glyphName"
					class="crm-ai-settings-slider__status-icon"
					aria-hidden="true"
				/>
				<div class="ui-system-label__value">{{ text }}</div>
			</div>
		</div>
	`,
};
