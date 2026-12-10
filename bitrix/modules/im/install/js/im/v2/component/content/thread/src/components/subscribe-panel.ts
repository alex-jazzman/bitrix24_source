import { defineComponent, markRaw, type Raw } from 'ui.vue3';

import { ButtonColor, ButtonSize, ChatButton } from 'im.v2.component.elements.button';
import { ActionByRole } from 'im.v2.const';
import { PermissionManager } from 'im.v2.lib.permission';
import { ChatService } from 'im.v2.provider.service.chat';

import '../css/subscribe-panel.css';

type ThreadSubscribePanelData = {
	chatService: Raw<ChatService> | null,
};

// @vue/component
export const ThreadSubscribePanel = defineComponent({
	name: 'ImThreadSubscribePanel',
	components: { ChatButton },
	props: {
		dialogId: {
			type: String,
			required: true,
		},
	},
	setup(): Object
	{
		return { ButtonColor, ButtonSize };
	},
	data(): ThreadSubscribePanelData
	{
		return {
			chatService: null,
		};
	},
	computed: {
		canWriteAfterJoin(): boolean
		{
			return PermissionManager.getInstance().canPerformActionByRole(ActionByRole.send, this.dialogId);
		},
		hintText(): string
		{
			if (this.canWriteAfterJoin)
			{
				return this.loc('IM_CONTENT_THREAD_SUBSCRIBE_PANEL_HINT');
			}

			return this.loc('IM_CONTENT_THREAD_SUBSCRIBE_PANEL_HINT_READ_ONLY');
		},
	},
	methods: {
		handleSubscribeClick(): void
		{
			this.getChatService().joinChat(this.dialogId);
		},
		getChatService(): ChatService
		{
			this.chatService = this.chatService ?? markRaw(new ChatService());

			return this.chatService;
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<div class="bx-im-content-thread-subscribe-panel__container" data-testid="im-thread-subscribe-panel">
			<div class="bx-im-content-thread-subscribe-panel__hint">{{ hintText }}</div>
			<ChatButton
				v-if="canWriteAfterJoin"
				:size="ButtonSize.L"
				:color="ButtonColor.Primary"
				:text="loc('IM_CONTENT_THREAD_SUBSCRIBE_PANEL_BUTTON')"
				:isRounded="true"
				data-testid="im-thread-subscribe-panel-btn"
				@click="handleSubscribeClick"
			/>
		</div>
	`,
});
