import { Text, Type } from 'main.core';
import { sendData } from 'ui.analytics';
import { PageContext } from 'ui.page-context';

import { Core } from 'im.v2.application.core';
import { ChatType } from 'im.v2.const';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { type ImModelCopilotMcpAuth } from 'im.v2.model';

import {
	AnalyticsCategory,
	AnalyticsEvent,
	AnalyticsSection,
	AnalyticsStatus,
	AnalyticsTool,
	CopilotChatType,
	AnalyticsType,
} from '../const';
import { getCategoryByChatType } from '../helpers/get-category-by-chat-type';
import { getChatType } from '../helpers/get-chat-type';
import { getCopilotContext } from '../helpers/get-copilot-context';
import { getFolderSection } from '../helpers/get-folder-section';
import { getLayoutName } from '../helpers/get-layout-name';
import { getUserType } from '../helpers/get-user-type';

const CopilotEntryPoint = Object.freeze({
	create_menu: 'create_menu',
	role_picker: 'role_picker',
});

export class Copilot
{
	#isBitrixGptV2Available = FeatureManager.isFeatureAvailable(Feature.isBitrixGptV2Available);
	#shownSuggestsMessageIds: Set<number> = new Set();
	#shownRegenerateMessageIds: Set<number | string> = new Set();

