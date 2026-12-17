import { defineComponent } from 'ui.vue3';

import { type ImModelCallItem, type ImModelRecentItem } from 'im.v2.model';

import { ActiveCall } from 'call.widget.active-call';
import { SyncActiveCallsSlot, isSyncActiveCallsEnabled } from 'call.widget.sync-active-calls-slot';

import './css/active-call-list.css';

type CallClickPayload = {
	item: ImModelRecentItem;
	$event: MouseEvent;
};

// @vue/component
export const ActiveCallList = defineComponent({
	name: 'ActiveCallList',
	components: { ActiveCall, SyncActiveCallsSlot },
	props: {
		listIsScrolled: {
			type: Boolean,
			required: true,
		},
	},
	emits: ['onCallClick'],
	data(): { syncCallsCount: number }
	{
		return {
			syncCallsCount: 0,
		};
	},
	computed: {
		activeCalls(): ImModelCallItem[]
		{
			return this.$store.getters['recent/calls/get'].filter((activeCall: ImModelCallItem) => {
				const dialog = this.$store.getters['chats/get'](activeCall.dialogId, true);

				return Number(dialog.dialogId) !== 0;
			});
		},
		syncActiveCallsEnabled(): boolean
		{
			return isSyncActiveCallsEnabled();
		},
	},
	methods: {
		onCallClick({ item, $event }: CallClickPayload)
		{
			this.$emit('onCallClick', { item, $event } satisfies CallClickPayload);
		},
		onSyncCallsCountChange(count: number)
		{
			this.syncCallsCount = count;
		},
	},
	// The list of Sync stays full even while the messenger list shows avatars only: the drawer of a nested list
	// overlays this list without narrowing it, and the strip left of the drawer shows the avatars of the full rows.
	template: `
		<div
			v-if="syncActiveCallsEnabled"
			v-show="activeCalls.length > 0 || syncCallsCount > 0"
			class="bx-im-list-recent__calls_container"
			:class="{'--with-shadow': listIsScrolled}"
		>
			<ActiveCall
				v-for="activeCall in activeCalls"
				:key="activeCall.dialogId"
				:item="activeCall"
				@click="onCallClick"
			/>
			<SyncActiveCallsSlot mode="full" @countChange="onSyncCallsCountChange" />
		</div>
		<template v-else-if="activeCalls.length > 0">
			<div class="bx-im-list-recent__calls_container" :class="{'--with-shadow': listIsScrolled}">
				<ActiveCall
					v-for="activeCall in activeCalls"
					:key="activeCall.dialogId"
					:item="activeCall"
					@click="onCallClick"
				/>
			</div>
		</template>
	`,
});
