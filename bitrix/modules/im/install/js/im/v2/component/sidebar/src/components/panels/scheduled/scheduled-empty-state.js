import { Illustration as UiIllustration, IllustrationName } from 'ui.system.illustration.vue';
import { HeadlineXs, TextXs } from 'ui.system.typography.vue';

import './css/scheduled-empty-state.css';

const ILLUSTRATION_SIZE = 120;

// @vue/component
export const ScheduledEmptyState = {
	name: 'ScheduledEmptyState',
	components: { HeadlineXs, TextXs, UiIllustration },
	setup(): Object
	{
		return { ILLUSTRATION_SIZE, IllustrationName };
	},
	methods:
	{
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<div class="bx-im-sidebar-scheduled-empty-state__container" data-testid="im-sidebar-scheduled-empty">
			<UiIllustration :name="IllustrationName.EMAIL_SCHEDULED" :size="ILLUSTRATION_SIZE" />
			<div class="bx-im-sidebar-scheduled-empty-state__text">
				<HeadlineXs align="center">
					{{ loc('IM_SIDEBAR_SCHEDULED_DETAIL_EMPTY_TITLE') }}
				</HeadlineXs>
				<TextXs align="center" className="bx-im-sidebar-scheduled-empty-state__description">
					{{ loc('IM_SIDEBAR_SCHEDULED_DETAIL_EMPTY_TEXT') }}
				</TextXs>
			</div>
		</div>
	`,
};
