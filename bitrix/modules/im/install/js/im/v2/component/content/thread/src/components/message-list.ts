import { type Component, defineComponent } from 'ui.vue3';

import {
	AuthorGroup,
	CollectionManager,
	MessageComponents,
	MessageList,
} from 'im.v2.component.message-list';
import { MessageComponentManager } from 'im.v2.lib.message-component';
import { type ImModelChat, type ImModelMessage } from 'im.v2.model';

import '../css/message-list.css';

// @vue/component
export const ThreadMessageList = defineComponent({
	name: 'ImThreadMessageList',
	// message-list ships no type declarations: TS infers its options structurally and the result
	// does not match Vue's Component, which breaks the inference of this component as a whole
	components: { MessageList, AuthorGroup, ...MessageComponents } as unknown as Record<string, Component>,
	props: {
		dialogId: {
			type: String,
			required: true,
		},
		postId: {
			type: Number,
			required: true,
		},
	},
	computed: {
		dialog(): ImModelChat
		{
			return this.$store.getters['chats/get'](this.dialogId, true);
		},
		// the root message belongs to the parent chat, so it is only rendered once the thread
		// history is fully loaded - otherwise it would sit above a gap of unloaded replies
		showRootMessage(): boolean
		{
			return this.dialog.inited && !this.dialog.hasPrevPage;
		},
		rootMessage(): ImModelMessage
		{
			return this.$store.getters['messages/getById'](this.postId);
		},
		rootAuthorGroup(): Object | null
		{
			if (!this.dialog.inited)
			{
				return null;
			}

			return new CollectionManager(this.dialogId).formatAuthorGroup(this.rootMessage);
		},
	},
	methods: {
		getMessageComponentName(message: ImModelMessage): string
		{
			return new MessageComponentManager(message).getName();
		},
	},
	template: `
		<MessageList :dialogId="dialogId" ref="messageList">
			<template v-if="showRootMessage" #before-messages>
				<div class="bx-im-content-thread-message-list__root" data-testid="im-thread-root-message">
					<AuthorGroup :item="rootAuthorGroup" :contextDialogId="dialogId" :withAvatarMenu="false">
						<template #message>
							<component
								:is="getMessageComponentName(rootMessage)"
								:item="rootMessage"
								:dialogId="dialogId"
								:key="rootMessage.id"
							/>
						</template>
					</AuthorGroup>
				</div>
			</template>
		</MessageList>
	`,
});
