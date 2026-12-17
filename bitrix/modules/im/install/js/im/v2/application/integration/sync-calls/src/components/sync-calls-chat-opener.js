import 'im.v2.css.classes';
import 'im.v2.css.icons';

import { BaseChatContent } from 'im.v2.component.content.elements';
import { ChatTextarea } from 'im.v2.component.textarea';
import { ChatService } from 'im.v2.provider.service.chat';

// @vue/component
export const SyncCallsChatOpener = {
	name: 'SyncCallsChatOpener',
	components: { BaseChatContent, ChatTextarea },
	props: {
		dialogId: {
			type: String,
			required: true,
		},
		// a callback and not a rejection: only here is the dialog of the refused load still known
		onLoadRefused: {
			type: Function,
			required: true,
		},
	},
	watch: {
		// the application is kept between dialogs, so created() alone would load only the first one
		dialogId(): Promise
		{
			return this.openChat();
		},
	},
	created(): Promise
	{
		return this.openChat();
	},
	methods: {
		// returns the promise so that a failure of the refusal callback itself reaches the Vue error handler
		openChat(): Promise
		{
			// captured before the load: the prop may name another dialog by the time the load answers
			const dialogId = this.dialogId;

			const chat = this.$store.getters['chats/get'](dialogId, true);
			if (chat.inited)
			{
				return Promise.resolve();
			}

			// a load without messages leaves the message list waiting forever
			return this.getChatService()
				.loadChatWithMessages(dialogId)
				.catch((error: Error) => {
					this.onLoadRefused(dialogId, error);
				})
			;
		},
		getChatService(): ChatService
		{
			if (!this.chatService)
			{
				this.chatService = new ChatService();
			}

			return this.chatService;
		},
	},
	template: `
		<BaseChatContent
			class="bx-im-messenger__scope"
			data-testid="im-sync-calls-chat-opener"
			:dialogId="dialogId"
			:withSidebar="true"
		>
			<template #textarea>
				<ChatTextarea :dialogId="dialogId" :key="dialogId" :withAutoFocus="false" />
			</template>
		</BaseChatContent>
	`,
};
