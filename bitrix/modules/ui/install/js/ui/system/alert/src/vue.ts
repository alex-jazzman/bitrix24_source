import { Text2Xs } from 'ui.system.typography.vue';
import { BIcon, Outline } from 'ui.icon-set.api.vue';

import { AlertDesign } from './alert-design';
import { toCssUrl } from './css-url';

export const Alert = {
	// The public component name predates the rule; consumers and devtools rely on it.
	// eslint-disable-next-line @bitrix24/vue/multi-word-component-names
	name: 'Alert',
	components: {
		Text2Xs,
		BIcon,
	},
	props: {
		design: {
			type: String,
			required: false,
			default: AlertDesign.tinted,
			validator: (value: string): boolean => (Object.values(AlertDesign) as string[]).includes(value),
		},
		hasCloseButton: {
			type: Boolean,
			required: false,
			default: false,
		},
		leftImage: {
			type: String,
			required: false,
			default: null,
		},
	},
	emits: ['closeButtonClick'],
	computed: {
		closeIcon(): string
		{
			return Outline.CROSS_S;
		},
		closeButtonLabel(this: any): string
		{
			return this.$Bitrix.Loc.getMessage('UI_SYSTEM_ALERT_CLOSE_BUTTON_LABEL_ARIA');
		},
		rootClasses(this: any): Array<string | Record<string, boolean>>
		{
			return [
				'ui-system-alert',
				'ui-system-alert__scope',
				`--${this.design}`,
				{
					'--has-close-button': this.hasCloseButton,
					'--has-left-image': Boolean(this.leftImage),
				},
			];
		},
		leftImageStyle(this: any): Record<string, string>
		{
			if (!this.leftImage)
			{
				return {};
			}

			return {
				'--ui-alert-left-image': toCssUrl(this.leftImage),
			};
		},
	},
	methods: {
		handleCloseClick(this: any): void
		{
			this.$emit('closeButtonClick');
		},
	},
	template: `
		<div :class="rootClasses" :style="leftImageStyle">
			<div class="ui-system-alert-inner">
				<div class="ui-system-alert__left-image"></div>
				<div class="ui-system-alert__content">
					<Text2Xs>
						<slot></slot>
					</Text2Xs>
				</div>
			</div>
			<button
				v-if="hasCloseButton"
				type="button"
				class="ui-system-alert__close-button --ui-hoverable"
				:aria-label="closeButtonLabel"
				:title="closeButtonLabel"
				@click="handleCloseClick"
			>
				<BIcon :name="closeIcon" :size="24" />
			</button>
		</div>
	`,
};
