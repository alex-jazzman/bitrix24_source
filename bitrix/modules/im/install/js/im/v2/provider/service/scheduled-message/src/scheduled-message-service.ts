import { type JsonObject } from 'main.core';

import { Core } from 'im.v2.application.core';
import { ErrorCode, RestMethod } from 'im.v2.const';
import { Logger } from 'im.v2.lib.logger';
import { runAction, type RunActionError } from 'im.v2.lib.rest';
import { UuidManager } from 'im.v2.lib.uuid';

import { ScheduledMessageError } from './scheduled-message-error';
import {
	type ScheduledMessageCursor,
	type ScheduledMessageDraft,
	type ScheduledMessageDto,
} from './types/scheduled-message';

type ListResponse = {
	scheduledMessages: ScheduledMessageDto[];
	lastCursor: ScheduledMessageCursor | null;
};

type ItemResponse = {
	scheduledMessage: ScheduledMessageDto;
};

type SendNowResponse = {
	messageId: number;
};

type DeleteResponse = {
	scheduledMessageId: number;
};

const PAGE_LIMIT = 50;
const PRESENCE_LIMIT = 1;

const ISO_STRING_END_OF_SECONDS = 19;
const RFC3339_UTC_OFFSET = '+00:00';

const dropMillisecondsAndZuluSuffix = (isoString: string): string => {
	return isoString.slice(0, ISO_STRING_END_OF_SECONDS);
};

const toRfc3339ExactlyAsServerParsesIt = (utcSeconds: number): string => {
	const isoString = new Date(utcSeconds * 1000).toISOString();

	return `${dropMillisecondsAndZuluSuffix(isoString)}${RFC3339_UTC_OFFSET}`;
};

type ChatPagination = {
	hasNextPage: boolean;
	isLoadingNextPage: boolean;
	nextCursor: ScheduledMessageCursor | null;
};

export class ScheduledMessageService
{
	// pagination belongs to a chat, not to the service: one instance serves every chat the panel opens,
	// and a late answer of the chat left behind would otherwise hand its cursor to the chat on screen
	#paginationByChatId: Map<number, ChatPagination> = new Map();

