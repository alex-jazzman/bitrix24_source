import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import { Illustration as UiIllustration, IllustrationName } from 'ui.system.illustration.vue';
import { HeadlineXs, TextXs } from 'ui.system.typography.vue';

import './css/scheduled-error-state.css';

const ILLUSTRATION_SIZE = 120;

// @vue/component
export const ScheduledErrorState = {
	name: 'ScheduledErrorState',
	components: { HeadlineXs, TextXs, UiButton, UiIllustration },
	emits: ['retry'],
	setup(): Object
	{
		return { AirButtonStyle, ButtonSize, ILLUSTRATION_SIZE, IllustrationName };
	},
	methods:
	{
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<div
			class="bx-im-sidebar-scheduled-error-state__container"
			role="alert"
			data-testid="im-sidebar-scheduled-error"
		>
			<UiIllustration :name="IllustrationName.CONNECTION_ERROR" :size="ILLUSTRATION_SIZE" />
			<div class="bx-im-sidebar-scheduled-error-state__text">
				<HeadlineXs align="center">
					{{ loc('IM_SIDEBAR_SCHEDULED_DETAIL_ERROR_TITLE') }}
				</HeadlineXs>
				<TextXs align="center" className="bx-im-sidebar-scheduled-error-state__description">
					{{ loc('IM_SIDEBAR_SCHEDULED_DETAIL_ERROR_TEXT') }}
				</TextXs>
			</div>
			<div data-testid="im-sidebar-scheduled-retry-btn">
				<UiButton
					:text="loc('IM_SIDEBAR_SCHEDULED_DETAIL_ERROR_RETRY')"
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.OUTLINE"
					@click="$emit('retry')"
				/>
			</div>
		</div>
	`,
};