	onCreateChat(dialogId: string): void
	{
		if (!Type.isStringFilled(dialogId))
		{
			return;
		}

		const currentLayout = getLayoutName(Core.getStore().getters['application/getLayout'].name);

		this.#sendCreateChatData({
			dialogId,
			context: `${currentLayout}_tab`,
		});
	}

	onCreateChatFromWidget(dialogId: string): void
	{
		if (!Type.isStringFilled(dialogId))
		{
			return;
		}

		this.#sendCreateChatData({
			dialogId,
			context: AnalyticsSection.miniChat,
		});
	}

	onCreateDefaultChatInRecent(): void
	{
		this.#sendDataForCopilotCreation({ c_sub_section: CopilotEntryPoint.create_menu });
	}

	onSelectRoleInRecent(): void
	{
		this.#sendDataForCopilotCreation({ c_sub_section: CopilotEntryPoint.role_picker });
	}

	onOpenChat(dialogId: string): void
	{
		const dialog = Core.getStore().getters['chats/get'](dialogId);
		const copilotChatType = dialog.userCounter <= 2 ? CopilotChatType.private : CopilotChatType.multiuser;
		const currentLayout = getLayoutName(Core.getStore().getters['application/getLayout'].name);

		sendData({
			event: AnalyticsEvent.openChat,
			tool: AnalyticsTool.ai,
			category: AnalyticsCategory.chatOperations,
			c_section: `${currentLayout}_tab`,
			type: AnalyticsType.ai,
			p3: copilotChatType,
			p5: `chatId_${dialog.chatId}`,
		});
	}

	onOpenTab({ isAvailable = true } = {}): void
	{
		const payload = {
			event: AnalyticsEvent.openTab,
			tool: AnalyticsTool.ai,
			category: AnalyticsCategory.chatOperations,
			c_section: AnalyticsSection.copilotTab,
			status: isAvailable ? AnalyticsStatus.success : AnalyticsStatus.errorTurnedOff,
		};

		sendData(payload);
	}

	onUseAudioInput(dialogId: string): void
	{
		const dialog = Core.getStore().getters['chats/get'](dialogId);
		const isCopilot = dialog.type === ChatType.copilot;
		if (!isCopilot)
		{
			return;
		}

		const currentLayout = getLayoutName(Core.getStore().getters['application/getLayout'].name);
		const role = Core.getStore().getters['copilot/chats/getRole'](dialogId);
		const aiModel = Core.getStore().getters['copilot/chats/getAIModel'](dialogId);
		const aiModelName = aiModel.name ?? aiModel;
		const copilotChatType = dialog.userCounter <= 2 ? CopilotChatType.private : CopilotChatType.multiuser;

		const params = {
			event: AnalyticsEvent.audioUse,
			tool: AnalyticsTool.ai,
			category: AnalyticsCategory.chatOperations,
			c_section: `${currentLayout}_tab`,
			p3: copilotChatType,
			p4: `role_${Text.toCamelCase(role.code)}`,
			p5: `chatId_${dialog.chatId}`,
		};

		if (!this.#isBitrixGptV2Available)
		{
			params.p2 = `provider_${aiModelName}`;
		}

		sendData(params);
	}

	onToggleReasoning(dialogId: string): void
	{
		const isReasoningEnabled = Core.getStore().getters['copilot/chats/isReasoningEnabled'](dialogId);
		const event = isReasoningEnabled ? AnalyticsEvent.modeOn : AnalyticsEvent.modeOff;

		const chat = Core.getStore().getters['chats/get'](dialogId);
		const currentLayout = getLayoutName(Core.getStore().getters['application/getLayout'].name);
		const role = Core.getStore().getters['copilot/chats/getRole'](dialogId);
		const aiModel = Core.getStore().getters['copilot/chats/getAIModel'](dialogId);
		const aiModelName = aiModel.name ?? aiModel;

		const params = {
			event,
			tool: AnalyticsTool.im,
			category: AnalyticsCategory.copilot,
			type: AnalyticsType.think,
			c_section: `${currentLayout}_tab`,
			p1: getChatType(chat),
			p4: `role_${Text.toCamelCase(role.code)}`,
			p5: `chatId_${chat.chatId}`,
		};

		if (!this.#isBitrixGptV2Available)
		{
			params.p2 = `provider_${aiModelName}`;
		}

		sendData(params);
	}

	onShowSuggestedPrompts(dialogId: string, messageId: number, suggestsCount: number): void
	{
		if (!this.#isBitrixGptV2Available)
		{
			return;
		}

		if (this.#shownSuggestsMessageIds.has(messageId))
		{
			return;
		}
		this.#shownSuggestsMessageIds.add(messageId);

		const chat = Core.getStore().getters['chats/get'](dialogId);
		const params = {
			event: AnalyticsEvent.suggestsShow,
			tool: AnalyticsTool.ai,
			category: AnalyticsCategory.chatOperations,
			p4: getCopilotContext(dialogId, suggestsCount),
			p5: `chatId_${chat.chatId}`,
			...this.#getModuleSection(),
		};

		sendData(params);
	}

	onClickSuggestedPrompt(dialogId: string, suggestsCount: number): void
	{
		if (!this.#isBitrixGptV2Available)
		{
			return;
		}

		const chat = Core.getStore().getters['chats/get'](dialogId);
		const params = {
			event: AnalyticsEvent.suggestsClick,
			tool: AnalyticsTool.ai,
			category: AnalyticsCategory.chatOperations,
			p4: getCopilotContext(dialogId, suggestsCount),
			p5: `chatId_${chat.chatId}`,
			...this.#getModuleSection(),
		};

		sendData(params);
	}

	onChangeForceSearch(dialogId: string): void
	{
		if (!this.#isBitrixGptV2Available)
		{
			return;
		}

		const isEnabled = Core.getStore().getters['copilot/chats/isForceSearchEnabled'](dialogId);
		const chat = Core.getStore().getters['chats/get'](dialogId);

		const params = {
			event: AnalyticsEvent.modeChange,
			tool: AnalyticsTool.ai,
			category: AnalyticsCategory.chatOperations,
			p1: isEnabled ? 'webSearch_on' : 'webSearch_off',
			p4: getCopilotContext(dialogId),
			p5: `chatId_${chat.chatId}`,
			...this.#getModuleSection(),
		};

		sendData(params);
	}

	onChangeMCP(dialogId: string): void
	{
		if (!this.#isBitrixGptV2Available)
		{
			return;
		}

		const chat = Core.getStore().getters['chats/get'](dialogId);
		const mcpAuths: ImModelCopilotMcpAuth[] = Core.getStore().getters['copilot/chats/getMcpAuths'](dialogId);
		const isEnabled = mcpAuths.length > 0;

		const params = {
			event: AnalyticsEvent.modeChange,
			tool: AnalyticsTool.ai,
			category: AnalyticsCategory.chatOperations,
			p1: isEnabled ? 'mcp_on' : 'mcp_off',
			p4: getCopilotContext(dialogId),
			p5: `chatId_${chat.chatId}`,
			...this.#getModuleSection(),
		};

		sendData(params);
	}

	onChangeReasoning(dialogId: string): void
	{
		if (!this.#isBitrixGptV2Available)
		{
			return;
		}

		const chat = Core.getStore().getters['chats/get'](dialogId);
		const isEnabled = Core.getStore().getters['copilot/chats/isReasoningEnabled'](dialogId);

		const params = {
			event: AnalyticsEvent.modeChange,
			tool: AnalyticsTool.ai,
			category: AnalyticsCategory.chatOperations,
			p1: isEnabled ? 'reasoning_on' : 'reasoning_off',
			p4: getCopilotContext(dialogId),
			p5: `chatId_${chat.chatId}`,
			...this.#getModuleSection(),
		};

		sendData(params);
	}

	onChangeAgentMode(dialogId: string): void
	{
		if (!this.#isBitrixGptV2Available)
		{
			return;
		}

		const chat = Core.getStore().getters['chats/get'](dialogId);
		const isEnabled = Core.getStore().getters['copilot/chats/isAgentModeEnabled'](dialogId);

		const params = {
			event: AnalyticsEvent.modeChange,
			tool: AnalyticsTool.ai,
			category: AnalyticsCategory.chatOperations,
			p1: isEnabled ? 'agentMode_on' : 'agentMode_off',
			p4: getCopilotContext(dialogId),
			p5: `chatId_${chat.chatId}`,
			...this.#getModuleSection(),
		};

		sendData(params);
	}

	onMcpIntegrationClick(dialogId: string): void
	{
		const dialog = Core.getStore().getters['chats/get'](dialogId);
		if (!dialog)
		{
			return;
		}

		const chatType = getChatType(dialog);

		sendData({
			tool: AnalyticsTool.im,
			category: AnalyticsCategory.copilot,
			event: AnalyticsEvent.clickMcpIntegrations,
			c_section: AnalyticsSection.chatTextarea,
			p1: `chatType_${chatType}`,
		});
	}

	onClickStopGeneration(dialogId: string): void
	{
		const chat = Core.getStore().getters['chats/get'](dialogId);
		if (!chat)
		{
			return;
		}

		const generationState = Core.getStore().getters['copilot/chats/getGenerationState'](dialogId);
		if (generationState?.initiatorId !== Core.getUserId())
		{
			return;
		}

		sendData({
			tool: AnalyticsTool.im,
			category: getCategoryByChatType(chat.type),
			event: AnalyticsEvent.clickStopGeneration,
			c_section: AnalyticsSection.chatTextarea,
			p1: `chatType_${getChatType(chat)}`,
			p2: getUserType(),
		});
	}

	// Fired once per message for the lifetime of the application instance: reopening the chat
	// re-renders the panel, and a second event for the same answer would inflate the show count.
	onShowRegenerate(dialogId: string, messageId: number | string): void
	{
		if (this.#shownRegenerateMessageIds.has(messageId))
		{
			return;
		}
		this.#shownRegenerateMessageIds.add(messageId);

		this.#sendRegenerateData(AnalyticsEvent.regenerateShow, dialogId, messageId);
	}

	onClickRegenerate(dialogId: string, messageId: number | string): void
	{
		this.#sendRegenerateData(AnalyticsEvent.clickRegenerate, dialogId, messageId);
	}

	// The answer text never leaves the client: the event carries identifiers only.
	#sendRegenerateData(event: string, dialogId: string, messageId: number | string): void
	{
		const chat = Core.getStore().getters['chats/get'](dialogId);
		if (!chat)
		{
			return;
		}

		sendData({
			tool: AnalyticsTool.im,
			category: getCategoryByChatType(chat.type),
			event,
			c_section: AnalyticsSection.chat,
			p1: `chatType_${getChatType(chat)}`,
			p2: getUserType(),
			p4: `messageId_${messageId}`,
			p5: `chatId_${chat.chatId}`,
		});
	}

	#getModuleSection(): { c_section: string } | {}
	{
		const module = PageContext.getModule();

		return module ? { c_section: module } : {};
	}

	#sendCreateChatData({ dialogId, context }: { dialogId: string, context: string }): void
	{
		// Under BitrixGPT v2 the backend emits create_new_chat for every client, so sending it
		// here too would count the same chat twice in web scenarios.
		if (this.#isBitrixGptV2Available)
		{
			return;
		}

		const dialog = Core.getStore().getters['chats/get'](dialogId);

		sendData({
			event: AnalyticsEvent.createNewChat,
			tool: AnalyticsTool.ai,
			category: AnalyticsCategory.chatOperations,
			c_section: context,
			type: AnalyticsType.ai,
			p3: CopilotChatType.private,
			p5: `chatId_${dialog.chatId}`,
		});
	}

	#sendDataForCopilotCreation(params: { c_sub_section: string }): void
	{
		const currentLayout = getLayoutName(Core.getStore().getters['application/getLayout'].name);

		sendData({
			event: AnalyticsEvent.clickCreateNew,
			tool: AnalyticsTool.im,
			category: AnalyticsCategory.copilot,
			c_section: getFolderSection(currentLayout),
			type: AnalyticsType.copilot,
			...params,
		});
	}
}