	async create(draft: ScheduledMessageDraft): Promise<ScheduledMessageDto>
	{
		Logger.warn('ScheduledMessageService: create', draft);

		const { scheduledMessage } = await this.#run<ItemResponse>(RestMethod.imV2ScheduledMessageCreate, {
			fields: {
				chatId: String(draft.chatId),
				uuid: draft.uuid,
				message: draft.message,
				sendAt: toRfc3339ExactlyAsServerParsesIt(draft.sendAt),
			},
			actionUuid: UuidManager.getInstance().getActionUuid(),
		}, 'create');

		await Core.getStore().dispatch('scheduledMessages/add', {
			chatId: scheduledMessage.chatId,
			scheduledMessage,
		});
		await Core.getStore().dispatch('scheduledMessages/setPresence', {
			chatId: scheduledMessage.chatId,
			hasScheduled: true,
		});

		return scheduledMessage;
	}

	async refreshPresence(chatId: number): Promise<void>
	{
		try
		{
			const { scheduledMessages } = await this.#run<ListResponse>(RestMethod.imV2ScheduledMessageGetList, {
				chatId,
				limit: PRESENCE_LIMIT,
			}, 'refreshPresence');

			await Core.getStore().dispatch('scheduledMessages/setPresence', {
				chatId,
				hasScheduled: scheduledMessages.length > 0,
			});
		}
		catch (error)
		{
			Logger.warn('ScheduledMessageService: refreshPresence failed, the last known value stays', error);
		}
	}

	async refreshPresenceAfterRemoval(chatId: number): Promise<void>
	{
		const hasLoadedItems = Core.getStore().getters['scheduledMessages/get'](chatId).length > 0;
		if (hasLoadedItems)
		{
			return;
		}

		await this.refreshPresence(chatId);
	}

	async loadFirstPage(chatId: number): Promise<void>
	{
		Logger.warn('ScheduledMessageService: loadFirstPage', chatId);

		const pagination = this.#getPagination(chatId);
		pagination.hasNextPage = true;
		pagination.nextCursor = null;
		await Core.getStore().dispatch('scheduledMessages/clearChat', { chatId });

		await this.#loadPage(chatId, null);
		await Core.getStore().dispatch('scheduledMessages/setPresence', {
			chatId,
			hasScheduled: Core.getStore().getters['scheduledMessages/get'](chatId).length > 0,
		});
	}

	async loadNextPage(chatId: number): Promise<void>
	{
		const pagination = this.#getPagination(chatId);
		if (!pagination.hasNextPage || pagination.isLoadingNextPage)
		{
			return;
		}

		Logger.warn('ScheduledMessageService: loadNextPage', chatId);

		pagination.isLoadingNextPage = true;
		try
		{
			await this.#loadPage(chatId, pagination.nextCursor);
		}
		finally
		{
			pagination.isLoadingNextPage = false;
		}
	}

	hasNextPage(chatId: number): boolean
	{
		return this.#getPagination(chatId).hasNextPage;
	}

	async sendNow(chatId: number, id: number): Promise<number>
	{
		Logger.warn('ScheduledMessageService: sendNow', id);

		const { messageId } = await this.#run<SendNowResponse>(RestMethod.imV2ScheduledMessageSendNow, {
			id,
			actionUuid: UuidManager.getInstance().getActionUuid(),
		}, 'sendNow', chatId);

		await Core.getStore().dispatch('scheduledMessages/delete', { chatId, id });
		void this.refreshPresenceAfterRemoval(chatId);

		return messageId;
	}

	async updateText(chatId: number, id: number, message: string): Promise<ScheduledMessageDto>
	{
		Logger.warn('ScheduledMessageService: updateText', id);

		const { scheduledMessage } = await this.#run<ItemResponse>(RestMethod.imV2ScheduledMessageUpdate, {
			id,
			fields: { message },
			actionUuid: UuidManager.getInstance().getActionUuid(),
		}, 'updateText', chatId);

		await Core.getStore().dispatch('scheduledMessages/update', { chatId, scheduledMessage });

		return scheduledMessage;
	}

	async reschedule(chatId: number, id: number, sendAt: number): Promise<ScheduledMessageDto>
	{
		Logger.warn('ScheduledMessageService: reschedule', id, sendAt);

		const { scheduledMessage } = await this.#run<ItemResponse>(RestMethod.imV2ScheduledMessageReschedule, {
			id,
			sendAt: toRfc3339ExactlyAsServerParsesIt(sendAt),
			actionUuid: UuidManager.getInstance().getActionUuid(),
		}, 'reschedule', chatId);

		await Core.getStore().dispatch('scheduledMessages/update', { chatId, scheduledMessage });

		return scheduledMessage;
	}

	async delete(chatId: number, id: number): Promise<void>
	{
		Logger.warn('ScheduledMessageService: delete', id);

		await this.#run<DeleteResponse>(RestMethod.imV2ScheduledMessageDelete, {
			id,
			actionUuid: UuidManager.getInstance().getActionUuid(),
		}, 'delete', chatId);

		await Core.getStore().dispatch('scheduledMessages/delete', { chatId, id });
		void this.refreshPresenceAfterRemoval(chatId);
	}

	async #loadPage(chatId: number, cursor: ScheduledMessageCursor | null): Promise<void>
	{
		const data: { chatId: number; limit: number; cursor?: ScheduledMessageCursor } = {
			chatId,
			limit: PAGE_LIMIT,
		};
		if (cursor)
		{
			data.cursor = cursor;
		}

		const { lastCursor, scheduledMessages } = await this.#run<ListResponse>(
			RestMethod.imV2ScheduledMessageGetList,
			data,
			'getList',
		);

		const pagination = this.#getPagination(chatId);
		pagination.hasNextPage = lastCursor !== null;
		pagination.nextCursor = lastCursor
			? { sendAt: lastCursor.sendAt, scheduledMessageId: String(lastCursor.scheduledMessageId) }
			: null;

		await Core.getStore().dispatch('scheduledMessages/setPage', { chatId, scheduledMessages });
	}

	#getPagination(chatId: number): ChatPagination
	{
		const pagination = this.#paginationByChatId.get(chatId)
			?? { hasNextPage: true, isLoadingNextPage: false, nextCursor: null };
		this.#paginationByChatId.set(chatId, pagination);

		return pagination;
	}

	async #run<T>(method: string, data: JsonObject, operation: string, chatId: number | null = null): Promise<T>
	{
		try
		{
			return await runAction(method, { data });
		}
		catch (errors)
		{
			const [error] = (errors ?? []) as RunActionError[];
			const code = String(error?.code ?? '');
			console.error(`ScheduledMessageService: ${operation} error:`, error);

			if (code === ErrorCode.scheduledMessage.notFound && chatId !== null)
			{
				await this.loadFirstPage(chatId).catch(() => {});
			}

			throw new ScheduledMessageError(code);
		}
	}
}
