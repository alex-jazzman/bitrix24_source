import 'im.v2.css.classes';
import 'im.v2.css.icons';
import 'im.v2.css.tokens';
import { BaseEmptyState } from 'im.v2.component.content.elements';
import { Logger } from 'im.v2.lib.logger';
import { type ImModelChat } from 'im.v2.model';
import { ChatService } from 'im.v2.provider.service.chat';

import { WorkflowChatContent } from './content/workflow-content';

import '../css/workflow-chat.css';

// @vue/component
export const WorkflowChatOpener = {
	name: 'WorkflowChatOpener',
	components: { WorkflowChatContent, BaseEmptyState },
	props: {
		chatId: {
			type: Number,
			required: true,
		},
	},
	data(): Object
	{
		return {
			isLoaded: false,
		};
	},
	computed: {
		dialog(): ImModelChat
		{
			return this.$store.getters['chats/getByChatId'](this.chatId, true);
		},
		dialogId(): string
		{
			return this.dialog.dialogId;
		},
		isChatReady(): boolean
		{
			return this.dialogId !== '';
		},
		isEmptyStateVisible(): boolean
		{
			return this.isLoaded && !this.isChatReady;
		},
	},
	created(): Promise
	{
		return this.loadChat();
	},
	methods: {
		async loadChat(): Promise
		{
			try
			{
				await this.getChatService().loadChatByChatId(this.chatId);
			}
			catch (error)
			{
				Logger.error(`WorkflowChatOpener: chat ${this.chatId} was not loaded`, error);
			}

			this.isLoaded = true;
		},
		getChatService(): ChatService
		{
			this.chatService ??= new ChatService();

			return this.chatService;
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<div class="bx-im-messenger__scope bx-im-workflow-chat-opener__container --ui-context-content-light">
			<WorkflowChatContent v-if="isChatReady" :dialogId="dialogId" />
			<BaseEmptyState v-else-if="isEmptyStateVisible" :text="loc('IM_WORKFLOW_CHAT_NOT_LOADED_TITLE')" />
		</div>
	`,
};
