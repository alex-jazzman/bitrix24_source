import { Core } from 'im.v2.application.core';
import { Logger } from 'im.v2.lib.logger';
import { UuidManager } from 'im.v2.lib.uuid';
import { ScheduledMessageService } from 'im.v2.provider.service.scheduled-message';

import { type PullExtraParams } from './types/common';
import {
	type RawScheduledMessage,
	type ScheduledMessageCreateParams,
	type ScheduledMessageUpdateParams,
	type ScheduledMessageDeleteParams,
	type ScheduledMessageStatusUpdate,
	type ScheduledMessagesStatusUpdateParams,
} from './types/scheduled-message';

export class ScheduledMessagePullHandler
{
	#service: ?ScheduledMessageService = null;

	getModuleId(): string
	{
		return 'im';
	}

	handleScheduledMessageCreate(params: ScheduledMessageCreateParams, extra: PullExtraParams)
	{
		Logger.warn('ScheduledMessagePullHandler: handleScheduledMessageCreate', params);

		if (this.#isOwnEcho(extra))
		{
			return;
		}

		const { scheduledMessage } = params;
		void Core.getStore().dispatch('scheduledMessages/setPresence', {
			chatId: scheduledMessage.chatId,
			hasScheduled: true,
		});

		if (!this.#isChatLoaded(scheduledMessage.chatId))
		{
			return;
		}

		void Core.getStore().dispatch('scheduledMessages/add', {
			chatId: scheduledMessage.chatId,
			scheduledMessage,
		});
	}

	handleScheduledMessageUpdate(params: ScheduledMessageUpdateParams, extra: PullExtraParams)
	{
		Logger.warn('ScheduledMessagePullHandler: handleScheduledMessageUpdate', params);

		if (this.#isOwnEcho(extra))
		{
			return;
		}

		this.#updateLoadedItem(params.scheduledMessage);
	}

	// the server sends it on its own when a moment passes unsent, so there is no echo of ours to skip
	handleScheduledMessagesStatusUpdate(params: ScheduledMessagesStatusUpdateParams)
	{
		Logger.warn('ScheduledMessagePullHandler: handleScheduledMessagesStatusUpdate', params);

		params.scheduledMessages.forEach((scheduledMessage: ScheduledMessageStatusUpdate) => {
			this.#updateLoadedItem(scheduledMessage);
		});
	}

	handleScheduledMessageDelete(params: ScheduledMessageDeleteParams, extra: PullExtraParams)
	{
		Logger.warn('ScheduledMessagePullHandler: handleScheduledMessageDelete', params);

		if (this.#isOwnEcho(extra))
		{
			return;
		}

		const { scheduledMessageId } = params;
		const chatId = this.#getLoadedChatId();
		if (!this.#hasItem(chatId, scheduledMessageId))
		{
			this.#refreshPresenceOfChatsWithScheduled();

			return;
		}

		void Core.getStore().dispatch('scheduledMessages/delete', { chatId, id: scheduledMessageId })
			.then(() => this.#getService().refreshPresenceAfterRemoval(chatId));
	}

	// the delete event carries no chatId, so every chat known to have scheduled messages is checked again
	#refreshPresenceOfChatsWithScheduled(): void
	{
		Core.getStore().getters['scheduledMessages/getChatIdsWithScheduled'].forEach((chatId: number) => {
			void this.#getService().refreshPresence(chatId);
		});
	}

	#getService(): ScheduledMessageService
	{
		this.#service = this.#service ?? new ScheduledMessageService();

		return this.#service;
	}

	#updateLoadedItem(scheduledMessage: RawScheduledMessage | ScheduledMessageStatusUpdate): void
	{
		const { id, chatId } = scheduledMessage;
		if (!this.#isChatLoaded(chatId) || !this.#hasItem(chatId, id))
		{
			return;
		}

		void Core.getStore().dispatch('scheduledMessages/update', { chatId, scheduledMessage });
	}

	#isOwnEcho(extra: PullExtraParams): boolean
	{
		const uuidManager = UuidManager.getInstance();
		if (!uuidManager.hasActionUuid(extra.action_uuid))
		{
			return false;
		}

		Logger.warn('ScheduledMessagePullHandler: we have this uuid, skip');
		uuidManager.removeActionUuid(extra.action_uuid);

		return true;
	}

	#isChatLoaded(chatId: number): boolean
	{
		return this.#getLoadedChatId() === chatId;
	}

	#getLoadedChatId(): number
	{
		return Core.getStore().getters['scheduledMessages/getOpenedChatId'];
	}

	#hasItem(chatId: number, id: number): boolean
	{
		return Boolean(Core.getStore().getters['scheduledMessages/getById'](chatId, id));
	}
}
