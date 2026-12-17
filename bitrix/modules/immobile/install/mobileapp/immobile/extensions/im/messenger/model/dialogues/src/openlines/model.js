/* eslint-disable no-param-reassign */
/**
 * @module im/messenger/model/dialogues/openlines/model
 */
jn.define('im/messenger/model/dialogues/openlines/model', (require, exports, module) => {
	const { Type } = require('type');
	const { mergeImmutable } = require('utils/object');
	const { validate } = require('im/messenger/model/dialogues/openlines/validator');
	const { openLineDefaultElement } = require('im/messenger/model/dialogues/openlines/default-element');

	const { LoggerManager } = require('im/messenger/lib/logger');
	const logger = LoggerManager.getInstance().getLogger('model--dialogues-openLines');

	/**
	 * @param {OpenlinesSessionModelState} existingItem
	 * @param {Partial<OpenlinesSessionModelState>} element
	 * @return {OpenlinesSessionModelState}
	 */
	function mergeSession(existingItem, element)
	{
		const fields = mergeImmutable(existingItem, element);
		// A deep merge would keep links of entities the server has already unbound.
		if ('crm' in element)
		{
			fields.crm = element.crm === null ? null : mergeImmutable(element.crm);
		}

		return fields;
	}

	/** @type {OpenlinesModel} */
	const openlinesModel = {
		namespaced: true,
		state: () => ({
			collection: {},
		}),
		getters: {
			/**
			 * @function dialoguesModel/openlinesModel/getSession
			 * @return {OpenlinesSessionModelState | null}
			 */
			getSession: (state) => (chatId) => {
				return state.collection[chatId] ?? null;
			},

			/**
			 * @function dialoguesModel/openlinesModel/getSessionStatus
			 * @return {OpenlinesSessionStatus | null}
			 */
			getSessionStatus: (state) => (chatId) => {
				return state.collection[chatId]?.status ?? null;
			},

			/**
			 * @function dialoguesModel/openlinesModel/getCrm
			 * @return {OpenlinesCrm | null}
			 */
			getCrm: (state) => (chatId) => {
				return state.collection[chatId]?.crm ?? null;
			},

			/**
			 * @function dialoguesModel/openlinesModel/findLineName
			 * @return {string} the name stored with any session of the line, empty when none has it
			 */
			findLineName: (state) => (lineId) => {
				if (!Type.isNumber(lineId) || lineId <= 0)
				{
					return '';
				}

				const session = Object.values(state.collection).find((item) => {
					return item.lineId === lineId && Type.isStringFilled(item.lineName);
				});

				return session?.lineName ?? '';
			},

			/**
			 * @function dialoguesModel/openlinesModel/isBlocked
			 * @return {boolean}
			 */
			isBlocked: (state) => (chatId) => {
				const session = state.collection[chatId];

				// blockDate is the end of the connector reply window in seconds: the session is blocked once it has passed.
				// The block reason is not checked, the server fills an empty one with '0'.
				return Boolean(session && session.blockDate > 0 && session.blockDate * 1000 < Date.now());
			},

			/**
			 * @function dialoguesModel/openlinesModel/isOperator
			 * @return {boolean}
			 */
			isOperator: (state) => (chatId, userId) => {
				const session = state.collection[chatId];

				return Boolean(session && session.operatorId > 0 && session.operatorId === userId);
			},
		},
		actions: {
			/** @function dialoguesModel/openlinesModel/set */
			set: (store, payload) => {
				if (!Type.isArrayFilled(payload))
				{
					return;
				}

				const updateItems = [];
				const addItems = [];

				payload
					.map((element) => validate(element))
					.forEach((element) => {
					/** @type {OpenlinesSessionModelState} */
						const existingItem = store.state.collection[element.chatId];
						if (existingItem)
						{
							updateItems.push({
								chatId: element.chatId,
								fields: mergeSession(existingItem, element),
							});
						}
						else
						{
							addItems.push({
								chatId: element.chatId,
								fields: mergeImmutable(openLineDefaultElement, element),
							});
						}
					});

				if (updateItems.length > 0)
				{
					store.commit('update', {
						actionName: 'set',
						data: updateItems,
					});
				}

				if (addItems.length > 0)
				{
					store.commit('add', {
						actionName: 'set',
						data: addItems,
					});
				}
			},
			/** @function dialoguesModel/openlinesModel/update */
			update: (store, payload) => {
				const { chatId, fields } = payload;
				const existingItem = store.state.collection[chatId];
				if (!existingItem)
				{
					return;
				}

				store.commit('update', {
					actionName: 'update',
					data: [{
						chatId,
						fields: mergeSession(existingItem, validate(fields)),
					}],
				});
			},
			/**
			 * @function dialoguesModel/openlinesModel/delete
			 * @return {boolean}
			 */
			delete: (store, payload) => {
				const { chatId } = payload;
				if (!store.state.collection[chatId])
				{
					return false;
				}

				store.commit('delete', {
					actionName: 'delete',
					data: { chatId },
				});

				return true;
			},
		},
		mutations: {
			/**
			 * @param state
			 * @param {MutationPayload<OpenlinesUpdateData, OpenlinesUpdateAction>} payload
			 */
			update: (state, payload) => {
				logger.log('OpenlinesModel: update mutation', payload);

				payload.data.forEach(({ chatId, fields }) => {
					state.collection[chatId] = fields;
				});
			},
			/**
			 * @param state
			 * @param {MutationPayload<OpenlinesSetData, OpenlinesSetAction>} payload
			 */
			add: (state, payload) => {
				logger.log('OpenlinesModel: add mutation', payload);

				payload.data.forEach(({ chatId, fields }) => {
					state.collection[chatId] = fields;
				});
			},
			/**
			 * @param state
			 * @param {MutationPayload<OpenlinesDeleteData, OpenlinesDeleteAction>} payload
			 */
			delete: (state, payload) => {
				logger.log('OpenlinesModel: delete mutation', payload);

				delete state.collection[payload.data.chatId];
			},
		},
	};

	module.exports = { openlinesModel };
});
