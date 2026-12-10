import { Core } from 'im.v2.application.core';
import { ActionByRole, ScheduledMessageChatTypes } from 'im.v2.const';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { PermissionManager } from 'im.v2.lib.permission';

export const isScheduledMessageAvailable = (dialogId: string): boolean => {
	if (!FeatureManager.isFeatureAvailable(Feature.isScheduledMessagesAvailable))
	{
		return false;
	}

	const dialog = Core.getStore().getters['chats/get'](dialogId, true);
	if (!ScheduledMessageChatTypes.includes(dialog.type))
	{
		return false;
	}

	if (!dialog.isTextareaEnabled)
	{
		return false;
	}

	return PermissionManager.getInstance().canPerformActionByRole(ActionByRole.send, dialog.dialogId);
};
