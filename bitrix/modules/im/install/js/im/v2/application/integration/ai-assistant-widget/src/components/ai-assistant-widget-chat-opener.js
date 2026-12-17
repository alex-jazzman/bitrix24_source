import { type BaseEvent } from 'main.core.events';

import 'im.v2.css.classes';

import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { InitManager } from 'im.v2.lib.init';

import { WidgetChatManager } from '../classes/widget-chat-manager';
import { CopilotWidgetLayout } from './copilot-widget/layout';
import { MartaWidgetChatContent } from './marta-widget/chat-content';

import './css/ai-assistant-chat-opener.css';

// @vue/component
export const AiAssistantWidgetChatOpener = {
	name: 'AiAssistantWidgetChatOpener',
	components: { CopilotWidgetLayout, MartaWidgetChatContent },
	props: {
		initialDialogId: {
			type: String,
			required: true,
		},
	},
	data(): { selectedDialogId: string, isCreatingChat: boolean }
	{
		return {
			selectedDialogId: '',
			isCreatingChat: false,
		};
	},
	computed: {
		isAirDesignEnabled(): boolean
		{
			return FeatureManager.isFeatureAvailable(Feature.isAirDesignEnabled);
		},
		isBitrixGptMode(): boolean
		{
			return WidgetChatManager.getInstance().isBitrixGptMode;
		},
	},
	created(): void
	{
		InitManager.init();
		this.manager = WidgetChatManager.getInstance();
		this.manager.subscribeNotifier();
		this.manager.subscribe(WidgetChatManager.events.onDialogIdChange, this.onManagerDialogIdChange);

		if (this.isBitrixGptMode)
		{
			void this.resolveInitialChat();
		}
		else
		{
			void this.manager.loadChat(this.initialDialogId);
		}
	},
	beforeUnmount()
	{
		this.manager.unsubscribeNotifier();
		this.manager.unsubscribe(WidgetChatManager.events.onDialogIdChange, this.onManagerDialogIdChange);
		this.manager.clearWidgetState();
	},
	methods: {
		onManagerDialogIdChange(event: BaseEvent): void
		{
			const { dialogId } = event.getData();
			this.selectedDialogId = dialogId ?? '';
		},
		async resolveInitialChat()
		{
			const dialogId = await WidgetChatManager.getInstance().resolveInitialChat(this.initialDialogId);
			if (dialogId)
			{
				this.selectedDialogId = dialogId;
			}
		},
		async onChangeDialogId(dialogId: string)
		{
			const openedDialogId = await WidgetChatManager.getInstance().selectAndOpenChat(dialogId, this.selectedDialogId);
			if (openedDialogId)
			{
				this.selectedDialogId = openedDialogId;
			}
		},
		onRecentVisibilityChange(isOpened: boolean)
		{
			if (!isOpened)
			{
				return;
			}

			WidgetChatManager.getInstance().setRecentDraftText(this.selectedDialogId);
		},
		async onCreateChat()
		{
			if (FeatureManager.isFeatureAvailable(Feature.isCopilotDraftChatAvailable))
			{
				const tempDialogId = WidgetChatManager.getInstance().startDraftChat();
				if (tempDialogId)
				{
					this.selectedDialogId = tempDialogId;
				}

				return;
			}

			this.isCreatingChat = true;
			try
			{
				const newDialogId = await WidgetChatManager.getInstance().createNewChat();
				if (newDialogId)
				{
					this.selectedDialogId = newDialogId;
				}
			}
			finally
			{
				this.isCreatingChat = false;
			}
		},
		selectSuggestion(text: string)
		{
			const manager = WidgetChatManager.getInstance();
			if (manager.hasActiveDraft())
			{
				void manager.sendFirstMessage(text);

				return;
			}

			manager.sendSuggestion(text);
		},
	},
	template: `
		<div
			class="bx-im-messenger__scope bx-im-ai-assistant-chat-opener__container"
			:class="{ '--air-design': isAirDesignEnabled }"
		>
			<CopilotWidgetLayout
				v-if="isBitrixGptMode"
				:dialogId="selectedDialogId"
				:isCreatingChat="isCreatingChat"
				@select="onChangeDialogId"
				@createChat="onCreateChat"
				@recentVisibilityChanged="onRecentVisibilityChange"
				@selectSuggestion="selectSuggestion"
			/>
			<MartaWidgetChatContent
				v-else
				:dialogId="initialDialogId"
				:withSidebar="false"
			/>
		</div>
	`,
};
