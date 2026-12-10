import { BCircle, BLine } from 'ui.system.skeleton.vue';
import { defineComponent } from 'ui.vue3';

const AVATAR_SIZE = 48;
const LINE_HEIGHT = 10;

// @vue/component
export const MessageSkeleton = defineComponent({
	name: 'MessageSkeleton',
	components: { BCircle, BLine },
	setup(): { AVATAR_SIZE: number, LINE_HEIGHT: number }
	{
		return { AVATAR_SIZE, LINE_HEIGHT };
	},
	template: `
		<div class="bx-im-search-results-message-skeleton" data-testid="im-search-results-message-skeleton">
			<BCircle class="bx-im-search-results-message-skeleton__avatar" :size="AVATAR_SIZE"/>
			<div class="bx-im-search-results-message-skeleton__lines">
				<div class="bx-im-search-results-message-skeleton__line --author">
					<BLine :height="LINE_HEIGHT"/>
				</div>
				<div class="bx-im-search-results-message-skeleton__line --chat">
					<BLine :height="LINE_HEIGHT"/>
				</div>
				<div class="bx-im-search-results-message-skeleton__line --snippet">
					<BLine :height="LINE_HEIGHT"/>
				</div>
			</div>
		</div>
	`,
});
