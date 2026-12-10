import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { TextSm } from 'ui.system.typography.vue';

/*
	The yellow block of the slider: the subscription banner above the rows and the reason of a row above its fields.
	It has the look of the warning tone of the hub banner (crm.settings-hub CrmHubBanner), which has no place for a
	button, so the block is our own on the same tokens.
*/
// @vue/component
export const WarningBanner = {
	name: 'WarningBanner',
	components: {
		BIcon,
		TextSm,
	},
	emits: ['action'],
	props: {
		text: {
			type: String,
			required: true,
		},
		textId: {
			type: String,
			required: true,
		},
		actionText: {
			type: String,
			default: '',
		},
		primary: {
			type: Boolean,
			default: false,
		},
	},
	computed: {
		iconName(): string
		{
			return Outline.ALERT_ACCENT;
		},

		actionClassName(): string[]
		{
			return [
				'ui-btn ui-btn-md ui-btn-no-caps --air',
				this.primary ? '--style-filled-bitrix-gpt' : '--style-outline',
				'crm-ai-settings-slider__warning-action',
			];
		},
	},
	// language=Vue
	template: `
		<div class="crm-ai-settings-slider__warning">
			<BIcon :name="iconName" class="crm-ai-settings-slider__warning-icon" aria-hidden="true"/>
			<TextSm :id="textId" tag="div" class="crm-ai-settings-slider__warning-text">{{ text }}</TextSm>
			<button
				v-if="actionText"
				type="button"
				:class="actionClassName"
				@click="$emit('action', $event)"
			>
				<span class="ui-btn-text">{{ actionText }}</span>
			</button>
		</div>
	`,
};
