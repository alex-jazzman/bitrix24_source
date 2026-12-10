import { defineComponent } from 'ui.vue3';

import { CallAvatar } from 'call.component.ui.avatar';
import { CallIcon } from 'call.component.ui.icon';

import { FollowUpMark } from './follow-up-mark';

const SILHOUETTE_ICON_SIZE = 24;

export const CallRowAvatar = defineComponent({
	name: 'CallSyncCallsRowAvatar',
	components: { CallAvatar, CallIcon, FollowUpMark },
	props: {
		testId: {
			type: String,
			required: true,
		},
		title: {
			type: String,
			required: true,
		},
		avatar: {
			type: String,
			default: null,
		},
		color: {
			type: String,
			default: null,
		},
		hasFollowUp: {
			type: Boolean,
			default: false,
		},
	},
	setup(): Object
	{
		return { SILHOUETTE_ICON_SIZE };
	},
	computed: {
		// Read off the row and not off the kind of the call: telephony and a record with empty call
		// data both come with neither a picture nor a colour, and both get the silhouette.
		hasOwnLook(): boolean
		{
			return this.avatar !== null || this.color !== null;
		},
		followUpTestId(): string
		{
			return `${this.testId}-follow-up`;
		},
	},
	// Hidden from the screen reader: the initials of CallAvatar are text and would be read ahead of
	// the title they abbreviate. The fact of the follow-up reaches the reader through the row.
	template: /* HTML */ `
		<CallAvatar
			v-if="hasOwnLook"
			class="call-sync-calls-row-avatar"
			:test-id="testId"
			:label="title"
			:image="avatar"
			:color="color"
			aria-hidden="true"
		>
			<template v-if="hasFollowUp" #corner>
				<FollowUpMark :test-id="followUpTestId"/>
			</template>
		</CallAvatar>
		<div v-else class="call-sync-calls-row-avatar --empty" :data-testid="testId" aria-hidden="true">
			<CallIcon icon="person" color="gray" :size="SILHOUETTE_ICON_SIZE"/>
			<div v-if="hasFollowUp" class="call-sync-calls-row-avatar__corner">
				<FollowUpMark :test-id="followUpTestId"/>
			</div>
		</div>
	`,
});
