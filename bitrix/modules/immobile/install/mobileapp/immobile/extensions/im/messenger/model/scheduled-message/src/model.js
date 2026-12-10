/* eslint-disable no-param-reassign */

/**
 * @module im/messenger/model/scheduled-message/src/model
 */
jn.define('im/messenger/model/scheduled-message/src/model', (require, exports, module) => {
	const { Type } = require('type');
	const {
		scheduledMessageDefaultElement,
		scheduledMessageChatDefaultElement,
		scheduledMessagePresenceDefaultElement,
	} = require('im/messenger/model/scheduled-message/src/default-element');
	const { validate } = require('im/messenger/model/scheduled-message/src/validator');

	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const logger = getLoggerWithContext('model--scheduled-message', 'ScheduledMessageModel');

	/**
	 * @type {ScheduledMessageMessengerModel}
	 */
	const scheduledMessageModel = {
		namespaced: true,

		state: () => ({
			collection: {},
		}),

		getters: {
			/**
			 * @return {Array<ScheduledMessageModelState>}
			 */
			getByChatId: (state) => (chatId) => {
				const chat = state.collection[chatId];
				if (!chat)
				{
					return [];
				}

				return sortBySendAt(Object.values(chat.items));
			},

			/**
			 * @return {ScheduledMessageModelState|null}
			 */
			getById: (state) => (id) => {
				const chatId = findChatIdByItemId(state.collection, id);

				return chatId === null ? null : state.collection[chatId].items[id];
			},

			/**
			 * @return {boolean}
			 */
			hasNextPage: (state) => (chatId) => {
				return Boolean(state.collection[chatId]?.hasNextPage);
			},

			/**
			 * @return {boolean}
			 */
			isChatLoaded: (state) => (chatId) => {
				return Boolean(state.collection[chatId]?.isChatLoaded);
			},

			/**
			 * @return {number}
			 */
			getSize: (state) => (chatId) => {
				const chat = state.collection[chatId];

				return chat ? Object.keys(chat.items).length : 0;
			},

			/**
			 * @return {ScheduledMessageCursor|null}
			 */
			getCursor: (state) => (chatId) => {
				return state.collection[chatId]?.cursor ?? null;
			},

			/**
			 * @return {ScheduledMessagePresenceState}
			 */
			getPresence: (state) => (chatId) => {
				return pickPresence(state.collection[chatId] ?? scheduledMessagePresenceDefaultElement());
			},

			/**
			 * The presence record wins: a create after the page knows more than the page. A loaded
			 * list answers only without a record, and counts failed items too, as the server does.
			 *
			 * @return {boolean}
			 */
			hasScheduledMessages: (state) => (chatId) => {
				const chat = state.collection[chatId];
				if (!chat)
				{
					return false;
				}

				if (chat.hasScheduled !== null)
				{
					return chat.hasScheduled === true;
				}

				if (chat.isChatLoaded)
				{
					return Object.keys(chat.items).length > 0 || chat.hasNextPage;
				}

				return false;
			},
		},

		actions: {
			/**
			 * Lays out the first page: replaces the chat collection as a whole, together with the
			 * cursor and both flags. The page also writes the presence record, stamped with the moment
			 * of the write, and moves the epoch: an answer to a check sent before the page is dropped.
			 *
			 * @param {MessengerStore<ScheduledMessageMessengerModel>} store
			 * @param {ScheduledMessageSetPayload} payload
			 */
			set: (store, payload) => {
				const chatId = payload?.chatId;
				if (!isValidId(chatId))
				{
					return;
				}

				const cursor = prepareCursor(payload.cursor);
				const items = prepareItems(payload.scheduledMessages, chatId);
				const hasNextPage = cursor !== null;

				store.commit('set', {
					actionName: 'set',
					data: {
						chatId,
						items,
						cursor,
						hasNextPage,
						hasScheduled: Object.keys(items).length > 0 || hasNextPage,
						checkedAt: Date.now(),
						checkedGeneration: getConnectionGeneration(store),
					},
				});
			},

			/**
			 * @param {MessengerStore<ScheduledMessageMessengerModel>} store
			 * @param {ScheduledMessageSetPayload} payload
			 */
			setFromPagination: (store, payload) => {
				const chatId = payload?.chatId;
				if (!isValidId(chatId) || !store.state.collection[chatId]?.isChatLoaded)
				{
					return;
				}

				const cursor = prepareCursor(payload.cursor);

				store.commit('setFromPagination', {
					actionName: 'setFromPagination',
					data: {
						chatId,
						items: prepareItems(payload.scheduledMessages, chatId),
						cursor,
						hasNextPage: cursor !== null,
					},
				});
			},

			/**
			 * Puts a single item into a loaded chat, replacing the item with the same identifier.
			 * A chat nobody has loaded stays untouched: a lone item in a list that was never read
			 * from the server would look like the whole list.
			 *
			 * @param {MessengerStore<ScheduledMessageMessengerModel>} store
			 * @param {ScheduledMessageAddPayload} payload
			 */
			add: (store, payload) => {
				const item = prepareItem(payload?.scheduledMessage);
				if (!item || !isValidId(item.chatId))
				{
					return;
				}

				if (!store.state.collection[item.chatId]?.isChatLoaded)
				{
					return;
				}

				store.commit('add', {
					actionName: 'add',
					data: {
						chatId: item.chatId,
						item,
					},
				});
			},

			/**
			 * @param {MessengerStore<ScheduledMessageMessengerModel>} store
			 * @param {ScheduledMessageUpdatePayload} payload
			 */
			update: (store, payload) => {
				const id = payload?.id;
				if (!isValidId(id))
				{
					return;
				}

				const chatId = findChatIdByItemId(store.state.collection, id);
				if (chatId === null)
				{
					return;
				}

				// identity fields address the item and never travel inside a partial update
				const fields = validate(payload.fields);
				delete fields.id;
				delete fields.chatId;

				if (Object.keys(fields).length === 0)
				{
					return;
				}

				store.commit('update', {
					actionName: 'update',
					data: {
						chatId,
						id,
						fields,
					},
				});
			},

			/**
			 * @param {MessengerStore<ScheduledMessageMessengerModel>} store
			 * @param {ScheduledMessageDeletePayload} payload
			 */
			delete: (store, payload) => {
				const id = payload?.id;
				if (!isValidId(id))
				{
					return;
				}

				const chatId = findChatIdByItemId(store.state.collection, id);
				if (chatId === null)
				{
					return;
				}

				store.commit('delete', {
					actionName: 'delete',
					data: {
						chatId,
						id,
					},
				});

				const chat = store.state.collection[chatId];
				store.commit('touchPresence', {
					actionName: 'delete',
					data: {
						chatId,
						hasScheduled: Object.keys(chat.items).length > 0 || chat.hasNextPage,
						checkedAt: Date.now(),
						checkedGeneration: getConnectionGeneration(store),
					},
				});
			},

			/**
			 * @param {MessengerStore<ScheduledMessageMessengerModel>} store
			 * @param {ScheduledMessageClearPayload} payload
			 */
			clearByChatId: (store, payload) => {
				const chatId = payload?.chatId;
				if (!isValidId(chatId) || !store.state.collection[chatId])
				{
					return;
				}

				store.commit('clearByChatId', {
					actionName: 'clearByChatId',
					data: { chatId },
				});
			},

			/**
			 * Lays an answer of the server out, unless something else wrote the presence of the chat
			 * after the request was sent.
			 *
			 * @param {MessengerStore<ScheduledMessageMessengerModel>} store
			 * @param {ScheduledMessageSetPresencePayload} payload
			 * @return {boolean} whether the answer was written
			 */
			setPresence: (store, payload) => {
				const chatId = payload?.chatId;
				if (
					!isValidId(chatId)
					|| !Type.isBoolean(payload.hasScheduled)
					|| !Type.isNumber(payload.epoch)
					|| !Type.isNumber(payload.checkedAt)
					|| !Type.isNumber(payload.checkedGeneration)
				)
				{
					return false;
				}

				const currentEpoch = store.state.collection[chatId]?.epoch ?? 0;
				if (payload.epoch !== currentEpoch)
				{
					return false;
				}

				// "no" is the whole list of the server, as an empty first page: a loaded list keeps no
				// item deleted without an event, which a later delete would count as present again
				if (payload.hasScheduled === false && store.state.collection[chatId]?.isChatLoaded)
				{
					store.commit('set', {
						actionName: 'set',
						data: {
							chatId,
							items: {},
							cursor: null,
							hasNextPage: false,
							hasScheduled: false,
							checkedAt: payload.checkedAt,
							checkedGeneration: payload.checkedGeneration,
						},
					});

					return true;
				}

				store.commit('setPresence', {
					actionName: 'setPresence',
					data: {
						chatId,
						hasScheduled: payload.hasScheduled,
						checkedAt: payload.checkedAt,
						checkedGeneration: payload.checkedGeneration,
					},
				});

				return true;
			},

			/**
			 * A write that is not an answer of the server: an event or a local action. It moves the
			 * epoch, so an answer still in flight is dropped.
			 *
			 * @param {MessengerStore<ScheduledMessageMessengerModel>} store
			 * @param {ScheduledMessageTouchPresencePayload} payload
			 */
			touchPresence: (store, payload) => {
				const chatId = payload?.chatId;
				const hasScheduled = payload?.hasScheduled;
				if (!isValidId(chatId) || !(Type.isUndefined(hasScheduled) || isPresenceValue(hasScheduled)))
				{
					return;
				}

				const data = { chatId };
				if (Type.isBoolean(hasScheduled))
				{
					data.hasScheduled = hasScheduled;
					data.checkedAt = Type.isNumber(payload.at) ? payload.at : Date.now();
					data.checkedGeneration = Type.isNumber(payload.generation)
						? payload.generation
						: getConnectionGeneration(store)
					;
				}
				else if (Type.isNull(hasScheduled))
				{
					const noValue = scheduledMessagePresenceDefaultElement();
					data.hasScheduled = noValue.hasScheduled;
					data.checkedAt = noValue.checkedAt;
					data.checkedGeneration = noValue.checkedGeneration;
				}

				store.commit('touchPresence', {
					actionName: 'touchPresence',
					data,
				});
			},

			/**
			 * A delete that names no chat: every yes may be wrong now and turns into no value.
			 *
			 * @param {MessengerStore<ScheduledMessageMessengerModel>} store
			 */
			resetPresence: (store) => {
				store.commit('resetPresence', {
					actionName: 'resetPresence',
					data: {},
				});
			},
		},

		mutations: {
			/**
			 * @param state
			 * @param {MutationPayload<ScheduledMessageFirstPageData, ScheduledMessageSetAction>} payload
			 */
			set: (state, payload) => {
				logger.log('set mutation', payload);
				const {
					chatId,
					items,
					cursor,
					hasNextPage,
					hasScheduled,
					checkedAt,
					checkedGeneration,
				} = payload.data;
				const epoch = state.collection[chatId]?.epoch ?? 0;

				state.collection[chatId] = {
					...scheduledMessageChatDefaultElement(),
					items,
					cursor,
					hasNextPage,
					isChatLoaded: true,
					hasScheduled,
					checkedAt,
					checkedGeneration,
					epoch: epoch + 1,
				};
			},

			/**
			 * @param state
			 * @param {MutationPayload<ScheduledMessagePageData, ScheduledMessageSetFromPaginationAction>} payload
			 */
			setFromPagination: (state, payload) => {
				logger.log('setFromPagination mutation', payload);
				const { chatId, items, cursor, hasNextPage } = payload.data;

				const chat = state.collection[chatId];
				if (!chat)
				{
					return;
				}

				state.collection[chatId] = {
					...chat,
					items: { ...chat.items, ...items },
					cursor,
					hasNextPage,
				};
			},

			/**
			 * @param state
			 * @param {MutationPayload<ScheduledMessageAddData, ScheduledMessageAddAction>} payload
			 */
			add: (state, payload) => {
				logger.log('add mutation', payload);
				const { chatId, item } = payload.data;

				const chat = state.collection[chatId];
				if (!chat)
				{
					return;
				}

				state.collection[chatId] = {
					...chat,
					items: { ...chat.items, [item.id]: item },
				};
			},

			/**
			 * @param state
			 * @param {MutationPayload<ScheduledMessageUpdateData, ScheduledMessageUpdateAction>} payload
			 */
			update: (state, payload) => {
				logger.log('update mutation', payload);
				const { chatId, id, fields } = payload.data;

				const chat = state.collection[chatId];
				const item = chat?.items[id];
				if (!item)
				{
					return;
				}

				state.collection[chatId] = {
					...chat,
					items: { ...chat.items, [id]: { ...item, ...fields } },
				};
			},

			/**
			 * @param state
			 * @param {MutationPayload<ScheduledMessageDeleteData, ScheduledMessageDeleteAction>} payload
			 */
			delete: (state, payload) => {
				logger.log('delete mutation', payload);
				const { chatId, id } = payload.data;

				const chat = state.collection[chatId];
				if (!chat?.items[id])
				{
					return;
				}

				const items = { ...chat.items };
				delete items[id];

				state.collection[chatId] = { ...chat, items };
			},

			/**
			 * @param state
			 * @param {MutationPayload<ScheduledMessageClearData, ScheduledMessageClearAction>} payload
			 */
			clearByChatId: (state, payload) => {
				logger.log('clearByChatId mutation', payload);
				const { chatId } = payload.data;
				const epoch = state.collection[chatId]?.epoch ?? 0;

				state.collection[chatId] = {
					...scheduledMessageChatDefaultElement(),
					epoch: epoch + 1,
				};
			},

			/**
			 * @param state
			 * @param {MutationPayload<ScheduledMessageSetPresenceData, ScheduledMessageSetPresenceAction>} payload
			 */
			setPresence: (state, payload) => {
				logger.log('setPresence mutation', payload);
				const { chatId, hasScheduled, checkedAt, checkedGeneration } = payload.data;

				state.collection[chatId] = {
					...(state.collection[chatId] ?? scheduledMessageChatDefaultElement()),
					hasScheduled,
					checkedAt,
					checkedGeneration,
				};
			},

			/**
			 * @param state
			 * @param {MutationPayload<ScheduledMessageTouchPresenceData, ScheduledMessageTouchPresenceAction>} payload
			 */
			touchPresence: (state, payload) => {
				logger.log('touchPresence mutation', payload);
				const { chatId, ...fields } = payload.data;
				const chat = state.collection[chatId] ?? scheduledMessageChatDefaultElement();

				state.collection[chatId] = {
					...chat,
					...fields,
					epoch: chat.epoch + 1,
				};
			},

			/**
			 * @param state
			 * @param {MutationPayload<{}, ScheduledMessageResetPresenceAction>} payload
			 */
			resetPresence: (state, payload) => {
				logger.log('resetPresence mutation', payload);

				Object.entries(state.collection).forEach(([chatId, chat]) => {
					// a delete in a loaded chat is known by id, so the record of such a chat stays
					const isReset = chat.hasScheduled === true && !chat.isChatLoaded;
					const reset = isReset ? scheduledMessagePresenceDefaultElement() : {};

					state.collection[chatId] = {
						...chat,
						...reset,
						epoch: chat.epoch + 1,
					};
				});
			},
		},
	};

	/**
	 * @param {ScheduledMessagePresenceState} chat
	 * @return {ScheduledMessagePresenceState}
	 */
	function pickPresence(chat)
	{
		const { hasScheduled, checkedAt, checkedGeneration, epoch } = chat;

		return { hasScheduled, checkedAt, checkedGeneration, epoch };
	}

	/**
	 * @param {*} value
	 * @return {boolean}
	 */
	function isPresenceValue(value)
	{
		return Type.isBoolean(value) || Type.isNull(value);
	}

	/**
	 * @param {MessengerStore<ScheduledMessageMessengerModel>} store
	 * @return {number}
	 */
	function getConnectionGeneration(store)
	{
		return store.rootGetters['applicationModel/getConnectionGeneration']();
	}

	/**
	 * Order of the contract - `sendAt ASC, id ASC` - is rebuilt on read: rescheduling moves an item,
	 * and keeping the order inside mutations would cost more than sorting a page-sized list.
	 *
	 * @param {Array<ScheduledMessageModelState>} items
	 * @return {Array<ScheduledMessageModelState>}
	 */
	function sortBySendAt(items)
	{
		return items
			.map((item) => ({ item, sendAtTime: Date.parse(item.sendAt) || 0 }))
			.sort((a, b) => {
				return a.sendAtTime === b.sendAtTime
					? a.item.id - b.item.id
					: a.sendAtTime - b.sendAtTime;
			})
			.map(({ item }) => item);
	}

	/**
	 * @param {Array<Partial<ScheduledMessageModelState>>} scheduledMessages
	 * @param {number} chatId
	 * @return {Record<number, ScheduledMessageModelState>}
	 */
	function prepareItems(scheduledMessages, chatId)
	{
		const items = {};
		if (!Type.isArray(scheduledMessages))
		{
			return items;
		}

		scheduledMessages.forEach((rawItem) => {
			const item = prepareItem(rawItem, chatId);
			if (item)
			{
				items[item.id] = item;
			}
		});

		return items;
	}

	/**
	 * @param {Partial<ScheduledMessageModelState>} rawItem
	 * @param {number} [chatId] chat of the page the item came with, used when the item has none.
	 * @return {ScheduledMessageModelState|null}
	 */
	function prepareItem(rawItem, chatId = 0)
	{
		const fields = validate(rawItem);
		if (!isValidId(fields.id))
		{
			return null;
		}

		return {
			...scheduledMessageDefaultElement,
			chatId,
			...fields,
		};
	}

	/**
	 * The cursor of the contract is composite and travels back to the server as it came, so the
	 * model keeps it whole and never reads its parts.
	 *
	 * @param {ScheduledMessageCursor|null} cursor
	 * @return {ScheduledMessageCursor|null}
	 */
	function prepareCursor(cursor)
	{
		return Type.isPlainObject(cursor) ? cursor : null;
	}

	/**
	 * @param {Record<number, ScheduledMessageChatState>} collection
	 * @param {number} id
	 * @return {number|null}
	 */
	function findChatIdByItemId(collection, id)
	{
		for (const [chatId, chat] of Object.entries(collection))
		{
			if (chat.items[id])
			{
				return Number(chatId);
			}
		}

		return null;
	}

	/**
	 * @param {number} id
	 * @return {boolean}
	 */
	function isValidId(id)
	{
		return Type.isNumber(id) && id > 0;
	}

	module.exports = { scheduledMessageModel };
});
