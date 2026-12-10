import { defineComponent } from 'ui.vue3';

import { CallIcon } from 'call.component.ui.icon';

// The mock draws the sign at 13.3 px, and CallIcon takes only the sizes of CallIconSizes.
const ICON_SIZE = 14;

// One mark for both branches of the avatar; only the place it is put into differs. Its rules live in
// css/call-row.css next to the rest of the avatar of the row.
export const FollowUpMark = defineComponent({
	name: 'CallSyncCallsRowAvatarFollowUpMark',
	components: { CallIcon },
	props: {
		testId: {
			type: String,
			required: true,
		},
	},
	setup(): Object
	{
		return { ICON_SIZE };
	},
	template: /* HTML */ `
		<div class="call-sync-calls-row-avatar__follow-up" :data-testid="testId">
			<CallIcon icon="copilot" color="white" :size="ICON_SIZE"/>
		</div>
	`,
});
