/* eslint-disable no-param-reassign */
/**
 * @module im/messenger/model/messages/personal-pin/model
 */
jn.define('im/messenger/model/messages/personal-pin/model', (require, exports, module) => {
	const { Type } = require('type');
	const { mergeImmutable } = require('utils/object');

	const { validate: validateMessage } = require('im/messenger/model/messages/validator');
	const { messageDefaultElement } = require('im/messenger/model/messages/default-element');
	const { validate: validatePin } = require('im/messenger/model/messages/pin/validator');

	const { getLogger } = require('im/messenger/lib/logger');
	const logger = getLogger('model--messages-personal-pin');

	/**
	 * @type {PersonalPinMessengerModel}
	 */
	const personalPinModel = {
		namespaced: true,
		state: () => ({
			collection: {},
			messageCollection: {},
			hasNextPage: {},
		}),
		getters: {
			/**
			 * @function messagesModel/personalPinModel/getListByChatId
			 * @param state
			 * @return {Array<PersonalPinModelState>}
			 */
			getListByChatId: (state) => (chatId) => {
				if (!state.collection[chatId])
				{
					return [];
				}

				return state.collection[chatId].map((pin) => {
					return {
						...pin,
						message: state.messageCollection[pin.messageId],
					};
				});
			},

			/**
			 * @function messagesModel/personalPinModel/getPinsCounter
			 * @param state
			 * @param getters
			 * @return {number}
			 */
			getPinsCounter: (state, getters) => (chatId) => {
				return getters.getListByChatId(chatId).length;
			},

			/**
			 * @function messagesModel/personalPinModel/getPin
			 * @param state
			 * @return {PersonalPinModelState | null}
			 */
			getPin: (state) => (chatId, messageId) => {
				if (!(chatId in state.collection) || !(messageId in state.messageCollection))
				{
					return null;
				}

				const messagePin = state.collection[chatId]
					.find((pin) => pin.messageId === messageId)
				;

				if (!messagePin)
				{
					return null;
				}

				return {
					...messagePin,
					message: state.messageCollection[messageId],
				};
			},

			/**
			 * The personal mark has no counterpart among the message fields, so the personal set is
			 * the only place that answers this question.
			 *
			 * @function messagesModel/personalPinModel/isPersonallyPinned
			 * @param state
			 * @return {boolean}
			 */
			isPersonallyPinned: (state) => (messageId) => {
				return messageId in state.messageCollection;
			},

			/**
			 * A chat the answer of the server has not covered yet is answered with true: an unknown
			 * set is treated as incomplete, so the record numbers stay hidden until the set is
			 * confirmed complete (CONTRACT-ALG-01, rule 6).
			 *
			 * @function messagesModel/personalPinModel/hasNextPage
			 * @param state
			 * @return {boolean}
			 */
			hasNextPage: (state) => (chatId) => {
				return state.hasNextPage[chatId] ?? true;
			},
		},
		actions: {
			/**
			 * The list that came replaces the set of the chat, so an empty list empties it: the chat
			 * has no marks left. Whether an answer covers the chat at all is decided by the caller:
			 * it dispatches nothing when the answer carries no block of personal marks. A chatId of its
			 * own is what lets an empty list address a chat.
			 *
			 * @function messagesModel/personalPinModel/setChatCollection
			 * @param {MessengerStore<PersonalPinMessengerModel>} store
			 * @param {PersonalPinSetChatCollectionPayload} payload
			 */
			setChatCollection: (store, payload) => {
				if (!payload.pins || !payload.messages)
				{
					return;
				}

				const messages = payload.messages.map((message) => {
					return {
						...messageDefaultElement,
						...validateMessage(message),
					};
				});
				const pins = payload.pins.map((pin) => validatePin(pin));
				const messageIdSet = new Set(messages.map((message) => message.id));
				const pinsWithMessage = pins.filter((pin) => messageIdSet.has(pin.messageId));

				// a record without its message copy answers the getters two different ways at once:
				// getListByChatId gives it out, isPersonallyPinned denies it, and deleteMessagesByIdList
				// can no longer find its chat. The contract does not let the server send such records
				// (CONTRACT-API-03), so an incomplete payload is narrowed and the loss is named
				if (pinsWithMessage.length < pins.length)
				{
					logger.error(
						'personalPinModel.setChatCollection: records without a message copy are dropped',
						{ chatId: payload.chatId, dropped: pins.length - pinsWithMessage.length },
					);
				}

				// nothing left to show: such a payload is dropped whole instead of replacing the set
				// with records that have no text
				if (pins.length > 0 && pinsWithMessage.length === 0)
				{
					return;
				}

				const chatId = payload.chatId ?? pins[0]?.chatId;
				if (!Type.isNumber(chatId))
				{
					return;
				}

				store.commit('setChatCollection', {
					actionName: payload.actionName || 'setChatCollection',
					data: {
						chatId,
						pins: pinsWithMessage,
						messages,
						// completeness of the answer travels together with the set: the writer of the
						// local base reconciles its rows with it, and only a set that covered the whole
						// chat may take rows off. An unsaid completeness is read as incomplete.
						hasNextPage: payload.hasNextPage ?? true,
					},
				});
			},

			/**
			 * @function messagesModel/personalPinModel/setFromLocalDatabase
			 * @param {MessengerStore<PersonalPinMessengerModel>} store
			 * @param {PersonalPinSetChatCollectionPayload} payload
			 * @return {Promise<void>}
			 */
			setFromLocalDatabase: (store, payload) => {
				return store.dispatch(
					'setChatCollection',
					{ ...payload, actionName: 'setFromLocalDatabase' },
				);
			},

			/**
			 * Completeness of the set of a chat. It is kept apart from setChatCollection on purpose:
			 * a chat without a single mark gets no collection, yet its set is complete all the same.
			 *
			 * @function messagesModel/personalPinModel/setHasNextPage
			 * @param {MessengerStore<PersonalPinMessengerModel>} store
			 * @param {PersonalPinSetHasNextPagePayload} payload
			 */
			setHasNextPage: (store, payload) => {
				const { chatId, hasNextPage } = payload;
				if (!Type.isNumber(chatId))
				{
					return;
				}

				store.commit('setHasNextPage', {
					actionName: 'setHasNextPage',
					data: {
						chatId,
						hasNextPage: hasNextPage === true,
					},
				});
			},

			/**
			 * @function messagesModel/personalPinModel/set
			 * @param {MessengerStore<PersonalPinMessengerModel>} store
			 * @param {PersonalPinSetPayload} payload
			 */
			set: (store, payload) => {
				const pin = validatePin(payload.pin);
				const pinnedMessage = payload.messages
					?.map((rawMessage) => {
						return {
							...messageDefaultElement,
							...validateMessage(rawMessage),
						};
					})
					.find((message) => message.id === pin.messageId)
				;

				if (!pinnedMessage)
				{
					logger.error('personalPinModel.set: the pinned message is missing in the payload', payload);

					return;
				}

				/** @type {PersonalPin | undefined} */
				const storedPin = store.state.collection[pin.chatId]
					?.find((findingPin) => findingPin.messageId === pin.messageId)
				;

				if (!storedPin)
				{
					// a page of the server lays down as it came (CONTRACT-ALG-01, rule 1), while a single
					// record - an optimistic mark or an addressed event - takes its own place in the set
					const mutationName = payload.isServerPage === true ? 'add' : 'addInOrder';

					store.commit(mutationName, {
						actionName: payload.actionName || 'add',
						data: {
							chatId: pin.chatId,
							pin,
							message: pinnedMessage,
						},
					});

					return;
				}

				if (!Type.isNumber(storedPin.id))
				{
					// the optimistic mark had id === null, the server answer brings the real one

					store.commit('updatePin', {
						actionName: payload.actionName || 'set',
						data: {
							chatId: pin.chatId,
							pin,
						},
					});
				}
			},

			/**
			 * @function messagesModel/personalPinModel/setList
			 * @param {MessengerStore<PersonalPinMessengerModel>} store
			 * @param {PersonalPinSetListPayload} payload
			 * @return {Promise<void>}
			 */
			setList: async (store, payload) => {
				if (!Type.isArrayFilled(payload.pins))
				{
					return;
				}

				const setDispatchList = payload.pins.map((pin) => {
					return store.dispatch('set', {
						pin,
						messages: payload.messages,
						actionName: payload.actionName,
						isServerPage: true,
					});
				});

				await Promise.all(setDispatchList);
			},

			/**
			 * @function messagesModel/personalPinModel/setListFromSync
			 * @param {MessengerStore<PersonalPinMessengerModel>} store
			 * @param {PersonalPinSetListPayload} payload
			 * @return {Promise<void>}
			 */
			setListFromSync: (store, payload) => {
				return store.dispatch(
					'setList',
					{ ...payload, actionName: 'setListFromSync' },
				);
			},

			/**
			 * @function messagesModel/personalPinModel/delete
			 * @param {MessengerStore<PersonalPinMessengerModel>} store
			 * @param {PersonalPinDeletePayload} payload
			 */
			delete: (store, payload) => {
				const { chatId, messageId } = payload;

				store.commit('delete', {
					actionName: 'delete',
					data: {
						chatId,
						messageId,
					},
				});
			},

			/**
			 * @function messagesModel/personalPinModel/deleteByIdList
			 * @param {MessengerStore<PersonalPinMessengerModel>} store
			 * @param {PersonalPinDeleteByIdListPayload} payload
			 */
			deleteByIdList: (store, payload) => {
				const { idList, actionName = 'deleteByIdList' } = payload;

				store.commit('deleteByIdList', {
					actionName,
					data: {
						idList,
					},
				});
			},

			/**
			 * The rows of the local base are written by the filler of the synchronization itself, so
			 * the action name keeps the writer of the model out of this path.
			 *
			 * @function messagesModel/personalPinModel/deleteByIdListFromSync
			 * @param {MessengerStore<PersonalPinMessengerModel>} store
			 * @param {PersonalPinDeleteByIdListPayload} payload
			 * @return {Promise<void>}
			 */
			deleteByIdListFromSync: (store, payload) => {
				return store.dispatch(
					'deleteByIdList',
					{ ...payload, actionName: 'deleteByIdListFromSync' },
				);
			},

			/**
			 * @function messagesModel/personalPinModel/deleteMessagesByChatId
			 * @param {MessengerStore<PersonalPinMessengerModel>} store
			 * @param {PersonalPinDeleteByChatIdPayload} payload
			 */
			deleteMessagesByChatId: (store, payload) => {
				const { chatId } = payload;

				store.commit('deleteByChatId', {
					actionName: 'deleteMessagesByChatId',
					data: {
						chatId,
					},
				});
			},

			/**
			 * @function messagesModel/personalPinModel/deleteMessagesByIdList
			 * @param {MessengerStore<PersonalPinMessengerModel>} store
			 * @param {PersonalPinDeleteMessagesByIdListPayload} payload
			 */
			deleteMessagesByIdList: (store, payload) => {
				const { idList } = payload;

				store.commit('deleteMessagesByIdList', {
					actionName: 'deleteMessagesByIdList',
					data: {
						idList,
					},
				});
			},

			/**
			 * The personal set is not driven by the IS_PINNED parameter of the message: that parameter
			 * belongs to the shared pin and never reacts to a personal mark.
			 *
			 * @function messagesModel/personalPinModel/updateMessages
			 * @param {MessengerStore<PersonalPinMessengerModel>} store
			 * @param {PersonalPinUpdateMessagesPayload} payload
			 */
			updateMessages: (store, payload) => {
				const { messageList } = payload;
				if (!Type.isArrayFilled(messageList))
				{
					return;
				}

				store.commit('updateMessages', {
					actionName: 'updateMessages',
					data: {
						messageList,
					},
				});
			},
		},
		mutations: {
			/**
			 * @param state
			 * @param {MutationPayload<PersonalPinSetChatCollectionData, PersonalPinSetChatCollectionActions>} payload
			 */
			setChatCollection: (state, payload) => {
				logger.log('personalPinModel.setChatCollection', payload);

				const { chatId, pins, messages } = payload.data;

				// a record that left the set takes its message copy along: isPersonallyPinned is
				// answered by the message collection alone, so a copy left behind keeps the mark on
				const messageIdList = new Set(pins.map((pin) => pin.messageId));
				state.collection[chatId]?.forEach((pin) => {
					if (!messageIdList.has(pin.messageId))
					{
						delete state.messageCollection[pin.messageId];
					}
				});

				if (pins.length === 0)
				{
					// the same shape an untouched chat has: the getters answer an absent key with an
					// empty set, and the completeness of the set is kept apart from its collection
					delete state.collection[chatId];
				}
				else
				{
					state.collection[chatId] = pins;
				}

				for (const message of messages)
				{
					// a copy no record points at would keep isPersonallyPinned answering true for a
					// message that is no longer in the set
					if (messageIdList.has(message.id))
					{
						state.messageCollection[message.id] = message;
					}
				}
			},

			/**
			 * @param state
			 * @param {MutationPayload<PersonalPinSetHasNextPageData, PersonalPinSetHasNextPageActions>} payload
			 */
			setHasNextPage: (state, payload) => {
				logger.log('personalPinModel.setHasNextPage', payload);

				state.hasNextPage[payload.data.chatId] = payload.data.hasNextPage;
			},

			/**
			 * @param state
			 * @param {MutationPayload<PersonalPinAddData, PersonalPinAddActions>} payload
			 */
			add: (state, payload) => {
				logger.log('personalPinModel.add', payload);

				if (!Type.isArray(state.collection[payload.data.chatId]))
				{
					state.collection[payload.data.chatId] = [];
				}

				state.collection[payload.data.chatId].push(payload.data.pin);
				state.messageCollection[payload.data.message.id] = payload.data.message;
			},

			/**
			 * The set of a chat is ordered by messageId DESC and the number of a record is its position
			 * in that set, so a single record goes to its place instead of the end of the set.
			 *
			 * @param state
			 * @param {MutationPayload<PersonalPinAddData, PersonalPinAddActions>} payload
			 */
			addInOrder: (state, payload) => {
				logger.log('personalPinModel.addInOrder', payload);

				const { chatId, pin, message } = payload.data;
				if (!Type.isArray(state.collection[chatId]))
				{
					state.collection[chatId] = [];
				}

				const chatPins = state.collection[chatId];
				const olderPinIndex = chatPins.findIndex((storedPin) => storedPin.messageId < pin.messageId);

				chatPins.splice(olderPinIndex === -1 ? chatPins.length : olderPinIndex, 0, pin);
				state.messageCollection[message.id] = message;
			},

			/**
			 * @param state
			 * @param {MutationPayload<PersonalPinUpdatePinData, PersonalPinUpdatePinActions>} payload
			 */
			updatePin: (state, payload) => {
				logger.log('personalPinModel.updatePin', payload);

				const pinIndex = state.collection[payload.data.chatId]
					.findIndex((pin) => pin.messageId === payload.data.pin.messageId)
				;

				if (pinIndex === -1)
				{
					logger.error('personalPinModel.updatePin error: pin index for update not found');

					return;
				}

				state.collection[payload.data.chatId][pinIndex] = payload.data.pin;
			},

			/**
			 * @param state
			 * @param {MutationPayload<PersonalPinDeleteData, PersonalPinDeleteActions>} payload
			 */
			delete: (state, payload) => {
				logger.log('personalPinModel.delete', payload);

				const { chatId, messageId } = payload.data;

				delete state.messageCollection[messageId];

				if (!Type.isArray(state.collection[chatId]))
				{
					return;
				}

				state.collection[chatId] = state.collection[chatId]
					.filter((pin) => pin.messageId !== messageId)
				;

				if (state.collection[chatId].length === 0)
				{
					delete state.collection[chatId];
				}
			},

			/**
			 * @param state
			 * @param {MutationPayload<PersonalPinDeleteByIdListData, PersonalPinDeleteByIdListActions>} payload
			 */
			deleteByIdList: (state, payload) => {
				logger.log('personalPinModel.deleteByIdList', payload);

				const idList = new Set(payload.data.idList);

				for (const [chatId, chatPins] of Object.entries(state.collection))
				{
					if (!Type.isArrayFilled(chatPins))
					{
						continue;
					}

					chatPins.forEach((pin) => {
						if (idList.has(pin.id))
						{
							delete state.messageCollection[pin.messageId];
						}
					});

					state.collection[chatId] = chatPins.filter((pin) => !idList.has(pin.id));

					if (state.collection[chatId].length === 0)
					{
						delete state.collection[chatId];
					}
				}
			},

			/**
			 * @param state
			 * @param {MutationPayload<PersonalPinDeleteByChatIdData, PersonalPinDeleteByChatIdActions>} payload
			 */
			deleteByChatId: (state, payload) => {
				logger.log('personalPinModel.deleteByChatId', payload);

				const { chatId } = payload.data;
				delete state.hasNextPage[chatId];

				if (!(chatId in state.collection))
				{
					return;
				}

				state.collection[chatId].forEach((pin) => {
					delete state.messageCollection[pin.messageId];
				});

				delete state.collection[chatId];
			},

			/**
			 * @param state
			 * @param {MutationPayload<PersonalPinDeleteMessagesByIdListData, PersonalPinDeleteMessagesByIdListActions>} payload
			 */
			deleteMessagesByIdList: (state, payload) => {
				logger.log('personalPinModel.deleteMessagesByIdList', payload);

				payload.data.idList?.forEach((id) => {
					const chatId = state.messageCollection[id]?.chatId;
					delete state.messageCollection[id];

					if (!Type.isArray(state.collection[chatId]))
					{
						return;
					}

					state.collection[chatId] = state.collection[chatId]
						.filter((pin) => pin.messageId !== id)
					;

					if (state.collection[chatId].length === 0)
					{
						delete state.collection[chatId];
					}
				});
			},

			/**
			 * @param state
			 * @param {MutationPayload<PersonalPinUpdateMessagesData, PersonalPinUpdateMessagesActions>} payload
			 */
			updateMessages: (state, payload) => {
				logger.log('personalPinModel.updateMessages', payload);

				payload.data.messageList.forEach((message) => {
					if (!(message.id in state.messageCollection))
					{
						return;
					}

					state.messageCollection[message.id] = mergeImmutable(
						state.messageCollection[message.id],
						message.fields,
					);
				});
			},
		},
	};

	module.exports = { personalPinModel };
});
