import { Type } from 'main.core';
import { BuilderModel } from 'ui.vue3.vuex';

import { ScheduledMessageStatus } from 'im.v2.const';

import { scheduledMessageFieldsConfig } from './format/field-config';
import { formatFieldsWithConfig } from '../utils/validate';

import type { JsonObject } from 'main.core';
import type { ActionTree, GetterTree, MutationTree } from 'ui.vue3.vuex';
import type { ScheduledMessage } from '../type/scheduled-message';

type ChatState = {
	items: Map<number, ScheduledMessage>,
};

type ScheduledMessagesState = {
	collection: { [chatId: number]: ChatState },
	presenceByChatId: { [chatId: number]: boolean },
	openedChatId: number,
};

type SetPagePayload = {
	chatId: number,
	scheduledMessages: JsonObject[],
};

type ItemPayload = {
	chatId: number,
	scheduledMessage: JsonObject,
};

type DeletePayload = {
	chatId: number,
	id: number,
};

type ChatPayload = {
	chatId: number,
};

type PresencePayload = {
	chatId: number,
	hasScheduled: boolean,
};

const NO_OPENED_CHAT = 0;

const bySendAtThenId = (first: ScheduledMessage, second: ScheduledMessage): number => {
	return first.sendAt - second.sendAt || first.id - second.id;
};

/* eslint-disable no-param-reassign */
export class ScheduledMessagesModel extends BuilderModel
{
	getName(): string
	{
		return 'scheduledMessages';
	}

	getState(): ScheduledMessagesState
	{
		return {
			collection: {},
			presenceByChatId: {},
			openedChatId: NO_OPENED_CHAT,
		};
	}

	getElementState(): ScheduledMessage
	{
		return {
			id: 0,
			chatId: 0,
			authorId: 0,
			uuid: '',
			message: '',
			sendAt: new Date(),
			status: ScheduledMessageStatus.scheduled,
		};
	}

	getChatState(): ChatState
	{
		return {
			items: new Map(),
		};
	}

	getGetters(): GetterTree
	{
		return {
			get: (state: ScheduledMessagesState) => (chatId: number): ScheduledMessage[] => {
				if (!state.collection[chatId])
				{
					return [];
				}

				return [...state.collection[chatId].items.values()].sort(bySendAtThenId);
			},
			getById: (state: ScheduledMessagesState) => (chatId: number, id: number): ?ScheduledMessage => {
				return state.collection[chatId]?.items.get(id);
			},
			hasScheduled: (state: ScheduledMessagesState) => (chatId: number): boolean => {
				return state.presenceByChatId[chatId] === true;
			},
			getChatIdsWithScheduled: (state: ScheduledMessagesState): number[] => {
				return Object.keys(state.presenceByChatId)
					.map(Number)
					.filter((chatId: number) => state.presenceByChatId[chatId]);
			},
			isSectionOpened: (state: ScheduledMessagesState): boolean => {
				return state.openedChatId !== NO_OPENED_CHAT;
			},
			getOpenedChatId: (state: ScheduledMessagesState): number => {
				return state.openedChatId;
			},
		};
	}

	getActions(): ActionTree
	{
		return {
			setPage: (store, payload: SetPagePayload) => {
				const { chatId, scheduledMessages } = payload;
				if (!Type.isNumber(chatId) || !Type.isArray(scheduledMessages))
				{
					return;
				}

				scheduledMessages.forEach((scheduledMessage: JsonObject) => {
					store.commit('set', { chatId, scheduledMessage: this.#prepare(scheduledMessage) });
				});
			},
			add: (store, payload: ItemPayload) => {
				const { chatId, scheduledMessage } = payload;
				if (!Type.isNumber(chatId))
				{
					return;
				}

				store.commit('set', { chatId, scheduledMessage: this.#prepare(scheduledMessage) });
			},
			update: (store, payload: ItemPayload) => {
				const { chatId, scheduledMessage } = payload;
				const id = scheduledMessage?.id;
				if (!Type.isNumber(chatId) || !store.state.collection[chatId]?.items.has(id))
				{
					return;
				}

				const updated = { ...store.state.collection[chatId].items.get(id), ...this.formatFields(scheduledMessage) };
				store.commit('set', { chatId, scheduledMessage: updated });
			},
			delete: (store, payload: DeletePayload) => {
				const { chatId, id } = payload;
				if (!Type.isNumber(chatId) || !Type.isNumber(id))
				{
					return;
				}

				store.commit('delete', { chatId, id });
			},
			clearChat: (store, payload: ChatPayload) => {
				const { chatId } = payload;
				if (!Type.isNumber(chatId))
				{
					return;
				}

				store.commit('clearChat', { chatId });
			},
			setPresence: (store, payload: PresencePayload) => {
				const { chatId, hasScheduled } = payload;
				if (!Type.isNumber(chatId) || !Type.isBoolean(hasScheduled))
				{
					return;
				}

				store.commit('setPresence', { chatId, hasScheduled });
			},
			clearPresence: (store, payload: ChatPayload) => {
				const { chatId } = payload;
				if (!Type.isNumber(chatId))
				{
					return;
				}

				store.commit('clearPresence', { chatId });
			},
			openSection: (store, payload: ChatPayload) => {
				const { chatId } = payload;
				if (!Type.isNumber(chatId))
				{
					return;
				}

				store.commit('setOpenedChatId', { chatId });
			},
			closeSection: (store) => {
				store.commit('setOpenedChatId', { chatId: NO_OPENED_CHAT });
			},
		};
	}

	getMutations(): MutationTree
	{
		return {
			set: (state: ScheduledMessagesState, payload: { chatId: number, scheduledMessage: ScheduledMessage }) => {
				const { chatId, scheduledMessage } = payload;
				if (Type.isNil(state.collection[chatId]))
				{
					state.collection[chatId] = this.getChatState();
				}

				state.collection[chatId].items.set(scheduledMessage.id, scheduledMessage);
			},
			delete: (state: ScheduledMessagesState, payload: DeletePayload) => {
				const { chatId, id } = payload;

				state.collection[chatId]?.items.delete(id);
			},
			clearChat: (state: ScheduledMessagesState, payload: ChatPayload) => {
				const { chatId } = payload;

				state.collection[chatId] = this.getChatState();
			},
			setPresence: (state: ScheduledMessagesState, payload: PresencePayload) => {
				state.presenceByChatId[payload.chatId] = payload.hasScheduled;
			},
			clearPresence: (state: ScheduledMessagesState, payload: ChatPayload) => {
				delete state.presenceByChatId[payload.chatId];
			},
			setOpenedChatId: (state: ScheduledMessagesState, payload: ChatPayload) => {
				state.openedChatId = payload.chatId;
			},
		};
	}

	formatFields(fields: JsonObject): JsonObject
	{
		return formatFieldsWithConfig(fields, scheduledMessageFieldsConfig);
	}

	#prepare(fields: JsonObject): ScheduledMessage
	{
		return { ...this.getElementState(), ...this.formatFields(fields) };
	}
}
