import { Type, type JsonObject } from 'main.core';
import { BuilderModel, type ActionTree, type GetterTree, type MutationTree } from 'ui.vue3.vuex';

import { Core } from 'im.v2.application.core';
import { formatFieldsWithConfig } from 'im.v2.model';

import { type RawSession } from 'imopenlines.v2.provider.service';

import { type Session as ImolModelSession } from '../type/sessions';
import { sessionsFieldsConfig } from './format/field-config';

type SessionsState = {
	collection: {
		[id: number]: ImolModelSession
	}
}

export class SessionsModel extends BuilderModel
{
	getName(): string
	{
		return 'sessions';
	}

	getState(): SessionsState
	{
		return {
			collection: {},
		};
	}

	getElementState(): ImolModelSession
	{
		return {
			id: 0,
			chatId: 0,
			operatorId: 0,
			operatorIsBot: false,
			status: '',
			queueId: 0,
			pinned: false,
			isClosed: false,
		};
	}

	getGetters(): GetterTree
	{
		return {
			/** @function openLines/sessions/getById */
			getById: (state: SessionsState) => (id: number, getBlank: boolean = false): ?ImolModelSession => {
				if (!state.collection[id] && getBlank)
				{
					return this.getElementState();
				}

				if (!state.collection[id] && !getBlank)
				{
					return null;
				}

				return state.collection[id];
			},
			/** @function openLines/sessions/getByChatId */
			getByChatId: (state: SessionsState) => (chatId: number, getBlank: boolean = false): ?ImolModelSession => {
				const session = Object.values(state.collection)
					.find((item: ImolModelSession) => item.chatId === chatId);

				if (!session && getBlank)
				{
					return this.getElementState();
				}

				if (!session && !getBlank)
				{
					return null;
				}

				return session;
			},
			/** @function openLines/sessions/isOwner */
			isOwner: (state: SessionsState, getters, rootState, rootGetters) => (dialogId: string): boolean => {
				const userId = Core.getUserId();
				const dialog = rootGetters['chats/get'](dialogId, true);

				if (dialog?.ownerId === userId)
				{
					return true;
				}

				const session = getters.getByChatId(dialog?.chatId);

				return session?.operatorId === userId;
			},
			/** @function openLines/sessions/isCurrentOperatorBot */
			isCurrentOperatorBot: (state: SessionsState, getters, rootState, rootGetters) => (dialogId: string): boolean => {
				const dialog = rootGetters['chats/get'](dialogId, true);
				const session = getters.getByChatId(dialog?.chatId);

				return Boolean(session?.operatorIsBot);
			},
			/** @function openLines/sessions/hasAnotherOperator */
			hasAnotherOperator: (state: SessionsState, getters, rootState, rootGetters) => (dialogId: string): boolean => {
				const userId = Core.getUserId();
				const dialog = rootGetters['chats/get'](dialogId, true);
				const session = getters.getByChatId(dialog?.chatId);

				return Boolean(session?.operatorId) && session.operatorId !== userId;
			},
		};
	}

	getActions(): ActionTree
	{
		return {
			/** @function openLines/sessions/set */
			set: (store, payload: RawSession | RawSession[]) => {
				let sessions = payload;

				if (Type.isNil(sessions))
				{
					return;
				}

				if (!Array.isArray(sessions) && Type.isPlainObject(sessions))
				{
					sessions = [sessions];
				}

				const itemsToAdd = [];

				sessions.map((element) => {
					return this.#formatFields(element);
				}).forEach((element) => {
					const existingItem = store.state.collection[element.id];

					if (existingItem)
					{
						store.commit('update', { id: existingItem.id, fields: { ...element } });
					}
					else
					{
						itemsToAdd.push({ ...this.getElementState(), ...element });
					}
				});

				if (itemsToAdd.length > 0)
				{
					store.commit('add', itemsToAdd);
				}
			},
			/** @function openLines/sessions/pin */
			pin: (store, payload: { id: string | number, action: boolean }) => {
				const existingItem = store.state.collection[payload.id];

				if (!existingItem)
				{
					return;
				}

				store.commit('update', {
					id: existingItem.id,
					fields: { pinned: payload.action },
				});
			},
		};
	}

	getMutations(): MutationTree
	{
		return {
			add: (state: SessionsState, payload: RawSession | RawSession[]) => {
				const sessions = payload;
				const sessionsState = state;

				const sessionChatId = sessions[0].chatId;

				const result = Object.values(sessionsState.collection).find((item) => item.chatId === sessionChatId);

				if (result)
				{
					delete sessionsState.collection[result.id];
				}

				sessions.forEach((item) => {
					sessionsState.collection[item.id] = item;
				});
			},
			update: (state: SessionsState, payload: { id: number, fields: RawSession }) => {
				const sessionsState = state;

				const currentElement = state.collection[payload.id];

				sessionsState.collection[payload.id] = { ...currentElement, ...payload.fields };
			},
		};
	}

	#formatFields(rawFields: JsonObject): Partial<ImolModelSession>
	{
		return formatFieldsWithConfig(rawFields, sessionsFieldsConfig);
	}
}
