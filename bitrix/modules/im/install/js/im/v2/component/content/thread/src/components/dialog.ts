import { type Component, defineComponent } from 'ui.vue3';

import { ChatDialog } from 'im.v2.component.dialog.chat';
import { Analytics } from 'im.v2.lib.analytics';
import { type ImModelChat } from 'im.v2.model';

import { ThreadMessageList } from './message-list';

// @vue/component
export const ThreadDialog = defineComponent({
	name: 'ImThreadDialog',
	// dialog.chat ships no type declarations: TS infers its options structurally and the result
	// does not match Vue's Component, which breaks the inference of this component as a whole
	components: { ChatDialog: ChatDialog as unknown as Component, ThreadMessageList },
	props: {
		dialogId: {
			type: String,
			required: true,
		},
		postId: {
			type: Number,
			required: true,
		},
		contextId: {
			type: Number,
			default: 0,
		},
	},
	computed: {
		dialog(): ImModelChat
		{
			return this.$store.getters['chats/get'](this.dialogId, true);
		},
		dialogInited(): boolean
		{
			return this.dialog.inited;
		},
	},
	watch: {
		dialogInited(inited: boolean): void
		{
			if (inited)
			{
				void this.goToContextMessage();
			}
		},
	},
	mounted(): void
	{
		// The feed of a thread is on the screen: children mount before their parent, so this is the point
		// the open announced by a gesture is reported at. Both surfaces that show a thread - the panel
		// over the chat and the sidebar - mount this component once the replies are loaded.
		Analytics.getInstance().thread.onRepliesRendered(this.dialogId);

		if (this.dialogInited)
		{
			void this.goToContextMessage();
		}
	},
	methods: {
		async goToContextMessage(): Promise<void>
		{
			if (this.contextId === 0)
			{
				return;
			}

			await this.$nextTick();

			const dialog = this.$refs.dialog as { goToMessageContext: (messageId: number) => Promise<void> };
			await dialog.goToMessageContext(this.contextId);
		},
	},
	template: `
		<ChatDialog
			class="bx-im-content-thread-dialog"
			ref="dialog"
			:dialogId="dialogId"
			:saveScrollOnExit="false"
			:clearOnExit="true"
		>
			<template #message-list>
				<ThreadMessageList :dialogId="dialogId" :postId="postId" />
			</template>
		</ChatDialog>
	`,
});
