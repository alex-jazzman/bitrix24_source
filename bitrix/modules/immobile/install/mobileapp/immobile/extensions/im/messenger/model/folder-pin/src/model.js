/* eslint-disable no-param-reassign */

/**
 * @module im/messenger/model/folder-pin/src/model
 */
jn.define('im/messenger/model/folder-pin/src/model', (require, exports, module) => {
	const { Type } = require('type');

	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const logger = getLoggerWithContext('model--folder-pin', 'FolderPinModel');

	/**
	 * Pins of the 'folder - chat' pair, mirroring the server storage. The general pin flag of a
	 * recent row lives in recentModel and keeps its own meaning. The model knows nothing about
	 * navigation tabs and never duplicates a folder pin into the general flag.
	 *
	 * @type {FolderPinModel}
	 */
	const folderPinModel = {
		namespaced: true,

		state: () => ({
			collection: {},
		}),

		getters: {
			/**
			 * @function folderPinModel/getChatIds
			 * @return {Array<number>}
			 */
			getChatIds: (state) => (folderId) => {
				const chatIds = state.collection[folderId];

				return chatIds ? [...chatIds] : [];
			},

			/**
			 * @function folderPinModel/isPinned
			 * @return {boolean}
			 */
			isPinned: (state) => (folderId, chatId) => {
				return state.collection[folderId]?.has(chatId) === true;
			},
		},

		actions: {
			/**
			 * @function folderPinModel/set
			 * @param {MessengerStore<FolderPinModel>} store
			 * @param {FolderPinSetData} payload
			 */
			set: (store, payload) => {
				commitSet(store, payload, 'set');
			},

			/**
			 * @function folderPinModel/setFromLocalDatabase
			 * @param {MessengerStore<FolderPinModel>} store
			 * @param {FolderPinSetData} payload
			 */
			setFromLocalDatabase: (store, payload) => {
				commitSet(store, payload, 'setFromLocalDatabase');
			},

			/**
			 * @function folderPinModel/add
			 * @param {MessengerStore<FolderPinModel>} store
			 * @param {FolderPinPairData} payload
			 */
			add: (store, payload) => {
				commitPair(store, payload, 'add');
			},

			/**
			 * @function folderPinModel/delete
			 * @param {MessengerStore<FolderPinModel>} store
			 * @param {FolderPinPairData} payload
			 */
			delete: (store, payload) => {
				commitPair(store, payload, 'delete');
			},
		},

		mutations: {
			/**
			 * @param state
			 * @param {MutationPayload<FolderPinSetData>} payload
			 */
			set: (state, payload) => {
				logger.log('folderPinModel set mutation', payload);
				const { folderId, chatIds } = payload.data;

				state.collection[folderId] = new Set(chatIds);
			},

			/**
			 * @param state
			 * @param {MutationPayload<FolderPinPairData>} payload
			 */
			add: (state, payload) => {
				logger.log('folderPinModel add mutation', payload);
				const { folderId, chatId } = payload.data;

				const chatIds = new Set(state.collection[folderId]);
				chatIds.add(chatId);
				state.collection[folderId] = chatIds;
			},

			/**
			 * @param state
			 * @param {MutationPayload<FolderPinPairData>} payload
			 */
			delete: (state, payload) => {
				logger.log('folderPinModel delete mutation', payload);
				const { folderId, chatId } = payload.data;

				if (state.collection[folderId]?.has(chatId) !== true)
				{
					return;
				}

				const chatIds = new Set(state.collection[folderId]);
				chatIds.delete(chatId);
				state.collection[folderId] = chatIds;
			},
		},
	};

	/**
	 * Replaces the whole pin set of a folder. The action name tells the source apart: a set
	 * restored from the local database must not be written back to it.
	 *
	 * @param {MessengerStore<FolderPinModel>} store
	 * @param {FolderPinSetData} payload
	 * @param {string} actionName
	 * @return {void}
	 */
	function commitSet(store, payload, actionName)
	{
		const folderId = payload?.folderId;
		if (!isValidId(folderId) || !Type.isArray(payload?.chatIds))
		{
			return;
		}

		store.commit('set', {
			actionName,
			data: {
				folderId,
				chatIds: payload.chatIds.filter((chatId) => isValidId(chatId)),
			},
		});
	}

	/**
	 * @param {MessengerStore<FolderPinModel>} store
	 * @param {FolderPinPairData} payload
	 * @param {string} mutationName
	 * @return {void}
	 */
	function commitPair(store, payload, mutationName)
	{
		const folderId = payload?.folderId;
		const chatId = payload?.chatId;
		if (!isValidId(folderId) || !isValidId(chatId))
		{
			return;
		}

		store.commit(mutationName, {
			actionName: mutationName,
			data: { folderId, chatId },
		});
	}

	/**
	 * @param {number} id
	 * @return {boolean}
	 */
	function isValidId(id)
	{
		return Type.isNumber(id) && id > 0;
	}

	module.exports = { folderPinModel };
});
