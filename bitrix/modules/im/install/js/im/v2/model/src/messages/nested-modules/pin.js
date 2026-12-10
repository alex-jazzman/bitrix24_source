import {BuilderModel} from 'ui.vue3.vuex';

import {Core} from 'im.v2.application.core';
import {Logger} from 'im.v2.lib.logger';

import type {ImModelMessage, ImModelPersonalPin} from 'im.v2.model';

import { isHistoryBorderKnown } from '../../utils/history-border';

// Both sides run by message DESC, the order the collection keeps, so one pass puts them together.
const mergeDescending = (current: number[], incoming: number[]): number[] => {
	const merged = [];
	let currentIndex = 0;
	let incomingIndex = 0;

	while (currentIndex < current.length && incomingIndex < incoming.length)
	{
		const currentId = current[currentIndex];
		const incomingId = incoming[incomingIndex];

		if (currentId === incomingId)
		{
			merged.push(currentId);
			currentIndex++;
			incomingIndex++;
		}
		else if (currentId > incomingId)
		{
			merged.push(currentId);
			currentIndex++;
		}
		else
		{
			merged.push(incomingId);
			incomingIndex++;
		}
	}

	return [...merged, ...current.slice(currentIndex), ...incoming.slice(incomingIndex)];
};

export class PinModel extends BuilderModel
{
	getState()
	{
		return {
			collection: {},
			personalCollection: {},
			// Completeness of the shared set: a block capped by the limit of the controller is read to
			// the end in the background, and until it is whole nothing may be counted over it.
			paging: {}
		};
	}

	getGetters(): Object
	{
		return {
			getPinned: (state: PinState) => (chatId: number): ImModelMessage[] =>
			{
				if (!state.collection[chatId])
				{
					return [];
				}
				const result = [];
				state.collection[chatId].forEach((pinnedMessageId) => {
					if (Core.getStore().getters['messages/isExists'](pinnedMessageId))
					{
						result.push(Core.getStore().getters['messages/getById'](pinnedMessageId));
					}
				});

				return result;
			},
			/** @function messages/pin/hasPinned */
			hasPinned: (state: PinState) => (chatId: number): boolean =>
			{
				if (!state.collection[chatId])
				{
					return false;
				}

				// Same record test as getPinned, kept apart so a caller asking only whether the set is
				// empty pays for no array of messages.
				return state.collection[chatId].some((pinnedMessageId) => {
					return Core.getStore().getters['messages/isExists'](pinnedMessageId);
				});
			},
			/** @function messages/pin/getPinnedCount */
			getPinnedCount: (state: PinState) => (chatId: number): number =>
			{
				if (!state.collection[chatId])
				{
					return 0;
				}

				return state.collection[chatId].reduce((count: number, pinnedMessageId: number) => {
					return Core.getStore().getters['messages/isExists'](pinnedMessageId) ? count + 1 : count;
				}, 0);
			},
			isPinned: (state: PinState) => (payload: {chatId: number, messageId: number}): boolean =>
			{
				const {chatId, messageId} = payload;
				if (!state.collection[chatId])
				{
					return false;
				}

				return state.collection[chatId].includes(messageId);
			},
			/** @function messages/pin/getPersonalPinned */
			getPersonalPinned: (state: PinState) => (chatId: number): ImModelPersonalPin[] =>
			{
				if (!state.personalCollection[chatId])
				{
					return [];
				}

				return state.personalCollection[chatId].filter((pin) => {
					return Core.getStore().getters['messages/isExists'](pin.messageId);
				});
			},
			/** @function messages/pin/hasPersonalPinned */
			hasPersonalPinned: (state: PinState) => (chatId: number): boolean =>
			{
				if (!state.personalCollection[chatId])
				{
					return false;
				}

				return state.personalCollection[chatId].some((pin) => {
					return Core.getStore().getters['messages/isExists'](pin.messageId);
				});
			},
			/** @function messages/pin/getPersonalPinnedCount */
			getPersonalPinnedCount: (state: PinState) => (chatId: number): number =>
			{
				if (!state.personalCollection[chatId])
				{
					return 0;
				}

				return state.personalCollection[chatId].reduce((count: number, pin: ImModelPersonalPin) => {
					return Core.getStore().getters['messages/isExists'](pin.messageId) ? count + 1 : count;
				}, 0);
			},
			/**
			 * A chat nothing was said about counts as complete: the flag of a next page comes with an
			 * answer of the server, and a set nobody truncated is whole by default.
			 *
			 * @function messages/pin/isPinsSetComplete
			 */
			isPinsSetComplete: (state: PinState) => (chatId: number): boolean =>
			{
				return !(state.paging[chatId]?.hasNextPage ?? false);
			},
			/** @function messages/pin/isPersonalPinned */
			isPersonalPinned: (state: PinState) => (payload: {chatId: number, messageId: number}): boolean =>
			{
				const {chatId, messageId} = payload;
				if (!state.personalCollection[chatId])
				{
					return false;
				}

				return state.personalCollection[chatId].some((pin) => pin.messageId === messageId);
			},
		};
	}

