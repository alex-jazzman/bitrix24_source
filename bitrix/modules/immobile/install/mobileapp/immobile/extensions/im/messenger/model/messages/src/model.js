/* eslint-disable no-param-reassign */

/**
 * @module im/messenger/model/messages/model
 */
jn.define('im/messenger/model/messages/model', (require, exports, module) => {
	const { Type } = require('type');
	const { Uuid } = require('utils/uuid');
	const { mergeImmutable, clone, isEqual, isEmpty } = require('utils/object');

	const { MessageComponent, AiTasksStatusType, FileType } = require('im/messenger/const');
	const { MessengerParams } = require('im/messenger/lib/params');
	const { MessageHelper } = require('im/messenger/lib/helper');
	const { MessengerMutationHandlersWaiter } = require('im/messenger/lib/state-manager/vuex-manager/mutation-handlers-waiter');
	const { reactionsModel } = require('im/messenger/model/messages/reactions/model');
	const { messageDefaultElement } = require('im/messenger/model/messages/default-element');
	const { voteModel } = require('im/messenger/model/messages/vote/model');
	const { pinModel } = require('im/messenger/model/messages/pin/model');
	const { personalPinModel } = require('im/messenger/model/messages/personal-pin/model');
	const { playbackModel } = require('im/messenger/model/messages/playback/model');
	const { blockModel } = require('im/messenger/model/messages/block/model');
	const { validate } = require('im/messenger/model/messages/validator');

	const { LoggerManager } = require('im/messenger/lib/logger');
	const logger = LoggerManager.getInstance().getLogger('model--messages');

	const TEMPORARY_MESSAGE_PREFIX = 'temporary';
	const MODULE_NAME_MESSAGES_MODEL = 'messagesModel';

	/** @type {MessagesMessengerModel} */
	const messagesModel = {
		namespaced: true,
		state: () => ({
			collection: {},
			chatCollection: {},
			temporaryMessages: {},
			uploadingMessageCollection: new Set(),
			historyBorderCollection: {},
		}),
		modules: {
			reactionsModel,
			pinModel,
			personalPinModel,
			voteModel,
			playbackModel,
			blockModel,
		},
		getters: {
			/**
			 * @function messagesModel/getByChatId
			 * @return {Array<MessagesModelState>}
			 */
			getByChatId: (state, getters, rootState, rootGetters) => (chatId) => {
				if (!state.chatCollection[chatId])
				{
					return [];
				}

				return [...state.chatCollection[chatId]].map((messageId) => {
					return {
						...state.collection[messageId],
						reactions: rootGetters['messagesModel/reactionsModel/getByMessageId'](messageId),
						vote: rootGetters['messagesModel/voteModel/getByMessageId'](messageId),
						block: rootGetters['messagesModel/blockModel/getByMessageId'](messageId),
					};
				}).sort((a, b) => sortCollection(a, b));
			},

			/**
			 * @function messagesModel/isBehindHistoryBorder
			 * @return {boolean} whether a cleanup of the chat has hidden the message on the server. A chat
			 * with no border was never cleared, and a message still being sent has no server id to compare
			 */
			isBehindHistoryBorder: (state) => (chatId, messageId) => {
				return isBehindHistoryBorder(state.historyBorderCollection, chatId, messageId);
			},

			/**
			 * @function messagesModel/getById
			 * @return {MessagesModelState | {}}
			 */
			getById: (state, getters, rootState, rootGetters) => (messageId) => {
				if (!Type.isNumber(messageId) && !Type.isStringFilled(messageId))
				{
					return {};
				}
				const message = state.collection[messageId.toString()];
				if (!message)
				{
					return {};
				}

				return {
					...message,
					reactions: rootGetters['messagesModel/reactionsModel/getByMessageId'](messageId),
					vote: rootGetters['messagesModel/voteModel/getByMessageId'](messageId),
					block: rootGetters['messagesModel/blockModel/getByMessageId'](messageId),
				};
			},

			/**
			 * @function messagesModel/getListByIds
			 * @return {Array<MessagesModelState>}
			 */
			getListByIds: (state, getters, rootState, rootGetters) => (messageIds) => {
				if (!Type.isArrayFilled(messageIds))
				{
					return [];
				}

				const messageCollection = [];
				for (const id of messageIds)
				{
					const message = state.collection[id.toString()];
					if (message)
					{
						const fullMessageData = {
							...message,
							reactions: rootGetters['messagesModel/reactionsModel/getByMessageId'](id),
							block: rootGetters['messagesModel/blockModel/getByMessageId'](id),
						};

						messageCollection.push(fullMessageData);
					}
				}

				return messageCollection.sort((a, b) => sortCollection(a, b));
			},

			/**
			 * @function messagesModel/getByTemplateId
			 * @return {MessagesModelState|null}
			 */
			getByTemplateId: (state, getters, rootState, rootGetters) => (messageId) => {
				if (Type.isNumber(messageId))
				{
					return null;
				}

				const message = state.collection[messageId] || null;
				if (message)
				{
					return {
						...message,
						reactions: rootGetters['messagesModel/reactionsModel/getByMessageId'](messageId),
						block: rootGetters['messagesModel/blockModel/getByMessageId'](messageId),
					};
				}

				return message;
			},

			/**
			 * @function messagesModel/getMessageFiles
			 * @return {Array<FilesModelState>}
			 */
			getMessageFiles: (state, getters, rootState, rootGetters) => (messageId) => {
				if (!state.collection[messageId])
				{
					return [];
				}

				if (!Type.isArray(state.collection[messageId].files))
				{
					logger.error('messagesModel/getMessageFiles error: property files corrupted', messageId, state.collection[messageId].files);

					return [];
				}

				return state.collection[messageId].files
					.map((fileId) => rootGetters['filesModel/getById'](fileId))
					.filter((file) => Type.isPlainObject(file));
			},

			/**
			 * A row of filesModel is global by its id, while the same file can hang on messages of
			 * several chats: a caller that drops the files of one chat needs the ids a message of
			 * another chat still shows.
			 *
			 * @function messagesModel/getFileIdListExceptChat
			 * @return {Array<number>}
			 */
			getFileIdListExceptChat: (state) => (chatId) => {
				const exceptChatId = Number(chatId);
				const fileIdList = [];
				for (const message of Object.values(state.collection))
				{
					if (message.chatId === exceptChatId || !Type.isArrayFilled(message.files))
					{
						continue;
					}

					fileIdList.push(...message.files);
				}

				return fileIdList;
			},

			/**
			 * @function messagesModel/isInChatCollection
			 * @return {Boolean}
			 */
			isInChatCollection: (state) => (payload) => {
				const { messageId } = payload;
				const message = state.collection[messageId];
				if (!message)
				{
					return false;
				}

				const { chatId } = message;

				return state.chatCollection[chatId]?.has(messageId);
			},

			/**
			 * @function messagesModel/getFirstId
			 * @return number|null|undefined
			 */
			getFirstId: (state) => (chatId) => {
				if (!state.chatCollection[chatId])
				{
					return false;
				}

				let firstId = null;
				const messages = [...state.chatCollection[chatId]];
				for (const message of messages)
				{
					const element = state.collection[message];
					if (!firstId)
					{
						firstId = element.id;
					}

					if (element.id.toString().startsWith(TEMPORARY_MESSAGE_PREFIX))
					{
						continue;
					}

					if (element.id < firstId)
					{
						firstId = element.id;
					}
				}

				return firstId;
			},

			/** @function messagesModel/getLastId */
			getLastId: (state) => (chatId) => {
				if (!state.chatCollection[chatId])
				{
					return false;
				}

				let lastId = 0;
				const messages = [...state.chatCollection[chatId]];
				for (const message of messages)
				{
					const element = state.collection[message];
					if (element.id.toString().startsWith(TEMPORARY_MESSAGE_PREFIX))
					{
						continue;
					}

					if (element.id > lastId)
					{
						lastId = element.id;
					}
				}

				return lastId;
			},

			/**
			 * The answer the server would regenerate: the last eligible one above the message that
			 * closes the conversation. The traversal goes down from the end of the chat and stops on
			 * the first message of a human, so an answer of an earlier conversation is never the
			 * candidate. Identifiers are sorted because the chat collection is a set with no order of
			 * its own, and they are sorted instead of the messages themselves: the panel is rebuilt
			 * for every answer on every render of the feed.
			 *
			 * @function messagesModel/getRegenerateCandidateId
			 * @param {number} chatId
			 * @return {number|null}
			 */
			getRegenerateCandidateId: (state, getters, rootState, rootGetters) => (chatId) => {
				if (!state.chatCollection[chatId])
				{
					return null;
				}

				const tail = [...state.chatCollection[chatId]]
					.filter((messageId) => !isTemporaryId(messageId))
					.sort((a, b) => Number(b) - Number(a))
				;

				for (const messageId of tail)
				{
					const message = state.collection[messageId];
					if (!message)
					{
						continue;
					}

					if (isHumanAuthor(message.authorId, rootGetters))
					{
						return null;
					}

					if (MessageHelper.canRegenerate(message))
					{
						return message.id;
					}
				}

				return null;
			},

			/**
			 * @function messagesModel/getBreakMessages
			 * @return {Array<MessagesModelState>}
			 */
			getBreakMessages: (state) => (chatId) => {
				const allCollectionList = clone(state.collection);

				if (!allCollectionList || !Type.isNumber(chatId))
				{
					return [];
				}

				/** @type {Array<MessagesModelState>} */
				const list = [];
				for (const messageId of Object.keys(allCollectionList))
				{
					const message = allCollectionList[messageId];
					if (message.chatId === chatId && message.error && message.sending)
					{
						list.push(message);
					}
				}

				// sort broken messages in the order they are sent
				return list.sort((a, b) => {
					return a.date - b.date;
				});
			},

			/** @function messagesModel/getTemporaryMessagesMessages */
			getTemporaryMessagesMessages: (state) => {
				return clone(state.temporaryMessages);
			},

			/** @function messagesModel/getTemporaryMessageById */
			getTemporaryMessageById: (state) => (messageId) => {
				if (!Type.isNumber(messageId) && !Type.isStringFilled(messageId))
				{
					return null;
				}

				const message = state.temporaryMessages[messageId.toString()];
				if (!message)
				{
					return null;
				}

				return clone(message);
			},

			/** @function messagesModel/getTemporaryMessagesByIdList */
			getTemporaryMessagesByIdList: (state) => (messageIdList) => {
				if (!Type.isArrayFilled(messageIdList))
				{
					return [];
				}

				const list = [];
				messageIdList.forEach((messageId) => {
					const temporaryMessage = state.temporaryMessages[messageId.toString()];
					if (temporaryMessage)
					{
						list.push(temporaryMessage);
					}
				});

				return clone(list);
			},

			/**
			 * @function messagesModel/getFirstUnreadId
			 * @return {number || null}
			 */
			getFirstUnreadId: (state, getters, rootState, rootGetters) => (chatId) => {
				if (!state.chatCollection[chatId])
				{
					return null;
				}

				/** @type {Array<MessagesModelState>} */
				const messageList = rootGetters['messagesModel/getByChatId'](chatId);
				const dialogModel = rootGetters['dialoguesModel/getByChatId'](chatId);

				if (!dialogModel)
				{
					logger.error('messagesModel.getFirstUnreadId: dialog not found by chat id', chatId);

					return null;
				}

				for (const message of messageList)
				{
					if (message.id.toString().startsWith(TEMPORARY_MESSAGE_PREFIX))
					{
						continue;
					}

					if (dialogModel.lastReadId > message.id)
					{
						continue;
					}

					if (!message.viewed)
					{
						return message.id;
					}
				}

				return null;
			},

			/**
			 * @function messagesModel/getUploadingMessages
			 * @return {Array<MessagesModelState>}
			 */
			getUploadingMessages: (state) => (chatId) => {
				return [...state.uploadingMessageCollection]
					.filter((id) => state.collection[id]?.chatId === chatId)
					.map((id) => state.collection[id])
					.sort((message1, message2) => {
						return message1.date.getTime() - message2.date.getTime();
					})
				;
			},

			/**
			 * @function messagesModel/getSendingMessages
			 * @return {Array<MessagesModelState>}
			 */
			getSendingMessages: (state, getters) => (chatId) => {
				const messages = getters.getByChatId(chatId);

				return messages.filter((message) => message.sending);
			},

			/**
			 * @function messagesModel/isUploadingMessage
			 * @return {boolean}
			 */
			isUploadingMessage: (state) => (id) => {
				return state.uploadingMessageCollection.has(id);
			},

			/**
			 * @function messagesModel/hasUnreadPushMessage
			 * @return {boolean}
			 */
			hasUnreadPushMessage: (state) => (messageIdList) => {
				return messageIdList.some((messageId) => {
					const messageData = state.collection[messageId];
					if (!messageData)
					{
						return false;
					}

					return messageData.unread === true && messageData.push === true;
				});
			},
			/**
			 * @function messagesModel/isPushMessage
			 * @return {boolean}
			 */
			isPushMessage: (state) => (messageId) => {
				return state.collection[messageId]?.push === true;
			},

			/**
			 * @function messagesModel/getByReplyIds
			 * @return {Array<MessagesModelState>}
			 */
			getByReplyIds: (state, getters) => (replyIds, chatId) => {
				const messages = getters.getByChatId(chatId);

				return messages.filter((message) => replyIds.includes(message.params.replyId));
			},
		},
		actions: {
			/** @function messagesModel/forceUpdateByChatId */
			forceUpdateByChatId: async (store, { chatId }) => {
				const actionName = 'forceUpdateByChatId';

				const waiter = new MessengerMutationHandlersWaiter(MODULE_NAME_MESSAGES_MODEL, actionName);
				waiter.addMutation('store');
				waiter.addMutation('setChatCollection');
				const handlersComplete = waiter.waitComplete();

				const messages = store.getters.getByChatId(chatId);

				store.commit('store', {
					actionName,
					actionUid: waiter.actionUid,
					data: {
						messageList: messages,
					},
				});

				store.commit('setChatCollection', {
					actionName,
					actionUid: waiter.actionUid,
					data: {
						messageList: messages,
					},
				});

				await handlersComplete;
			},

			/**
			 * @function messagesModel/setFromSync
			 */
			setFromSync: (store, payload) => {
				return store.dispatch('setChatCollection', { ...payload, actionName: 'setFromSync' });
			},

			/** @function messagesModel/setChatCollection */
			setChatCollection: async (store, { messages, clearCollection, actionName = 'setChatCollection' }) => {
				const waiter = new MessengerMutationHandlersWaiter(MODULE_NAME_MESSAGES_MODEL, actionName);

				clearCollection = clearCollection || false;
				if (!Array.isArray(messages) && Type.isPlainObject(messages))
				{
					messages = [messages];
				}

				if (!Type.isArrayFilled(messages))
				{
					return;
				}

				const kept = keepAboveHistoryBorder(store.state.historyBorderCollection, messages, prepareMessage);
				if (!Type.isArrayFilled(kept.messages))
				{
					return;
				}

				await store.dispatch('blockModel/setList', {
					messages: kept.rawMessages,
					actionName,
				});

				messages = kept.messages;

				const chatId = messages[0]?.chatId;
				if (chatId && clearCollection)
				{
					waiter.addMutation('clearCollection');
				}

				waiter.addMutation('store');
				waiter.addMutation('setChatCollection');
				const handlersComplete = waiter.waitComplete();

				if (chatId && clearCollection)
				{
					store.commit('clearCollection', {
						actionName,
						actionUid: waiter.actionUid,
						data: {
							chatId,
						},
					});
				}

				store.commit('store', {
					actionName,
					actionUid: waiter.actionUid,
					data: {
						messageList: messages,
					},
				});

				store.commit('setChatCollection', {
					actionName,
					actionUid: waiter.actionUid,
					data: {
						messageList: messages,
					},
				});

				await handlersComplete;
			},

			/** @function messagesModel/setFromLocalDatabase */
			setFromLocalDatabase: async (store, { messages, clearCollection }) => {
				clearCollection = clearCollection || false;
				if (!Array.isArray(messages) && Type.isPlainObject(messages))
				{
					messages = [messages];
				}

				const kept = keepAboveHistoryBorder(store.state.historyBorderCollection, messages, prepareMessage);
				if (!Type.isArrayFilled(kept.messages))
				{
					return;
				}

				await store.dispatch('blockModel/setList', {
					messages: kept.rawMessages,
					actionName: 'setFromLocalDatabase',
				});

				messages = kept.messages.map((element) => (
					withKnownForwardTitle(store.state.collection[element.id], element)
				));

				const chatId = messages[0]?.chatId;
				if (chatId && clearCollection)
				{
					store.commit('clearCollection', {
						actionName: 'setFromLocalDatabase',
						data: {
							chatId,
						},
					});
				}

				store.commit('store', {
					actionName: 'setFromLocalDatabase',
					data: {
						messageList: messages,
					},
				});
				store.commit('setChatCollection', {
					actionName: 'setFromLocalDatabase',
					data: {
						messageList: messages,
					},
				});
			},

			/** @function messagesModel/setFromPush */
			setFromPush: async (store, payload) => {
				if (!Type.isArrayFilled(payload))
				{
					return;
				}

				const kept = keepAboveHistoryBorder(store.state.historyBorderCollection, payload, (message) => {
					const result = validate(message);

					if (!store.state.collection[message.id])
					{
						result.unread = true;
						result.viewed = false;
					}

					return mergeImmutable(
						messageDefaultElement,
						result,
						store.state.collection[message.id] ?? {},
					);
				});
				if (!Type.isArrayFilled(kept.messages))
				{
					return;
				}

				await store.dispatch('blockModel/setList', {
					messages: kept.rawMessages,
					actionName: 'setFromPush',
				});

				const messageList = kept.messages.sort((message1, message2) => message1.id - message2.id);

				store.commit('setFromPush', {
					actionName: 'setFromPush',
					data: {
						messageList,
					},
				});

				store.commit('setChatCollection', {
					actionName: 'setFromPush',
					data: {
						messageList,
					},
				});
			},

			/** @function messagesModel/store */
			store: async (store, messages) => {
				if (!Array.isArray(messages) && Type.isPlainObject(messages))
				{
					messages = [messages];
				}

				if (!Type.isArrayFilled(messages))
				{
					return;
				}

				const kept = keepAboveHistoryBorder(store.state.historyBorderCollection, messages, prepareMessage);
				if (!Type.isArrayFilled(kept.messages))
				{
					return;
				}

				await store.dispatch('blockModel/setList', {
					messages: kept.rawMessages,
					actionName: 'store',
				});

				messages = kept.messages;

				store.commit('store', {
					actionName: 'store',
					data: {
						messageList: messages,
					},
				});
			},

			/** @function messagesModel/storeToLocalDatabase */
			storeToLocalDatabase: async (store, messages) => {
				if (!Array.isArray(messages) && Type.isPlainObject(messages))
				{
					messages = [messages];
				}

				if (!Type.isArrayFilled(messages))
				{
					return;
				}

				const kept = keepAboveHistoryBorder(store.state.historyBorderCollection, messages, prepareMessage);
				if (!Type.isArrayFilled(kept.messages))
				{
					return;
				}

				await store.dispatch('blockModel/setList', {
					messages: kept.rawMessages,
					actionName: 'storeToLocalDatabase',
				});

				messages = kept.messages;

				store.commit('store', {
					actionName: 'storeToLocalDatabase',
					data: {
						messageList: messages,
					},
				});
			},

			/** @function messagesModel/add */
			add: async (store, payload) => {
				const actionName = 'add';

				const message = prepareMessage(payload);
				if (isBehindHistoryBorder(store.state.historyBorderCollection, message.chatId, message.id))
				{
					return;
				}

				const waiter = new MessengerMutationHandlersWaiter(MODULE_NAME_MESSAGES_MODEL, actionName);
				waiter.addMutation('store');
				waiter.addMutation('setChatCollection');
				const handlersComplete = waiter.waitComplete();

				await store.dispatch('blockModel/setList', {
					messages: [payload],
					actionName,
				});

				if (message.files.some((fileId) => Uuid.isV4(fileId)))
				{
					store.commit('addToUploadingCollection', {
						actionName,
						data: {
							id: message.id,
						},
					});
				}

				if (
					message.params?.componentId === MessageComponent.vote
					&& message.vote
				)
				{
					await store.dispatch('voteModel/add', { votes: [message.vote] });
				}

				store.commit('store', {
					actionName,
					actionUid: waiter.actionUid,
					data: {
						messageList: [message],
					},
				});

				store.commit('setChatCollection', {
					actionName,
					actionUid: waiter.actionUid,
					data: {
						messageList: [message],
					},
				});

				await handlersComplete;
			},

			/** @function messagesModel/addList */
			addList: async (store, payload) => {
				if (!Type.isArrayFilled(payload.messageList))
				{
					return;
				}

				const actionName = 'addList';
				const kept = keepAboveHistoryBorder(store.state.historyBorderCollection, payload.messageList, prepareMessage);
				if (!Type.isArrayFilled(kept.messages))
				{
					return;
				}

				const waiter = new MessengerMutationHandlersWaiter(MODULE_NAME_MESSAGES_MODEL, actionName);
				waiter.addMutation('store');
				waiter.addMutation('setChatCollection');
				const handlersComplete = waiter.waitComplete();

				await store.dispatch('blockModel/setList', {
					messages: kept.rawMessages,
					actionName,
				});

				const preparedMessageList = kept.messages.sort((a, b) => sortCollection(a, b));

				store.commit('store', {
					actionName,
					actionUid: waiter.actionUid,
					data: {
						messageList: preparedMessageList,
					},
				});

				store.commit('setChatCollection', {
					actionName,
					actionUid: waiter.actionUid,
					data: {
						messageList: preparedMessageList,
					},
				});

				await handlersComplete;
			},

			/** @function messagesModel/addToChatCollection */
			addToChatCollection: (store, payload) => {
				if (!store.state.collection[payload.id])
				{
					return;
				}

				const message = {
					...messageDefaultElement,
					...validate(payload),
				};

				store.commit('setChatCollection', {
					actionName: 'addToChatCollection',
					data: {
						messageList: [message],
					},
				});
			},

			/** @function messagesModel/setTemporaryMessages */
			setTemporaryMessages: (store, messages) => {
				if (!Array.isArray(messages) && Type.isPlainObject(messages))
				{
					messages = [messages];
				}

				messages = messages.map((message) => {
					return { ...messageDefaultElement, ...validate(message) };
				});

				store.commit('setTemporaryMessages', {
					actionName: 'setTemporaryMessages',
					data: {
						messageList: messages,
					},
				});
			},

			/**
			 * @function messagesModel/setHistoryBorder
			 * @param {{ chatId: number, border: number }} payload the last message a cleanup of the
			 * chat hid. A message below it is gone from the server for good, so the border only grows
			 * and keeps answering for the requests that were on their way when the cleanup happened
			 */
			setHistoryBorder: (store, { chatId, border }) => {
				if (!Type.isNumber(chatId) || !Type.isNumber(border) || border <= 0)
				{
					return;
				}

				store.commit('setHistoryBorder', {
					actionName: 'setHistoryBorder',
					data: {
						chatId,
						border,
					},
				});
			},

			/** @function messagesModel/updateWithId */
			updateWithId: async (store, payload) => {
				const { id } = payload;
				const currentMessage = store.state.collection[id];
				if (!currentMessage)
				{
					return;
				}

				// The server accepted the send before a cleanup and answers after it: the id it names is
				// behind the border, and the message being sent leaves the way the cleanup would have
				// taken it, instead of coming back as a message the server no longer shows.
				if (store.getters.isBehindHistoryBorder(currentMessage.chatId, payload.fields?.id))
				{
					await store.dispatch('delete', { id });

					return;
				}

				// fallback on builder: legacy format or SQLite data
				const blockData = payload.fields?.block ?? payload.fields?.builder;
				if (blockData?.elements || blockData?.blocks)
				{
					await store.dispatch('blockModel/set', {
						messageId: id,
						block: blockData,
						actionName: 'updateWithId',
					});
				}

				const fields = validate(payload.fields);

				const isIdChanged = fields.id && fields.id !== id;
				if (isIdChanged && store.getters['blockModel/getByMessageId'](id))
				{
					await store.dispatch('blockModel/updateWithId', { oldId: id, newId: fields.id });
				}

				if (
					fields.params?.componentId === MessageComponent.vote
					&& fields.vote
				)
				{
					await store.dispatch('voteModel/updateWithId', { id, vote: fields.vote });
				}

				if (
					store.getters.isUploadingMessage(id)
					&& fields?.files?.every?.((fileId) => Type.isNumber(Number(fileId)))
				)
				{
					store.commit('deleteFromUploadingCollection', {
						actionName: 'updateWithId',
						data: {
							id,
						},
					});
				}

				store.commit('updateWithId', {
					actionName: 'updateWithId',
					data: {
						id,
						fields,
					},
				});
			},

			/** @function messagesModel/updateBlockText */
			updateBlockText: (store, { id, text }) => {
				const storedMessage = store.state.collection[id];
				if (!storedMessage || storedMessage.text === text)
				{
					return;
				}

				const updateMessageData = {
					id,
					fields: { text },
				};

				store.dispatch('pinModel/updateMessage', updateMessageData);
				store.dispatch('personalPinModel/updateMessages', { messageList: [updateMessageData] });

				store.commit('update', {
					actionName: 'updateBlockState',
					data: updateMessageData,
				});
			},

			/** @function messagesModel/update */
			update: async (store, { id, fields, skipCheckEquality = false, allowEmptyText = false }) => {
				if (!store.state.collection[id])
				{
					return;
				}

				// fallback on builder: legacy format or SQLite data
				const blockUpdateData = fields?.block ?? fields?.builder;
				if (blockUpdateData?.elements || blockUpdateData?.blocks)
				{
					await store.dispatch('blockModel/set', {
						messageId: id,
						block: blockUpdateData,
						actionName: 'update',
					});
				}

				const updateMessageData = {
					id,
					fields: validate(fields, { allowEmptyText }),
				};

				if (
					store.getters.isUploadingMessage(id)
					&& updateMessageData.fields?.files?.every?.((fileId) => Type.isNumber(Number(fileId)))
				)
				{
					store.commit('deleteFromUploadingCollection', {
						actionName: 'update',
						data: {
							id,
						},
					});
				}

				const storedMessage = store.state.collection[id];

				if (
					!skipCheckEquality
					&& isEqual(storedMessage, mergeImmutable(storedMessage, updateMessageData.fields))
				)
				{
					return;
				}

				store.dispatch('pinModel/updateMessage', updateMessageData);
				store.dispatch('personalPinModel/updateMessages', { messageList: [updateMessageData] });

				store.commit('update', {
					actionName: 'update',
					data: updateMessageData,
				});
			},

			/**
			 * @function messagesModel/updateListFromSync
			 */
			updateListFromSync: (store, payload) => {
				// a record of the changelog carries the text of the server in full, so an empty one is a
				// removed text: an edit that happened while the application slept has to reach the model
				return store.dispatch('updateList', { ...payload, actionName: 'setFromSync', allowEmptyText: true });
			},

			/**
			 * @function messagesModel/updateReactionState
			 */
			updateReactionState: (store, { id, fields }) => {
				if (!store.state.collection[id])
				{
					return;
				}

				const updateMessageData = {
					id,
					fields: validate(fields),
				};

				const storedMessage = store.state.collection[id];

				if (isEqual(storedMessage, mergeImmutable(storedMessage, updateMessageData.fields)))
				{
					return;
				}

				store.commit('update', {
					actionName: 'updateReactionState',
					data: updateMessageData,
				});
			},

			/**
			 * @function messagesModel/updateVisualState
			 */
			updateVisualState: (store, { id, fields }) => {
				if (!store.state.collection[id])
				{
					return;
				}

				const updateMessageData = {
					id,
					fields: validate(fields),
				};

				const storedMessage = store.state.collection[id];

				const currentStatus = storedMessage?.visualState?.aiTaskStatus;
				if (currentStatus === AiTasksStatusType.animationInterrupted)
				{
					logger.log('messagesModel: updateVisualState skipped to animationInterrupted status', id);

					return;
				}

				if (isEqual(storedMessage, mergeImmutable(storedMessage, updateMessageData.fields)))
				{
					return;
				}

				store.commit('update', {
					actionName: 'updateVisualState',
					data: updateMessageData,
				});
			},

			/**
			 * @function messagesModel/updateAiTaskIndication
			 * @desc Writes one frame of the AI-task indication to a message: the status of the operation,
			 * the role of the message inside it and the partial-result flag of the outcome. All three are
			 * written together, and an explicit null of each of them takes the indication down.
			 * Unlike updateVisualState the action pays no attention to the animationInterrupted lock: the
			 * operation is started from the menu of the very message the lock is put on, so a frame the
			 * user has just asked for must not be dropped silently. The mutation keeps the actionName of
			 * updateVisualState: the block of the message to redraw is the same aiAnimation one.
			 */
			updateAiTaskIndication: (store, { id, status, role, isPartial }) => {
				const storedMessage = store.state.collection[id];
				if (!storedMessage)
				{
					return;
				}

				const updateMessageData = {
					id,
					fields: validate({
						visualState: {
							aiTaskStatus: status ?? null,
							aiTaskRole: role ?? null,
							aiTaskPartial: isPartial ?? null,
						},
					}),
				};

				if (isEqual(storedMessage, mergeImmutable(storedMessage, updateMessageData.fields)))
				{
					return;
				}

				store.commit('update', {
					actionName: 'updateVisualState',
					data: updateMessageData,
				});
			},

			/** @function messagesModel/updateList */
			updateList: async (store, { messageList, actionName = 'updateList', allowEmptyText = false }) => {
				if (!Type.isArrayFilled(messageList))
				{
					return false;
				}

				const filteredMessageList = messageList.filter((message) => store.state.collection[message.id]);
				if (filteredMessageList.length === 0)
				{
					return false;
				}

				await store.dispatch('blockModel/setList', {
					messages: filteredMessageList,
					actionName,
				});

				const updateMessagesData = filteredMessageList.map((message) => {
					return {
						id: message.id,
						fields: validate(message, { allowEmptyText }),
					};
				});

				updateMessagesData.forEach((updateMessageData) => {
					if (
						store.getters.isUploadingMessage(updateMessageData.id)
						&& updateMessageData.fields?.files?.every?.((fileId) => Type.isNumber(Number(fileId)))
					)
					{
						store.commit('deleteFromUploadingCollection', {
							actionName,
							data: {
								id: updateMessageData.id,
							},
						});
					}
				});

				const preparedUpdateMessagesData = updateMessagesData.filter((updateMessageData) => {
					const storedMessage = store.state.collection[updateMessageData.id];

					return !isEqual(storedMessage, mergeImmutable(storedMessage, updateMessageData.fields));
				});

				const data = {
					messageList: preparedUpdateMessagesData,
				};

				store.commit('update', {
					actionName,
					data,
				});

				await store.dispatch('personalPinModel/updateMessages', data);

				return store.dispatch('pinModel/updateMessages', data);
			},

			/** @function messagesModel/updateParams */
			updateParams: async (store, { id, params }) => {
				if (!store.state.collection[id])
				{
					return null;
				}

				const { params: formatedParams } = validate({ params });
				const { params: storedParams } = store.state.collection[id];

				if (!Type.isPlainObject(storedParams))
				{
					return store.dispatch('update', {
						id,
						fields: {
							params,
						},
						skipCheckEquality: true,
					});
				}

				let needUpdateMessage = false;
				for (const [paramName, value] of Object.entries(formatedParams))
				{
					if (!isEqual(value, storedParams[paramName]))
					{
						needUpdateMessage = true;
						break;
					}
				}

				if (needUpdateMessage)
				{
					return store.dispatch('update', {
						id,
						fields: {
							params,
						},
						skipCheckEquality: true,
					});
				}

				return null;
			},

			/** @function messagesModel/deleteByChatId */
			deleteByChatId: (store, payload) => {
				const chatId = parseInt(payload.chatId, 10);
				store.dispatch('pinModel/deleteMessagesByChatId', { chatId });
				store.dispatch('personalPinModel/deleteMessagesByChatId', { chatId });
				store.dispatch('blockModel/deleteByChatId', { chatId });

				store.commit('deleteByChatId', {
					actionName: 'deleteByChatId',
					data: {
						chatId,
					},
				});
			},

			/** @function messagesModel/deleteByIdList */
			deleteByIdList: async (store, payload) => {
				const { idList } = payload;

				const filesGroupedByChatId = {};

				idList.forEach((messageId) => {
					const message = store.getters.getById(messageId);
					if (message?.chatId)
					{
						const fileIds = store.state.collection[messageId].files || [];
						if (!filesGroupedByChatId[message.chatId])
						{
							filesGroupedByChatId[message.chatId] = [];
						}
						filesGroupedByChatId[message.chatId].push(...fileIds);
					}

					if (store.getters.isUploadingMessage(messageId))
					{
						store.commit('deleteFromUploadingCollection', {
							actionName: 'delete',
							data: {
								id: messageId,
								chatId: store.state.collection[messageId].chatId,
							},
						});
					}
				});

				store.commit('delete', {
					actionName: 'deleteByIdList',
					data: {
						messageIdList: idList,
					},
				});

				await store.dispatch('blockModel/deleteByIdList', { idList });

				if (!isEmpty(filesGroupedByChatId))
				{
					await store.dispatch('sidebarModel/sidebarFilesModel/deleteFilesGroupedByChatId', { filesGroupedByChatId });
				}

				await store.dispatch('pinModel/deleteMessagesByIdList', { idList });
				await store.dispatch('personalPinModel/deleteMessagesByIdList', { idList });
			},

			/** @function messagesModel/delete */
			delete: async (store, payload) => {
				const { id } = payload;

				store.dispatch('pinModel/deleteMessage', { id });
				store.dispatch('personalPinModel/deleteMessagesByIdList', { idList: [id] });
				store.dispatch('blockModel/delete', { messageId: id });

				if (store.getters.isUploadingMessage(id))
				{
					store.commit('deleteFromUploadingCollection', {
						actionName: 'delete',
						data: {
							id,
							chatId: store.state.collection[id].chatId,
						},
					});
				}

				const filesGroupedByChatId = {};
				const message = store.getters.getById(id);
				if (message?.chatId)
				{
					const fileIds = store.state.collection[id].files || [];
					if (!filesGroupedByChatId[message.chatId])
					{
						filesGroupedByChatId[message.chatId] = [];
					}
					filesGroupedByChatId[message.chatId].push(...fileIds);
				}

				if (!isEmpty(filesGroupedByChatId))
				{
					await store.dispatch('sidebarModel/sidebarFilesModel/deleteFilesGroupedByChatId', { filesGroupedByChatId });
				}

				store.commit('delete', {
					actionName: 'delete',
					data: {
						messageIdList: [id],
					},
				});
			},

			/** @function messagesModel/readMessages */
			readMessages: (store, { chatId, messageIds, exact = false }) => {
				if (!store.state.chatCollection[chatId])
				{
					return 0;
				}

				const chatMessages = [...store.state.chatCollection[chatId]].map((messageId) => {
					return store.state.collection[messageId];
				});

				let messagesToReadCount = 0;

				let maxMessageId = 0;
				messageIds.forEach((messageId) => {
					if (maxMessageId < messageId)
					{
						maxMessageId = messageId;
					}
				});

				const messageIdsToView = messageIds.filter((messageId) => {
					const message = store.state.collection[messageId];
					if (!message)
					{
						return false;
					}

					return !message.viewed;
				});
				/** @type {Set<number>} */
				const uniqueMessageIdsToView = new Set(messageIdsToView);
				// exact (Feed->IM exact read): clear unread for EXACTLY the given messages,
				// no sweep up to max(ID) — other unread (including human messages) stays untouched.
				// Without the flag — prior behavior (range up to max), graceful degradation for old backend.
				const exactIds = exact ? new Set(messageIds) : null;
				const uniqueMessageIdsToRead = new Set();
				chatMessages.forEach((chatMessage) => {
					if (!chatMessage.unread)
					{
						return;
					}

					const shouldRead = exact
						? exactIds.has(chatMessage.id)
						: chatMessage.id <= maxMessageId;
					if (shouldRead)
					{
						messagesToReadCount++;
						uniqueMessageIdsToRead.add(chatMessage.id);
					}
				});

				const messageIdsToViewAndRead = [];
				[...uniqueMessageIdsToView].forEach((messageId) => {
					if (uniqueMessageIdsToRead.has(messageId))
					{
						messageIdsToViewAndRead.push(messageId);
						uniqueMessageIdsToView.delete(messageId);
						uniqueMessageIdsToRead.delete(messageId);
					}
				});

				[...uniqueMessageIdsToRead].forEach((messageId) => {
					if (!store.state.collection[messageId])
					{
						logger.warn('MessageModel.readMessages error: update only unread a missing message', messageId, chatId, messageIds);

						return;
					}

					store.commit('update', {
						actionName: 'readMessages',
						data: {
							id: messageId,
							fields: {
								unread: false,
							},
						},
					});
				});

				[...uniqueMessageIdsToView].forEach((messageId) => {
					if (!store.state.collection[messageId])
					{
						logger.warn('MessageModel.readMessages error: update only viewed a missing message', messageId, chatId, messageIds);

						return;
					}

					store.commit('update', {
						actionName: 'readMessages',
						data: {
							id: messageId,
							fields: {
								viewed: true,
							},
						},
					});
				});

				messageIdsToViewAndRead.forEach((messageId) => {
					if (!store.state.collection[messageId])
					{
						logger.warn('MessageModel.readMessages error: update viewed and unread a missing message', messageId, chatId, messageIds);

						return;
					}

					store.commit('update', {
						actionName: 'readMessages',
						data: {
							id: messageId,
							fields: {
								viewed: true,
								unread: false,
							},
						},
					});
				});

				return messagesToReadCount;
			},

			/** @function messagesModel/setViewedByOthers */
			setViewedByOthers: (store, { messageIds }) => {
				messageIds.forEach((id) => {
					const message = store.state.collection[id];
					if (!message)
					{
						return;
					}

					const isOwnMessage = message.authorId === MessengerParams.getUserId();
					if (!isOwnMessage || message.viewedByOthers)
					{
						return;
					}

					store.commit('update', {
						actionName: 'setViewedByOthers',
						data: {
							id,
							fields: {
								viewedByOthers: true,
							},
						},
					});
				});
			},

			/** @function messagesModel/updateLoadTextProgress */
			updateLoadTextProgress(store, payload) {
				const message = store.state.collection[payload.id];
				if (!message)
				{
					return;
				}

				const { loadText: currentLoadText, uploadFileId: currentUploadFileId } = message;
				if (currentLoadText === payload.loadText && currentUploadFileId === payload.uploadFileId)
				{
					return;
				}

				store.commit('update', {
					actionName: 'updateLoadTextProgress',
					data: {
						id: payload.id,
						fields: { loadText: payload.loadText, uploadFileId: payload.uploadFileId },
					},
				});
			},

			/** @function messagesModel/notifyVideoProcessingProgress */
			notifyVideoProcessingProgress(store, payload)
			{
				const message = store.state.collection[payload.id];
				if (!message)
				{
					return;
				}

				store.commit('update', {
					actionName: 'notifyVideoProcessingProgress',
					data: {
						id: payload.id,
						fields: {},
						text: payload.text,
						uploadFileId: payload.uploadFileId,
					},
				});
			},

			/** @function messagesModel/setPlayingState */
			setPlayingState(store, payload)
			{
				const message = store.state.collection[payload.id];
				if (!message)
				{
					return;
				}

				const fieldsToUpdate = {};
				if (!Type.isUndefined(payload.isPlaying))
				{
					fieldsToUpdate.isPlaying = payload.isPlaying;
				}

				if (!Type.isUndefined(payload.playingTime))
				{
					fieldsToUpdate.playingTime = payload.playingTime;
				}

				store.commit('update', {
					actionName: 'setPlayingState',
					data: {
						id: payload.id,
						fields: fieldsToUpdate,
					},
				});
			},
			/** @function messagesModel/deleteAttach */
			deleteAttach: (store, payload) => {
				const { messageId, attachId } = payload;

				/** @type {MessagesModelState} */
				const message = store.state.collection[messageId];

				if (!Type.isArray(message?.attach))
				{
					return;
				}

				const attach = message.attach.filter((attachItem) => {
					return attachItem.id !== attachId;
				});

				store.commit('update', {
					actionName: 'deleteAttach',
					data: {
						id: messageId,
						fields: {
							attach,
							richLinkId: null,
						},
					},
				});
			},

			/** @function messagesModel/deleteTemporaryMessage */
			deleteTemporaryMessage: (store, payload) => {
				const { id } = payload;
				if (!Type.isNumber(id) && !Type.isStringFilled(id))
				{
					return false;
				}

				if (!store.state.temporaryMessages[id])
				{
					return false;
				}

				store.commit('deleteTemporaryMessage', {
					actionName: 'deleteTemporaryMessage',
					data: {
						id,
					},
				});

				return true;
			},

			/** @function messagesModel/deleteTemporaryMessages */
			deleteTemporaryMessages: (store, payload) => {
				const { ids } = payload;
				if (!Type.isArray(ids) && !Type.isArrayFilled(ids))
				{
					return false;
				}

				store.commit('deleteTemporaryMessages', {
					actionName: 'deleteTemporaryMessages',
					data: {
						ids,
					},
				});

				return true;
			},

			/** @function messagesModel/disableKeyboardByMessageId */
			disableKeyboardByMessageId: (store, { id, buttonId }) => {
				/** @type {MessagesModelState} */
				const message = store.state.collection[id];
				if (!message)
				{
					return;
				}

				const isClicked = (button) => (
					button.command === buttonId.command
					&& button.commandParams === buttonId.commandParams
				);

				const keyboard = message.keyboard.map((button) => {
					if (button.block === false && !isClicked(button))
					{
						return button;
					}

					button.disabled = true;

					return button;
				});

				store.commit('update', {
					actionName: 'disableKeyboardByMessageId',
					data: {
						id,
						fields: {
							keyboard,
						},
					},
				});
			},

			/** @function messagesModel/clearChatCollection */
			clearChatCollection: async (store, payload) => {
				const { chatId } = payload;
				if (!Type.isNumber(chatId))
				{
					return;
				}

				await store.dispatch('blockModel/deleteByChatId', { chatId });

				store.commit('clearCollection', {
					actionName: 'clearChatCollection',
					data: {
						chatId,
					},
				});
			},

			/** @function messagesModel/interruptTaskAnimationMessage */
			interruptTaskAnimationMessages: (store, { chatId }) => {
				const userId = MessengerParams.getUserId();
				const messages = store.getters.getByChatId(chatId);

				// This ensures we only stop animation for messages
				// that can be transcribed and have triggered AI task creation animation.
				const toInterrupt = messages.filter((message) => {
					if (
						message.authorId !== userId
						|| !Type.isArrayFilled(message.files)
						|| message.files.length !== 1
						|| !Type.isPlainObject(message.visualState)
						|| message.visualState.aiTaskStatus === AiTasksStatusType.animationInterrupted
					)
					{
						return false;
					}

					const fileId = message.files[0];
					const file = store.rootGetters['filesModel/getById'](fileId);

					return file
						&& (file.type === FileType.audio || file.type === FileType.video)
						&& file.isTranscribable === true;
				});

				if (toInterrupt.length === 0)
				{
					return;
				}

				const updateList = toInterrupt.map((message) => ({
					id: message.id,
					visualState: { aiTaskStatus: AiTasksStatusType.animationInterrupted },
				}));

				store.dispatch('updateList', { messageList: updateList, actionName: 'updateVisualState' });
			},
		},
		mutations: {
			/**
			 * @param state
			 * @param {MutationPayload<MessagesSetChatCollectionData, MessagesSetChatCollectionActions>} payload
			 */
			setChatCollection: (state, payload) => {
				logger.log('messagesModel: setChatCollection mutation', payload);

				const {
					messageList,
				} = payload.data;

				messageList.forEach((message) => {
					if (!state.chatCollection[message.chatId])
					{
						state.chatCollection[message.chatId] = new Set();
					}
					state.chatCollection[message.chatId].add(message.id);
				});
			},

			/**
			 * @param state
			 * @param {MutationPayload<MessagesStoreData, MessagesStoreActions>} payload
			 */
			store: (state, payload) => {
				logger.log('messagesModel: store mutation', payload);

				const {
					messageList,
				} = payload.data;

				messageList.forEach((message) => {
					message.params = { ...messageDefaultElement.params, ...message.params };

					state.collection[message.id] = message;
				});
			},

			/**
			 * @param state
			 * @param {MutationPayload<MessagesSetFromPushData, MessagesSetFromPushActions>} payload
			 */
			setFromPush: (state, payload) => {
				logger.log('messagesModel: setFromPush mutation', payload);

				const { messageList } = payload.data;

				for (const message of messageList)
				{
					state.collection[message.id] = message;
				}
			},

			/**
			 * @param state
			 * @param {MutationPayload<MessagesSetTemporaryMessagesData, MessagesSetTemporaryMessagesActions>} payload
			 */
			setTemporaryMessages: (state, payload) => {
				logger.log('messagesModel: setTemporaryMessages mutation', payload);

				const {
					messageList,
				} = payload.data;

				messageList.forEach((message) => {
					message.params = { ...messageDefaultElement.params, ...message.params };

					state.temporaryMessages[message.id] = message;
				});
			},

			/**
			 * @param state
			 * @param {MutationPayload<MessagesUpdateWithIdData, MessagesUpdateWithIdActions>} payload
			 */
			updateWithId: (state, payload) => {
				logger.log('messagesModel: updateWithId mutation', payload);

				const {
					id,
					fields,
				} = payload.data;
				const currentMessage = { ...state.collection[id] };

				delete state.collection[id];
				state.collection[fields.id] = mergeImmutable(currentMessage, fields, { sending: false });

				if (state.chatCollection[currentMessage.chatId].has(id))
				{
					state.chatCollection[currentMessage.chatId].delete(id);
				}

				state.chatCollection[currentMessage.chatId].add(fields.id);
			},

			/**
			 * @param state
			 * @param {MutationPayload<MessagesUpdateData, MessagesUpdateActions>} payload
			 */
			update: (state, payload) => {
				logger.log('messagesModel: update mutation', payload);

				if (Type.isArrayFilled(payload.data.messageList))
				{
					payload.data.messageList.forEach((messages) => {
						state.collection[messages.id] = mergeImmutable(state.collection[messages.id], messages.fields);
					});
				}
				else
				{
					const {
						id,
						fields,
					} = payload.data;

					state.collection[id] = mergeImmutable(state.collection[id], fields);
				}
			},

			/**
			 * @param state
			 * @param {MutationPayload<MessagesDeleteData, MessagesDeleteActions>} payload
			 */
			delete: (state, payload) => {
				logger.log('messagesModel: delete mutation', payload);
				const { messageIdList } = payload.data;

				messageIdList.forEach((messageId) => {
					const message = state.collection[messageId];
					if (!message)
					{
						return;
					}

					const { chatId } = message;
					if (Type.isSet(state.chatCollection[chatId]))
					{
						state.chatCollection[chatId].delete(messageId);
					}

					delete state.collection[messageId];
				});
			},

			/**
			 * @param state
			 * @param {MutationPayload<MessagesDeleteByChatIdData, MessagesDeleteByChatIdActions>} payload
			 */
			deleteByChatId: (state, payload) => {
				logger.log('messagesModel: deleteByChatId mutation', payload);
				const {
					chatId,
				} = payload.data;

				delete state.chatCollection[chatId];
				Object.entries(state.collection).forEach(([messageId, message]) => {
					if (message.chatId === chatId)
					{
						delete state.collection[messageId];
					}
				});
			},

			/**
			 * @param state
			 * @param {MutationPayload<MessagesDeleteTemporaryMessageData, MessagesDeleteTemporaryMessageActions>} payload
			 */
			deleteTemporaryMessage: (state, payload) => {
				logger.log('messagesModel: deleteTemporaryMessage mutation', payload);
				const {
					id,
				} = payload.data;

				delete state.temporaryMessages[id.toString()];
			},

			/**
			 * @param state
			 * @param {MutationPayload<MessagesDeleteTemporaryMessagesData, MessagesDeleteTemporaryMessagesActions>} payload
			 */
			deleteTemporaryMessages: (state, payload) => {
				logger.log('messagesModel: deleteTemporaryMessages mutation', payload);
				const {
					ids,
				} = payload.data;

				ids.forEach((id) => delete state.temporaryMessages[id.toString()]);
			},

			/**
			 * @param state
			 * @param {MutationPayload<MessagesClearCollectionData, MessagesClearCollectionActions>} payload
			 */
			clearCollection: (state, payload) => {
				logger.log('messagesModel: clear collection mutation', payload.data.chatId);
				const {
					chatId,
				} = payload.data;

				state.chatCollection[chatId] = new Set();
			},

			/**
			 * @param state
			 * @param {MutationPayload<MessagesSetHistoryBorderData, MessagesSetHistoryBorderActions>} payload
			 */
			setHistoryBorder: (state, payload) => {
				logger.log('messagesModel: setHistoryBorder mutation', payload);
				const { chatId, border } = payload.data;

				state.historyBorderCollection[chatId] = Math.max(state.historyBorderCollection[chatId] ?? 0, border);
			},

			/**
			 * @param state
			 * @param {MutationPayload<MessagesAddToUploadingCollectionData, MessagesAddToUploadingCollectionActions>} payload
			 */
			addToUploadingCollection: (state, payload) => {
				logger.log('messagesModel: addToUploadingCollection mutation', payload);

				const { id } = payload.data;

				state.uploadingMessageCollection.add(id);
			},

			/**
			 * @param state
			 * @param {MutationPayload<
			 * MessagesDeleteFromUploadingCollectionData,
			 * MessagesDeleteFromUploadingCollectionActions
			 * >} payload
			 */
			deleteFromUploadingCollection: (state, payload) => {
				logger.log('messagesModel: deleteFromUploadingCollection mutation', payload);

				const { id } = payload.data;

				state.uploadingMessageCollection.delete(id);
			},
		},
	};

	/**
	 * The name of the parent of a discussion is not kept in the base: it is resolved by the server for
	 * each reader on every read of the feed. A row read back from the base therefore carries no name,
	 * and putting it into the collection as it is would blank a name the server has already resolved in
	 * this session. Blanking belongs to a read of the feed alone, exactly as it does for a pull event.
	 *
	 * @see MessagePullHandler.withKnownForwardTitle
	 * @param {?MessagesModelState} storedElement
	 * @param {MessagesModelState} element
	 * @return {MessagesModelState}
	 */
	function withKnownForwardTitle(storedElement, element)
	{
		const { forward } = element;
		if (!Type.isPlainObject(forward) || !forward.id || Type.isStringFilled(forward.chatTitle))
		{
			return element;
		}

		const knownTitle = storedElement?.forward?.chatTitle;
		if (!Type.isStringFilled(knownTitle))
		{
			return element;
		}

		return { ...element, forward: { ...forward, chatTitle: knownTitle } };
	}

	/**
	 * Two schemes of a temporary identifier live in the model at once, and both must be skipped by a
	 * traversal that reads authorship: an unsent message of the user under the UUID scheme would
	 * otherwise close the conversation.
	 *
	 * @param {number|string} messageId
	 * @return {boolean}
	 */
	function isTemporaryId(messageId)
	{
		const id = messageId.toString();

		return id.startsWith(TEMPORARY_MESSAGE_PREFIX) || Uuid.isV4(id);
	}

	/**
	 * A service record comes with author 0 and is not a human. A user the model does not know is
	 * treated as a human: the traversal must stop rather than run over the conversation boundary.
	 *
	 * @param {number} authorId
	 * @param {MessengerCoreStore['getters']} rootGetters
	 * @return {boolean}
	 */
	function isHumanAuthor(authorId, rootGetters)
	{
		if (!Type.isInteger(authorId) || authorId <= 0)
		{
			return false;
		}

		return rootGetters['usersModel/getById'](authorId)?.bot !== true;
	}

	/**
	 * @param {RawMessage | MessagesModelState} rawMessage
	 * @return {MessagesModelState}
	 */
	function prepareMessage(rawMessage)
	{
		return { ...messageDefaultElement, ...validate(rawMessage) };
	}

	/**
	 * @param {Record<number, number>} historyBorderCollection the last message a cleanup hid, by chat
	 * @param {number} chatId
	 * @param {MessageId} messageId
	 * @return {boolean}
	 */
	function isBehindHistoryBorder(historyBorderCollection, chatId, messageId)
	{
		const border = historyBorderCollection[chatId];

		return Type.isNumber(border) && Type.isNumber(messageId) && messageId <= border;
	}

	/**
	 * A response on its way when the history was cleared still carries the removed messages, and a
	 * page prepared before the clear is drawn after it. Written back, they would come up again, and
	 * MessageWriter would keep them in the local database, where nothing takes them down any more:
	 * so every write path drops what is behind the border before it stores anything. The raw messages
	 * come back alongside the prepared ones because the blocks are read from the raw form, and a
	 * dropped message must leave no block behind either.
	 *
	 * @param {Record<number, number>} historyBorderCollection
	 * @param {Array<RawMessage | MessagesModelState>} rawMessages
	 * @param {(rawMessage: RawMessage | MessagesModelState) => MessagesModelState} prepare
	 * @return {{ rawMessages: Array<RawMessage | MessagesModelState>, messages: Array<MessagesModelState> }}
	 */
	function keepAboveHistoryBorder(historyBorderCollection, rawMessages, prepare)
	{
		const kept = { rawMessages: [], messages: [] };
		for (const rawMessage of rawMessages)
		{
			const message = prepare(rawMessage);
			if (isBehindHistoryBorder(historyBorderCollection, message.chatId, message.id))
			{
				continue;
			}

			kept.rawMessages.push(rawMessage);
			kept.messages.push(message);
		}

		return kept;
	}

	function sortCollection(a, b)
	{
		if (Uuid.isV4(a.id) || Uuid.isV4(b.id))
		{
			return a.date.getTime() - b.date.getTime();
		}

		return a.id - b.id;
	}

	module.exports = { messagesModel };
});
