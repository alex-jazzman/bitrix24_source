/* eslint-disable no-param-reassign */

/**
 * @module im/messenger/model/application/model
 */
jn.define('im/messenger/model/application/model', (require, exports, module) => {
	const { Type } = require('type');

	const { AppStatus, AvailableAudioRates, RecordMediaType, ReactionType } = require('im/messenger/const');
	const { normalizeAudioRate } = require('im/messenger/model/application/normalizer');
	const { DialogHelper } = require('im/messenger/lib/helper');
	const { getLogger } = require('im/messenger/lib/logger');
	const logger = getLogger('model--application');

	/**
	 * @return {ApplicationWatchRenewal}
	 */
	const createWatchRenewal = () => ({
		lastWatchRenewedAt: 0,
		lastWatchRenewalFailed: false,
	});

	const isValidChatId = (chatId) => Type.isNumber(chatId) && chatId > 0;

	/**
	 * @type {ApplicationModel}
	 */
	const applicationModel = {
		namespaced: true,
		state: () => ({
			dialog: {
				currentId: 0,
				idList: [],
			},
			common: {
				host: `${currentDomain}/`,
				status: {
					networkWaiting: false,
					connection: false,
					sync: false,
					backgroundSync: false,
					running: false,
				},
				connectionGeneration: 0,
				watchRenewal: {},
			},
			settings: {
				audioRate: AvailableAudioRates[0],
				recordMediaType: RecordMediaType.audio,
				defaultReaction: ReactionType.like,
			},
		}),
		getters: {
			/** @function applicationModel/getStatus */
			getStatus: (state) => () => {
				const statusData = state.common.status;

				if (statusData.networkWaiting === true)
				{
					return AppStatus.networkWaiting;
				}

				if (statusData.connection === true)
				{
					return AppStatus.connection;
				}

				if (statusData.sync === true)
				{
					return AppStatus.sync;
				}

				if (statusData.backgroundSync === true)
				{
					return AppStatus.backgroundSync;
				}

				return AppStatus.running;
			},

			/** @function applicationModel/getNetworkStatus */
			getNetworkStatus: (state) => () => {
				const statusData = state.common.status;

				return !statusData.networkWaiting;
			},

			/**
			 * @function applicationModel/getConnectionGeneration
			 * @return {number}
			 */
			getConnectionGeneration: (state) => () => {
				return state.common.connectionGeneration;
			},

			/**
			 * @function applicationModel/getWatchRenewal
			 * @return {ApplicationWatchRenewal}
			 */
			getWatchRenewal: (state) => (chatId) => {
				const renewal = state.common.watchRenewal[chatId];

				return renewal ? { ...renewal } : createWatchRenewal();
			},

			/**
			 * @function applicationModel/getCurrentOpenedDialogId
			 * @return {DialogId | 0}
			 */
			getCurrentOpenedDialogId: (state) => () => {
				return state.dialog.currentId;
			},

			/** @function applicationModel/isSomeDialogOpen */
			isSomeDialogOpen: (state) => {
				return state.dialog.idList.length > 0;
			},

			/** @function applicationModel/isDialogOpen */
			isDialogOpen: (state) => (dialogId) => {
				return state.dialog.idList.includes(dialogId);
			},

			/**
			 * @function applicationModel/getOpenDialogs
			 * @return {Array<DialogId>}
			 */
			getOpenDialogs: (state) => () => {
				return state.dialog.idList;
			},

			/** @function applicationModel/getSettings */
			getSettings: (state) => () => {
				return state.settings;
			},

			/**
			 * @function applicationModel/getDefaultReaction
			 * @return {string}
			 */
			getDefaultReaction: (state) => () => {
				return state.settings.defaultReaction;
			},
		},
		actions: {
			/** @function applicationModel/setStatus */
			setStatus: (store, status) => {
				store.commit('setStatus', {
					actionName: 'setStatus',
					data: {
						status,
					},
				});
			},

			/**
			 * Synchronous on purpose: a request deferred by whenOnline must already see the new generation.
			 *
			 * @function applicationModel/bumpConnectionGeneration
			 */
			bumpConnectionGeneration: (store) => {
				store.commit('bumpConnectionGeneration', {
					actionName: 'bumpConnectionGeneration',
					data: {},
				});
			},

			/**
			 * The moment of sending of a successful renewal of the threads watch.
			 *
			 * @function applicationModel/setWatchRenewed
			 * @param store
			 * @param {{chatId: number, at: number}} payload
			 */
			setWatchRenewed: (store, payload) => {
				const { chatId, at } = payload ?? {};
				if (!isValidChatId(chatId) || !Type.isNumber(at))
				{
					logger.error('applicationModel: setWatchRenewed invalid payload', payload);

					return;
				}

				store.commit('setWatchRenewal', {
					actionName: 'setWatchRenewed',
					data: {
						chatId,
						fields: {
							lastWatchRenewedAt: at,
							lastWatchRenewalFailed: false,
						},
					},
				});
			},

			/**
			 * A failed renewal keeps the moment of the last successful one.
			 *
			 * @function applicationModel/setWatchRenewalFailed
			 * @param store
			 * @param {{chatId: number}} payload
			 */
			setWatchRenewalFailed: (store, payload) => {
				const { chatId } = payload ?? {};
				if (!isValidChatId(chatId))
				{
					logger.error('applicationModel: setWatchRenewalFailed invalid payload', payload);

					return;
				}

				store.commit('setWatchRenewal', {
					actionName: 'setWatchRenewalFailed',
					data: {
						chatId,
						fields: {
							lastWatchRenewalFailed: true,
						},
					},
				});
			},

			/** @function applicationModel/openDialogId */
			openDialogId: (store, payload) => {
				let dialogId;
				if (DialogHelper.isDialogId(payload))
				{
					dialogId = payload;
				}
				else if (DialogHelper.isChatId(payload))
				{
					dialogId = Number(payload);
				}

				store.commit('openDialogId', {
					actionName: 'openDialogId',
					data: {
						dialogId,
					},
				});
			},

			/** @function applicationModel/closeDialogId */
			closeDialogId: (store, payload) => {
				let dialogId;
				if (DialogHelper.isDialogId(payload))
				{
					dialogId = payload;
				}
				else if (DialogHelper.isChatId(payload))
				{
					dialogId = Number(payload);
				}

				store.commit('closeDialogId', {
					actionName: 'closeDialogId',
					data: {
						dialogId,
					},
				});
			},

			/** @function applicationModel/setAudioRateSetting */
			setAudioRateSetting: (store, payload) => {
				store.commit('setSettings', {
					actionName: 'setAudioRateSetting',
					data: {
						audioRate: normalizeAudioRate(payload),
					},
				});
			},

			/** @function applicationModel/setRecordMediaType */
			setRecordMediaType: (store, payload) => {
				if (!Type.isStringFilled(payload))
				{
					return;
				}

				store.commit('setSettings', {
					actionName: 'setRecordMediaType',
					data: {
						recordMediaType: payload,
					},
				});
			},

			/** @function applicationModel/setDefaultReaction */
			setDefaultReaction: (store, payload) => {
				const reaction = Type.isStringFilled(payload) ? payload : ReactionType.like;

				store.commit('setSettings', {
					actionName: 'setDefaultReaction',
					data: {
						defaultReaction: reaction,
					},
				});
			},
		},
		mutations: {
			/**
			 * @param state
			 * @param {MutationPayload<ApplicationSetStatusData, ApplicationSetStatusActions>} payload
			 */
			setStatus: (state, payload) => {
				logger.log('applicationModel: setStatus mutation', payload);
				const {
					name,
					value,
				} = payload.data.status;

				state.common.status[name] = value;
			},

			/**
			 * @param state
			 * @param {MutationPayload<ApplicationBumpGenerationData, ApplicationBumpGenerationActions>} payload
			 */
			bumpConnectionGeneration: (state, payload) => {
				logger.log('applicationModel: bumpConnectionGeneration mutation', payload);

				state.common.connectionGeneration += 1;
			},

			/**
			 * @param state
			 * @param {MutationPayload<ApplicationSetWatchRenewalData, ApplicationSetWatchRenewalActions>} payload
			 */
			setWatchRenewal: (state, payload) => {
				logger.log('applicationModel: setWatchRenewal mutation', payload);

				const { chatId, fields } = payload.data;
				state.common.watchRenewal[chatId] = {
					...createWatchRenewal(),
					...state.common.watchRenewal[chatId],
					...fields,
				};
			},

			/**
			 * @param state
			 * @param {MutationPayload<ApplicationSetSettingsData, ApplicationSetSettingsActions>} payload
			 */
			setSettings: (state, payload) => {
				logger.log('applicationModel: setSettings mutation', payload);

				state.settings = { ...state.settings, ...payload.data };
			},

			/**
			 * @param state
			 * @param {MutationPayload<ApplicationOpenDialogIdData, ApplicationOpenDialogIdActions>} payload
			 */
			openDialogId: (state, payload) => {
				logger.warn('applicationModel: openDialogId mutation', payload);

				const { dialogId } = payload.data;
				state.dialog.currentId = dialogId;

				state.dialog.idList.push(dialogId);
			},

			/**
			 * @param state
			 * @param {MutationPayload<ApplicationCloseDialogIdData, ApplicationCloseDialogIdActions>} payload
			 */
			closeDialogId: (state, payload) => {
				logger.warn('applicationModel: closeDialogId mutation', payload);

				const { dialogId } = payload.data;
				const index = state.dialog.idList.lastIndexOf(dialogId);
				if (index !== -1)
				{
					state.dialog.idList.splice(index, 1);
				}

				if (state.dialog.idList.length === 0)
				{
					state.dialog.currentId = 0;

					return;
				}

				state.dialog.currentId = state.dialog.idList[state.dialog.idList.length - 1];
			},
		},
	};

	module.exports = { applicationModel };
});