	getActions(): Object
	{
		return {
			setPinned: (store, payload: {chatId: number, pinnedMessages: number[]}) =>
			{
				const {chatId, pinnedMessages} = payload;
				if (pinnedMessages.length === 0)
				{
					return;
				}

				store.commit('setPinned', {
					chatId,
					pinnedMessageIds: pinnedMessages
				});
			},
			add: (store, payload: {chatId: number, messageId: number}) =>
			{
				store.commit('add', payload);
			},
			/** @function messages/pin/addMany */
			addMany: (store, payload: {chatId: number, messageIds: number[]}) =>
			{
				if (payload.messageIds.length === 0)
				{
					return;
				}

				store.commit('addMany', payload);
			},
			delete: (store, payload: {chatId: number, messageId: number}) =>
			{
				store.commit('delete', payload);
			},
			/** @function messages/pin/clear */
			clear: (store, payload: {chatId: number, lastId?: number}) =>
			{
				store.commit('clear', payload);
			},
			/** @function messages/pin/setPersonalPinned */
			setPersonalPinned: (store, payload: {chatId: number, personalPins: ImModelPersonalPin[]}) =>
			{
				store.commit('setPersonalPinned', payload);
			},
			/** @function messages/pin/addPersonalPin */
			addPersonalPin: (store, payload: {chatId: number, personalPin: ImModelPersonalPin}) =>
			{
				store.commit('addPersonalPin', payload);
			},
			/** @function messages/pin/deletePersonalPin */
			deletePersonalPin: (store, payload: {chatId: number, id: number}) =>
			{
				store.commit('deletePersonalPin', payload);
			},
			/** @function messages/pin/setPinsPaging */
			setPinsPaging: (store, payload: {chatId: number, hasNextPage: boolean}) =>
			{
				store.commit('setPinsPaging', payload);
			},
		};
	}

