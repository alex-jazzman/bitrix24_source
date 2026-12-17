// eslint-disable-next-line no-param-reassign

/**
 * @module im/messenger/model/draft/src/model
 */
jn.define('im/messenger/model/draft/src/model', (require, exports, module) => {
	const { Type } = require('type');
	const { DraftType } = require('im/messenger/const');
	const { draftDefaultElement } = require('im/messenger/model/draft/src/default-element');
	const { validate } = require('im/messenger/model/draft/src/validator');

	const setDraft = (store, payload, updateLastActivityDate) => {
		if (!Type.isPlainObject(payload))
		{
			return;
		}

		if (payload.type === DraftType.edit)
		{
			return;
		}

		const validPayload = validate(payload);
		const dialogId = validPayload.dialogId;
		const existingItem = store.state.collection[dialogId];
		if (updateLastActivityDate)
		{
			validPayload.lastActivityDate = new Date();
		}
		else if (existingItem)
		{
			validPayload.lastActivityDate = existingItem.lastActivityDate;
		}

		const mutationName = existingItem ? 'update' : 'add';
		const mutationFields = existingItem ? validPayload : { ...draftDefaultElement, ...validPayload };

		if (DraftType.reply !== mutationFields.type && !mutationFields.text.trim())
		{
			store.commit('delete', {
				actionName: 'set',
				data: {
					dialogId,
				},
			});

			return;
		}

		store.commit(mutationName, {
			actionName: 'set',
			data: {
				dialogId,
				fields: mutationFields,
			},
		});
	};

	/**
	 * @param store
	 * @param {DraftModelState} item
	 * @return {boolean} true when the row may be loaded into the store
	 */
	const prepareLocalDatabaseItem = (store, item) => {
		const dialogId = item?.dialogId;
		if (Type.isNil(dialogId))
		{
			return false;
		}

		// A delayed database read must never clear a draft already typed in the open chat.
		if (store.state.collection[dialogId])
		{
			return false;
		}

		if (item.type === DraftType.edit)
		{
			store.commit('delete', {
				actionName: 'setFromLocalDatabase',
				data: {
					dialogId,
				},
			});

			return false;
		}

		return true;
	};

	/** @type {DraftModel} */
	const draftModel = {
		namespaced: true,
		state: () => ({
			collection: {},
		}),

		getters: {
			/**
			 * @function draftModel/getById
			 * @return {DraftModelState}
			 */
			getById: (state) => (id) => {
				return state.collection[id];
			},
		},

		actions: {
			/** @function draftModel/setState */
			setState: (store, payload) => {
				store.commit('setState', {
					actionName: 'setState',
					data: {
						collection: payload.collection,
					},
				});
			},

			/**
			 * @function draftModel/setFromLocalDatabase
			 * @param store
			 * @param {Array<DraftModelState>} payload
			 */
			setFromLocalDatabase: (store, payload) => {
				payload.forEach((item) => {
					if (prepareLocalDatabaseItem(store, item))
					{
						store.dispatch('set', item);
					}
				});
			},

			/**
			 * @function draftModel/restoreFromLocalDatabase
			 * @param store
			 * @param {DraftModelState} payload
			 */
			restoreFromLocalDatabase: (store, payload) => {
				if (prepareLocalDatabaseItem(store, payload))
				{
					setDraft(store, payload, false);
				}
			},

			/**
			 * @function draftModel/set
			 * @param store
			 * @param {DraftModelState} payload
			 */
			set: (store, payload) => {
				setDraft(store, payload, true);
			},

			/**
			 * @function draftModel/setPreservingLastActivityDate
			 * @param store
			 * @param {DraftModelState} payload
			 */
			setPreservingLastActivityDate: (store, payload) => {
				setDraft(store, payload, false);
			},

			/**
			 * @function draftModel/delete
			 * @param store
			 * @param {{dialogId: string|number}} payload
			 */
			delete: (store, payload) => {
				const existingItem = store.state.collection[payload.dialogId];
				if (!existingItem)
				{
					return false;
				}

				store.commit('delete', {
					actionName: 'delete',
					data: {
						dialogId: payload.dialogId,
					},
				});

				return true;
			},
		},

		mutations: {
			/**
			 * @param state
			 * @param {MutationPayload<DraftSetStateData, DraftSetStateActions>} payload
			 */
			setState: (state, payload) => {
				const {
					collection,
				} = payload.data;

				// eslint-disable-next-line no-param-reassign
				state.collection = collection;
			},

			/**
			 * @param state
			 * @param {MutationPayload<DraftAddData, DraftAddActions>} payload
			 */
			add: (state, payload) => {
				const {
					dialogId,
					fields,
				} = payload.data;

				// eslint-disable-next-line no-param-reassign
				state.collection[dialogId] = fields;
			},

			/**
			 * @param state
			 * @param {MutationPayload<DraftUpdateData, DraftUpdateActions>} payload
			 */
			update: (state, payload) => {
				const {
					dialogId,
					fields,
				} = payload.data;

				// eslint-disable-next-line no-param-reassign
				state.collection[dialogId] = {
					...state.collection[dialogId],
					...fields,
				};
			},

			/**
			 * @param state
			 * @param {MutationPayload<DraftDeleteData, DraftDeleteActions>} payload
			 */
			delete: (state, payload) => {
				const {
					dialogId,
				} = payload.data;

				// eslint-disable-next-line no-param-reassign
				delete state.collection[dialogId];
			},
		},
	};

	module.exports = { draftModel, draftDefaultElement };
});
