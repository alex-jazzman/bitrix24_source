import { Core } from 'im.v2.application.core';
import { ActionByRole, UserType } from 'im.v2.const';
import { PermissionManager } from 'im.v2.lib.permission';
import { type ImModelBot, type ImModelChat, type ImModelMessage, type ImModelUser } from 'im.v2.model';

import { ReactionService } from './classes/reaction-service';

const reactionService = new ReactionService();

export const ReactionManager = {
	toggleReaction(messageId: number, reaction: string): void
	{
		if (!ReactionManager.canSetReactions(messageId))
		{
			return;
		}

		const ownReactions: Set<string> | undefined = Core.getStore()
			.getters['messages/reactions/getByMessageId'](messageId)?.ownReactions;

		if (ownReactions?.has(reaction))
		{
			reactionService.removeReaction(messageId, reaction);

			return;
		}

		reactionService.setReaction(messageId, reaction);
	},

	canSetReactions(messageId: number): boolean
	{
		const { getters } = Core.getStore();

		const message: ImModelMessage | undefined = getters['messages/getById'](messageId);
		if (!message || message.error || !getters['messages/isRealMessage'](messageId))
		{
			return false;
		}

		const dialog: ImModelChat = getters['chats/getByChatId'](message.chatId);
		const canSetByRole = PermissionManager.getInstance().canPerformActionByRole(
			ActionByRole.setReaction,
			dialog.dialogId,
		);
		if (!canSetByRole)
		{
			return false;
		}

		const user: ImModelUser | undefined = getters['users/get'](dialog.dialogId);
		if (user?.type !== UserType.bot)
		{
			return true;
		}

		// The bot is the other side of the chat, not the author: on the own message of a person the author is
		// that person, and the setting of the bot still decides.
		const bot: ImModelBot | undefined = getters['users/bots/getByUserId'](dialog.dialogId);

		return Boolean(bot?.reactionsEnabled);
	},
};