	getMutations(): Object
	{
		return {
			// The collection keeps the order the server sent (messageId DESC), so it is an array and not
			// a Set: uniqueness is kept by the mutations below instead of by the structure.
			setPinned: (state: PinState, payload: {chatId: number, pinnedMessageIds: number[]}) =>
			{
				Logger.warn('Messages/pin model: setPinned mutation', payload);
				const {chatId, pinnedMessageIds} = payload;
				state.collection[chatId] = [...new Set(pinnedMessageIds)];
			},
			add: (state: PinState, payload: {chatId: number, messageId: number}) =>
			{
				Logger.warn('Messages/pin model: add pin mutation', payload);
				const {chatId, messageId} = payload;
				if (!state.collection[chatId])
				{
					state.collection[chatId] = [];
				}

				const chatPins = state.collection[chatId];
				if (chatPins.includes(messageId))
				{
					return;
				}

				const nextPinIndex = chatPins.findIndex((pinnedMessageId) => pinnedMessageId < messageId);
				chatPins.splice(nextPinIndex === -1 ? chatPins.length : nextPinIndex, 0, messageId);
			},
			// A page of the tail lands in one write: adding a record at a time searches the growing
			// collection once per record, which costs the square of the set.
			addMany: (state: PinState, payload: {chatId: number, messageIds: number[]}) =>
			{
				Logger.warn('Messages/pin model: addMany pins mutation', payload);
				const {chatId, messageIds} = payload;
				const incoming = [...new Set(messageIds)].sort((first: number, second: number) => second - first);

				state.collection[chatId] = mergeDescending(state.collection[chatId] ?? [], incoming);
			},
			delete: (state: PinState, payload: {chatId: number, messageId: number}) =>
			{
				Logger.warn('Messages/pin model: delete pin mutation', payload);
				const {chatId, messageId} = payload;
				if (!state.collection[chatId])
				{
					return;
				}

				const deletedIndex = state.collection[chatId].indexOf(messageId);
				if (deletedIndex !== -1)
				{
					state.collection[chatId].splice(deletedIndex, 1);
				}
			},
			// lastId is the border of a history cleanup: a message pinned above it is still pinned on the
			// server, so it keeps its pin here as well. The personal marks of the chat go by the same border.
			clear: (state: PinState, payload: {chatId: number, lastId?: number}) =>
			{
				Logger.warn('Messages/pin model: clear pin mutation', payload);
				const {chatId, lastId} = payload;
				if (!isHistoryBorderKnown(lastId))
				{
					delete state.collection[chatId];
					delete state.personalCollection[chatId];

					return;
				}

				if (state.collection[chatId])
				{
					state.collection[chatId] = state.collection[chatId].filter((messageId) => messageId > lastId);
				}

				if (state.personalCollection[chatId])
				{
					state.personalCollection[chatId] = state.personalCollection[chatId].filter((pin) => pin.messageId > lastId);
				}
			},
			setPersonalPinned: (state: PinState, payload: {chatId: number, personalPins: ImModelPersonalPin[]}) =>
			{
				Logger.warn('Messages/pin model: setPersonalPinned mutation', payload);
				const {chatId, personalPins} = payload;
				state.personalCollection[chatId] = [...personalPins];
			},
			addPersonalPin: (state: PinState, payload: {chatId: number, personalPin: ImModelPersonalPin}) =>
			{
				Logger.warn('Messages/pin model: addPersonalPin mutation', payload);
				const {chatId, personalPin} = payload;
				if (!state.personalCollection[chatId])
				{
					state.personalCollection[chatId] = [];
				}

				const chatPins = state.personalCollection[chatId];
				const existingIndex = chatPins.findIndex((pin) => pin.messageId === personalPin.messageId);
				if (existingIndex !== -1)
				{
					chatPins[existingIndex] = personalPin;

					return;
				}

				const nextPinIndex = chatPins.findIndex((pin) => pin.messageId < personalPin.messageId);
				chatPins.splice(nextPinIndex === -1 ? chatPins.length : nextPinIndex, 0, personalPin);
			},
			deletePersonalPin: (state: PinState, payload: {chatId: number, id: number}) =>
			{
				Logger.warn('Messages/pin model: deletePersonalPin mutation', payload);
				const {chatId, id} = payload;
				if (!state.personalCollection[chatId])
				{
					return;
				}

				const deletedIndex = state.personalCollection[chatId].findIndex((pin) => pin.id === id);
				if (deletedIndex !== -1)
				{
					state.personalCollection[chatId].splice(deletedIndex, 1);
				}
			},
			// Written by the chat load and again by the reading of the tail. A block that arrived whole
			// writes the flag too: a chat whose set shrank below the cap must stop counting as truncated.
			setPinsPaging: (state: PinState, payload: {chatId: number, hasNextPage: boolean}) =>
			{
				Logger.warn('Messages/pin model: setPinsPaging mutation', payload);
				const {chatId, hasNextPage} = payload;
				state.paging[chatId] = { hasNextPage };
			}
		};
	}
}

type PinState = {
	collection: {
		[chatId: string]: number[]
	},
	personalCollection: {
		[chatId: string]: ImModelPersonalPin[]
	},
	paging: {
		[chatId: string]: {
			hasNextPage: boolean
		}
	}
};