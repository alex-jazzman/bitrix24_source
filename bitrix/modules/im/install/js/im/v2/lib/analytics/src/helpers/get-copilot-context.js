import { Core } from 'im.v2.application.core';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { type ImModelCopilotRole, type ImModelCopilotMcpAuth } from 'im.v2.model';

const convertToReadableValue = (value: boolean): string => (value ? 'on' : 'off');

export function getCopilotContext(dialogId: string, suggestsCount: ?number = null): string
{
	const store = Core.getStore();

	const mcpAuths: ImModelCopilotMcpAuth[] = store.getters['copilot/chats/getMcpAuths'](dialogId);
	const isMcpEnabled = mcpAuths.length > 0;

	const role: ?ImModelCopilotRole = store.getters['copilot/chats/getRole'](dialogId);

	const context = {
		mcp: convertToReadableValue(isMcpEnabled),
		webSearch: convertToReadableValue(store.getters['copilot/chats/isForceSearchEnabled'](dialogId)),
		agentMode: convertToReadableValue(store.getters['copilot/chats/isAgentModeEnabled'](dialogId)),
		role: role ? role.code : '',
	};
	if (FeatureManager.isFeatureAvailable(Feature.isBitrixGptV2Available))
	{
		context.research = convertToReadableValue(
			FeatureManager.isFeatureAvailable(Feature.isBitrixGptResearchAvailable)
				&& store.getters['copilot/chats/isResearchEnabled'](dialogId),
		);
	}
	else
	{
		context.reasoning = convertToReadableValue(store.getters['copilot/chats/isReasoningEnabled'](dialogId));
	}

	if (isMcpEnabled)
	{
		context.mcpCount = mcpAuths.length;
	}

	if (mcpAuths.length === 1)
	{
		context.mcpServer = mcpAuths[0].name;
	}

	if (suggestsCount !== null)
	{
		context.suggestsCount = suggestsCount;
	}

	return JSON.stringify(context);
}
