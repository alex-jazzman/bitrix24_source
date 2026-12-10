import { Type, type JsonObject } from 'main.core';
import { BuilderModel, type GetterTree, type ActionTree, type MutationTree } from 'ui.vue3.vuex';

import { formatFieldsWithConfig } from '../../../utils/validate';
import { sidebarThreadFieldsConfig } from './format/field-config';

import type { ImModelSidebarThreadItem } from '../../../registry';

type ThreadsState = {
	collection: {
		[parentChatId: number]: ParentChatState
	},
};

type ParentChatState = {
	items: Map<number, ImModelSidebarThreadItem>,
	hasNextPage: boolean,
	nextOffset: number,
	isInited: boolean,
};

type ThreadsPayload = {
	chatId: number,
	threads: JsonObject[],
	hasNextPage: boolean,
	nextOffset: number,
};

type ThreadsPagePayload = {
	chatId: number,
	threads: ImModelSidebarThreadItem[],
	hasNextPage: boolean,
	nextOffset: number,
};

/* eslint-disable no-param-reassign */
export class ThreadsModel extends BuilderModel
{
	getState(): ThreadsState
	{
		return {
			collection: {},
		};
	}

	getElementState(): ImModelSidebarThreadItem
	{
		return {
			chatId: 0,
			dialogId: '',
			parentMessageId: 0,
			messageCount: 0,
			replyCount: 0,
			lastMessageDate: new Date(),
			lastUserIds: [],
			isUserSubscribed: false,
		};
	}

	getParentChatState(): ParentChatState
	{
		return {
			items: new Map(),
			hasNextPage: false,
			nextOffset: 0,
			isInited: false,
		};
	}

	getGetters(): GetterTree
	{
		return {
			/**
			 * The order is the one the server sent - unread first, then by the date of the last reply.
			 * Re-sorting here would break the offset pagination the next page relies on.
			 * @function sidebar/threads/get
			 */
			get: (state: ThreadsState) => (parentChatId: number): ImModelSidebarThreadItem[] => {
				if (!state.collection[parentChatId])
				{
					return [];
				}

				return [...state.collection[parentChatId].items.values()];
			},
			/** @function sidebar/threads/getSize */
			getSize: (state: ThreadsState) => (parentChatId: number): number => {
				return state.collection[parentChatId]?.items.size ?? 0;
			},
			/**
			 * Where the next page starts, as the server named it. Never the number of cells already
			 * held: the server drops empty and unreachable threads out of the window it read them in,
			 * so a page can come back shorter than the sequence it walked.
			 * @function sidebar/threads/getNextOffset
			 */
			getNextOffset: (state: ThreadsState) => (parentChatId: number): number => {
				return state.collection[parentChatId]?.nextOffset ?? 0;
			},
			/** @function sidebar/threads/hasNextPage */
			hasNextPage: (state: ThreadsState) => (parentChatId: number): boolean => {
				return state.collection[parentChatId]?.hasNextPage ?? false;
			},
			/** @function sidebar/threads/isInited */
			isInited: (state: ThreadsState) => (parentChatId: number): boolean => {
				return state.collection[parentChatId]?.isInited ?? false;
			},
		};
	}

	getActions(): ActionTree
	{
		return {
			/** @function sidebar/threads/set */
			set: (store, payload: ThreadsPayload) => {
				const { chatId, threads, hasNextPage, nextOffset } = payload;
				if (!Type.isNumber(chatId) || !Type.isArray(threads))
				{
					return;
				}

				const preparedThreads = threads.map((thread) => {
					return { ...this.getElementState(), ...this.formatFields(thread) };
				});

				store.commit('addPage', { chatId, threads: preparedThreads, hasNextPage, nextOffset });
			},
			/** @function sidebar/threads/replace */
			replace: (store, payload: ThreadsPayload) => {
				const { chatId, threads, hasNextPage, nextOffset } = payload;
				if (!Type.isNumber(chatId) || !Type.isArray(threads))
				{
					return;
				}

				const preparedThreads = threads.map((thread) => {
					return { ...this.getElementState(), ...this.formatFields(thread) };
				});

				store.commit('replace', { chatId, threads: preparedThreads, hasNextPage, nextOffset });
			},
			/** @function sidebar/threads/reset */
			reset: (store, payload: { chatId: number }) => {
				const { chatId } = payload;
				if (!Type.isNumber(chatId))
				{
					return;
				}

				store.commit('reset', { chatId });
			},
		};
	}

	getMutations(): MutationTree
	{
		return {
			addPage: (state: ThreadsState, payload: ThreadsPagePayload) => {
				const { chatId, threads, hasNextPage, nextOffset } = payload;

				if (!state.collection[chatId])
				{
					state.collection[chatId] = this.getParentChatState();
				}

				const parentChatState = state.collection[chatId];
				threads.forEach((thread) => {
					parentChatState.items.set(thread.chatId, thread);
				});

				parentChatState.hasNextPage = Boolean(hasNextPage);
				parentChatState.nextOffset = Type.isNumber(nextOffset) ? nextOffset : parentChatState.nextOffset;
				parentChatState.isInited = true;
			},
			replace: (state: ThreadsState, payload: ThreadsPagePayload) => {
				const { chatId, threads, hasNextPage, nextOffset } = payload;
				const parentChatState = this.getParentChatState();
				threads.forEach((thread) => {
					parentChatState.items.set(thread.chatId, thread);
				});

				parentChatState.hasNextPage = Boolean(hasNextPage);
				parentChatState.nextOffset = Type.isNumber(nextOffset) ? nextOffset : 0;
				parentChatState.isInited = true;
				state.collection[chatId] = parentChatState;
			},
			reset: (state: ThreadsState, payload: { chatId: number }) => {
				delete state.collection[payload.chatId];
			},
		};
	}

	formatFields(fields: JsonObject): JsonObject
	{
		return formatFieldsWithConfig(fields, sidebarThreadFieldsConfig);
	}
}
