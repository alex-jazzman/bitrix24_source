import { Loc, Text } from 'main.core';

import { showNotification } from '../utils/notification';

export const CopilotNotifier = {
	// the server refuses the whole set at once, so the phrase speaks of the set and not of a single
	// connection the user has just added
	onMcpLimitExceeded(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_COPILOT_MCP_LIMIT_ERROR'));
	},

	// the name comes from the connection of the user: the balloon renders its content as html, so the
	// composed phrase is encoded
	onMcpAuthUnavailable({ name }: { name: string }): void
	{
		const text = Loc.getMessage('IM_NOTIFIER_COPILOT_MCP_AUTH_UNAVAILABLE_ERROR', { '#NAME#': name });

		showNotification(Text.encode(text));
	},
};
