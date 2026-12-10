/* eslint-disable no-param-reassign */

/**
 * @module im/messenger/model/dialogues/model
 */
jn.define('im/messenger/model/dialogues/model', (require, exports, module) => {
	const { Type } = require('type');
	const { unique } = require('utils/array');
	const { clone, isEqual, mergeImmutable } = require('utils/object');
	const { validate, preparePermissions } = require('im/messenger/model/dialogues/validator');
	const { dialogDefaultElement } = require('im/messenger/model/dialogues/default-element');
	const { copilotModel } = require('im/messenger/model/dialogues/copilot/model');
	const { collabModel } = require('im/messenger/model/dialogues/collab/model');
	const { aiAssistantModel } = require('im/messenger/model/dialogues/ai-assistant/model');
	const { openlinesModel } = require('im/messenger/model/dialogues/openlines/model');
	const { CopilotGenerationStatus } = require('im/messenger/const');
	const { MessengerParams } = require('im/messenger/lib/params');
	const { ChatPermission } = require('im/messenger/lib/permission-manager');
	const { ModelUtils } = require('im/messenger/lib/utils');

	const { LoggerManager } = require('im/messenger/lib/logger');
	const logger = LoggerManager.getInstance().getLogger('model--dialogues');

	/** @type {DialoguesMessengerModel} */
	const dialoguesModel = {
		namespaced: true,
		state: () => ({
			collection: {},
		}),
		modules: {
			copilotModel,
			collabModel,
			aiAssistantModel,
			openlinesModel,
		},
		getters: {
			/**
			 * @function dialoguesModel/getById
			 * @return {?DialoguesModelState}
			 */
			getById: (state) => (id) => {
				return state.collection[id];
			},

			/**
			 * @function dialoguesModel/getList
			 * @return {Array<DialoguesModelState>}
			 */
			getList: (state) => () => {
				return Object.values(state.collection);
			},

			/**
			 * @function dialoguesModel/getByIdList
			 * @return {Array<DialoguesModelState>}
			 */
			getByIdList: (state, getters) => (idList) => {
				if (!Type.isArrayFilled(idList))
				{
					return [];
				}

				const dialogList = [];
				idList.forEach((id) => {
					const dialog = getters.getById(id);
					if (dialog)
					{
						dialogList.push(dialog);
					}
				});

				return dialogList;
			},

			/** @function dialoguesModel/getCollectionByIdList */
			getCollectionByIdList: (state, getters) => (idList) => {
				if (!Type.isArrayFilled(idList))
				{
					return [];
				}

				const collection = {};
				idList.forEach((id) => {
					const dialog = getters.getById(id);
					if (dialog)
					{
						collection[id] = dialog;
					}
				});

				return collection;
			},

			/**
			 * @function dialoguesModel/getByChatIdList
			 * @return {Array<DialoguesModelState>}
			 */
			getByChatIdList: (state) => (chatIdList) => {
				if (!Type.isArrayFilled(chatIdList))
				{
					return [];
				}

				const dialogModelList = [];
				Object.values(state.collection)
					.forEach((item) => {
						if (chatIdList.includes(item.chatId))
						{
							dialogModelList.push(item);
						}
					});

				return dialogModelList;
			},

			/**
			 * @function dialoguesModel/getByChatId
			 * @return {?DialoguesModelState}
			 */
			getByChatId: (state) => (chatId) => {
				chatId = Number.parseInt(chatId, 10);

				return Object.values(state.collection).find((item) => {
					return item.chatId === chatId;
				});
			},

			/**
			 * @function dialoguesModel/getLastReadId
			 * @return {number}
			 */
			getLastReadId: (state) => (dialogId) => {
				if (!state.collection[dialogId])
				{
					return 0;
				}

				const { lastReadId, lastMessageId } = state.collection[dialogId];

				return lastReadId === lastMessageId ? 0 : lastReadId;
			},

			/**
			 * @function dialoguesModel/getInitialMessageId
			 * @return {number}
			 */
			getInitialMessageId: (state) => (dialogId) => {
				if (!state.collection[dialogId])
				{
					return 0;
				}

				const { lastReadId, markedId } = state.collection[dialogId];
				if (markedId === 0)
				{
					return lastReadId;
				}

				return Math.min(lastReadId, markedId);
			},

			/**
			 * @function dialoguesModel/getByParentMessageId
			 * @return {DialoguesModelState | undefined}
			 */
			getByParentMessageId: (state) => (parentMessageId) => {
				return Object.values(state.collection).find((item) => {
					return item.parentMessageId === parentMessageId;
				});
			},

			/**
			 * @function dialoguesModel/getByParentChatId
			 * @return {DialoguesModelState | undefined}
			 */
			getByParentChatId: (state) => (parentChatId) => {
				return Object.values(state.collection).find((item) => {
					return item.parentChatId === parentChatId;
				});
			},

			/**
			 * @function dialoguesModel/getBackgroundId
			 * @return {DialogBackgroundId|null}
			 */
			getBackgroundId: (state, getters) => (dialogId) => {
				const dialogModel = getters.getById(dialogId);
				if (!dialogModel)
				{
					return null;
				}

				return dialogModel.backgroundId ?? null;
			},

			/**
			 * @function dialoguesModel/getCopilotRegenerateLock
			 * @return {CopilotRegenerateLock|null}
			 */
			getCopilotRegenerateLock: (state, getters) => (dialogId) => {
				return getters.getById(dialogId)?.copilotRegenerateLock ?? null;
			},
		},
		actions: {
			/** @function dialoguesModel/setState */
			setState: (store, payload) => {
				Object.entries(payload.collection).forEach(([key, value]) => {
					payload.collection[key] = mergeImmutable(dialogDefaultElement, payload.collection[key]);
				});

				store.commit('setState', {
					actionName: 'setState',
					data: {
						collection: payload.collection,
					},
				});
			},

			/**
			 * @function dialoguesModel/setFromSync
			 */
			setFromSync: (store, dialogList) => {
				return store.dispatch('set', { itemList: dialogList, actionName: 'setFromSync' });
			},

			/**
			 * Saves dialogs to Vuex store only, without writing to the local database.
			 * @function dialoguesModel/setShortFormat
			 */
			setShortFormat: (store, payload) => {
				return store.dispatch('set', { itemList: payload, actionName: 'setShortFormat' });
			},

			/** @function dialoguesModel/set */
			set: (store, payload) => {
				const { itemList, actionName = 'set' } = ModelUtils.normalizeItemListPayload(payload);

				itemList.map((element) => {
					return validate(element);
				}).forEach((element) => {
					/** @type {DialoguesModelState} */
					const existingItem = store.state.collection[element.dialogId];
					if (existingItem)
					{
						store.commit('update', {
							actionName,
							data: {
								dialogId: element.dialogId,
								fields: element,
							},
						});
					}
					else
					{
						store.commit('add', {
							actionName,
							data: {
								dialogId: element.dialogId,
								fields: mergeImmutable(dialogDefaultElement, element),
							},
						});
					}
				});
			},

			/**
			 * Batch counterpart of `set` for a server page: the whole list reaches the store as one
			 * pair of mutations instead of one per element, so a subscriber of the list rebuilds its
			 * collection once per page and the local database writer saves the page in one call.
			 *
			 * The content of the collection is the one `set` produces: the same validation, the same
			 * split between an existing dialogue and a new one.
			 *
			 * @function dialoguesModel/setCollection
			 */
			setCollection: (store, payload) => {
				const { itemList, actionName = 'setCollection' } = ModelUtils.normalizeItemListPayload(payload);

				const updateItems = [];
				const addItems = [];
				itemList.map((element) => {
					return validate(element);
				}).forEach((element) => {
					/** @type {DialoguesModelState} */
					const existingItem = store.state.collection[element.dialogId];
					if (existingItem)
					{
						updateItems.push({
							dialogId: element.dialogId,
							fields: element,
						});
					}
					else
					{
						addItems.push({
							dialogId: element.dialogId,
							fields: mergeImmutable(dialogDefaultElement, element),
						});
					}
				});

				if (updateItems.length > 0)
				{
					store.commit('updateCollection', {
						actionName,
						data: { updateItems },
					});
				}

				if (addItems.length > 0)
				{
					store.commit('addCollection', {
						actionName,
						data: { addItems },
					});
				}
			},

			/** @function dialoguesModel/setFromLocalDatabase */
			setFromLocalDatabase: (store, payload) => {
				if (!Array.isArray(payload) && Type.isPlainObject(payload))
				{
					payload = [payload];
				}

				payload.map((element) => {
					return validate(element, {
						fromLocalDatabase: true,
					});
				}).forEach((element) => {
					/** @type {DialoguesModelState} */
					const existingItem = store.state.collection[element.dialogId];
					if (existingItem)
					{
						store.commit('update', {
							actionName: 'setFromLocalDatabase',
							data: {
								dialogId: element.dialogId,
								fields: element,
							},
						});
					}
					else
					{
						store.commit('add', {
							actionName: 'setFromLocalDatabase',
							data: {
								dialogId: element.dialogId,
								fields: mergeImmutable(dialogDefaultElement, element),
							},
						});
					}
				});
			},

			/** @function dialoguesModel/setCollectionFromLocalDatabase */
			setCollectionFromLocalDatabase: (store, payload) => {
				if (!Array.isArray(payload) && Type.isPlainObject(payload))
				{
					payload = [payload];
				}

				const updateItems = [];
				const addItems = [];
				payload.map((element) => {
					return validate(element);
				}).forEach((element) => {
					/** @type {DialoguesModelState} */
					const existingItem = store.state.collection[element.dialogId];
					if (existingItem)
					{
						updateItems.push({
							dialogId: element.dialogId,
							fields: element,
						});
					}
					else
					{
						addItems.push({
							dialogId: element.dialogId,
							fields: mergeImmutable(dialogDefaultElement, element),
						});
					}
				});

				if (updateItems.length > 0)
				{
					store.commit('updateCollection', {
						actionName: 'setCollectionFromLocalDatabase',
						data: { updateItems },
					});
				}

				if (addItems.length > 0)
				{
					store.commit('addCollection', {
						actionName: 'setCollectionFromLocalDatabase',
						data: { addItems },
					});
				}
			},

			/** @function dialoguesModel/setFromPush */
			setFromPush: (store, payload) => {
				if (!Type.isArrayFilled(payload))
				{
					return;
				}

				const dialogList = payload.map((dialog) => validate(dialog));

				store.commit('setFromPush', {
					actionName: 'setFromPush',
					data: {
						dialogList,
					},
				});
			},

			/** @function dialoguesModel/add */
			add: (store, payload) => {
				if (!Array.isArray(payload) && Type.isPlainObject(payload))
				{
					payload = [payload];
				}

				payload.map((element) => {
					return validate(element);
				}).forEach((element) => {
					const existingItem = store.state.collection[element.dialogId];
					if (!existingItem)
					{
						store.commit('add', {
							actionName: 'add',
							data: {
								dialogId: element.dialogId,
								fields: mergeImmutable(dialogDefaultElement, element),
							},
						});
					}
				});
			},

			/** @function dialoguesModel/update */
			update: (store, payload) => {
				const existingItem = store.state.collection[payload.dialogId];
				if (!existingItem)
				{
					return false;
				}

				store.commit('update', {
					actionName: 'update',
					data: {
						dialogId: payload.dialogId,
						fields: validate(payload.fields),
					},
				});

				return true;
			},

			/** @function dialoguesModel/updatePermissions */
			updatePermissions: (store, payload) => {
				const existingItem = store.state.collection[payload.dialogId];
				if (!existingItem)
				{
					return false;
				}

				const newPermissions = preparePermissions(payload.fields);

				const permissions = mergeImmutable(
					ChatPermission.getActionGroupsByChatType(existingItem.type),
					existingItem.permissions,
					newPermissions,
				);

				store.commit('update', {
					actionName: 'updatePermissions',
					data: {
						dialogId: payload.dialogId,
						fields: { permissions },
					},
				});

				return true;
			},

			/** @function dialoguesModel/updateType */
			updateType: (store, payload) => {
				const existingItem = store.state.collection[payload.dialogId];
				if (!existingItem)
				{
					return false;
				}

				const newType = payload.type;
				if (newType === existingItem.type)
				{
					return false;
				}

				store.commit('update', {
					actionName: 'updateType',
					data: {
						dialogId: payload.dialogId,
						fields: { type: payload.type },
					},
				});

				return true;
			},

			/**
			 * @function dialoguesModel/updateTariffRestrictions
			 * @param store
			 * @param {DialogUpdateTariffRestrictionsPayload} payload
			 */
			updateTariffRestrictions: (store, payload) => {
				const existingItem = store.state.collection[payload.dialogId];
				if (!existingItem)
				{
					return false;
				}

				if (payload.isForceUpdate === false
					&& isEqual(existingItem.tariffRestrictions, payload.tariffRestrictions))
				{
					return false;
				}

				store.commit('update', {
					actionName: 'updateTariffRestrictions',
					data: {
						dialogId: payload.dialogId,
						fields: {
							tariffRestrictions: payload.tariffRestrictions,
						},
					},
				});

				return true;
			},

			/** @function dialoguesModel/setInputAction */
			setInputAction: (store, payload) => {
				const { dialogId, userId, userFirstName, type, statusMessageCode } = payload;
				const existingItem = store.state.collection[String(dialogId)];

				if (!existingItem)
				{
					return false;
				}

				const inputActions = clone(existingItem.inputActions);
				const indexInputActionsByUser = inputActions.findIndex((item) => item.userId === userId);

				const newInputActions = {
					dialogId,
					userId,
					userFirstName,
					action: { type, statusMessageCode },
				};

				let validatedInputActions = [];
				if (indexInputActionsByUser === -1)
				{
					validatedInputActions = validate({
						inputActions: [...inputActions, newInputActions],
					});
				}
				else
				{
					inputActions.splice(indexInputActionsByUser, 1, newInputActions);
					validatedInputActions = validate({
						inputActions,
					});
				}

				return store.commit('update', {
					actionName: 'updateInputAction',
					data: {
						dialogId,
						fields: validatedInputActions,
					},
				});
			},

			/** @function dialoguesModel/removeInputAction */
			removeInputAction: (store, payload) => {
				const { dialogId, userId } = payload;
				const existingItem = store.state.collection[String(dialogId)];

				if (!existingItem)
				{
					return false;
				}
				const inputActions = clone(existingItem.inputActions);
				const indexInputActionsByUser = inputActions.findIndex((item) => item.userId === userId);

				if (indexInputActionsByUser === -1)
				{
					return false;
				}

				inputActions.splice(indexInputActionsByUser, 1);

				return store.commit('update', {
					actionName: 'updateInputAction',
					data: {
						dialogId,
						fields: validate({ inputActions }),
					},
				});
			},

			/**
			 * The model keeps only an active generation: the 'generating' status is stored,
			 * any terminal status (stopped/completed/error) clears the state.
			 *
			 * @function dialoguesModel/setCopilotGenerationState
			 * @param store
			 * @param {{ dialogId: DialogId, status: string, initiatorId: number, messageId?: number }} payload
			 */
			setCopilotGenerationState: (store, payload) => {
				const { dialogId, status, initiatorId, messageId } = payload;
				const existingItem = store.state.collection[String(dialogId)];
				if (!existingItem)
				{
					return false;
				}

				const isGenerating = status === CopilotGenerationStatus.generating;
				const { copilotGenerationState = null } = isGenerating
					? validate({ copilotGenerationState: { status, initiatorId, messageId } })
					: { copilotGenerationState: null };

				if (isEqual(existingItem.copilotGenerationState, copilotGenerationState))
				{
					return false;
				}

				return store.commit('update', {
					actionName: 'setCopilotGenerationState',
					data: {
						dialogId: String(dialogId),
						fields: { copilotGenerationState },
					},
				});
			},

			/**
			 * @function dialoguesModel/clearCopilotGenerationState
			 * @param store
			 * @param {{ dialogId: DialogId }} payload
			 */
			clearCopilotGenerationState: (store, payload) => {
				const { dialogId } = payload;
				const existingItem = store.state.collection[String(dialogId)];
				if (!existingItem || existingItem.copilotGenerationState === null)
				{
					return false;
				}

				return store.commit('update', {
					actionName: 'setCopilotGenerationState',
					data: {
						dialogId: String(dialogId),
						fields: { copilotGenerationState: null },
					},
				});
			},

			/**
			 * The lock of the repeat command lives on the chat and only in memory: it outlives the
			 * deletion of the answer it was armed at and the switch to another chat, and dies with
			 * the application. The attempt number tells a late answer of a previous attempt from
			 * the answer of the current one.
			 *
			 * @function dialoguesModel/setCopilotRegenerateLock
			 * @param store
			 * @param {{ dialogId: DialogId, messageId: number, attemptId: number }} payload
			 */
			setCopilotRegenerateLock: (store, payload) => {
				const { dialogId, messageId, attemptId } = payload;
				const existingItem = store.state.collection[String(dialogId)];
				if (!existingItem)
				{
					return false;
				}

				const { copilotRegenerateLock } = validate({ copilotRegenerateLock: { messageId, attemptId } });
				if (copilotRegenerateLock === null)
				{
					// a value the validator could not parse arms nothing and clears nothing
					return false;
				}

				if (isEqual(existingItem.copilotRegenerateLock, copilotRegenerateLock))
				{
					return false;
				}

				return store.commit('update', {
					actionName: 'setCopilotRegenerateLock',
					data: {
						dialogId: String(dialogId),
						fields: { copilotRegenerateLock },
					},
				});
			},

			/**
			 * @function dialoguesModel/clearCopilotRegenerateLock
			 * @param store
			 * @param {{ dialogId: DialogId }} payload
			 */
			clearCopilotRegenerateLock: (store, payload) => {
				const { dialogId } = payload;
				const existingItem = store.state.collection[String(dialogId)];
				if (!existingItem || existingItem.copilotRegenerateLock === null)
				{
					return false;
				}

				return store.commit('update', {
					actionName: 'setCopilotRegenerateLock',
					data: {
						dialogId: String(dialogId),
						fields: { copilotRegenerateLock: null },
					},
				});
			},

			/** @function dialoguesModel/delete */
			delete: (store, payload) => {
				store.commit('delete', {
					actionName: 'delete',
					data: {
						dialogId: payload.dialogId,
					},
				});

				return true;
			},

			/** @function dialoguesModel/deleteFromModel */
			deleteFromModel: (store, payload) => {
				store.commit('delete', {
					actionName: 'deleteFromModel',
					data: {
						dialogId: payload.dialogId,
					},
				});

				return true;
			},

			/** @function dialoguesModel/updateUserCounter */
			updateUserCounter(store, payload)
			{
				const existingItem = store.state.collection[payload.dialogId];
				if (!existingItem)
				{
					return false;
				}

				if (existingItem.userCounter === payload.userCounter)
				{
					return false;
				}

				store.commit('update', {
					actionName: 'updateUserCounter',
					data: {
						dialogId: payload.dialogId,
						fields: {
							userCounter: payload.userCounter,
						},
					},
				});

				return true;
			},

			/** @function dialoguesModel/updateManagerList */
			updateManagerList(store, payload)
			{
				const existingItem = store.state.collection[payload.dialogId];
				if (!existingItem)
				{
					return false;
				}

				if (existingItem.managerList === payload.managerList)
				{
					return false;
				}

				store.commit('update', {
					actionName: 'updateManagerList',
					data: {
						dialogId: payload.dialogId,
						fields: {
							managerList: payload.managerList,
						},
					},
				});

				return true;
			},

			/** @function dialoguesModel/mute */
			mute(store, payload)
			{
				const existingItem = store.state.collection[payload.dialogId];
				if (!existingItem)
				{
					return false;
				}

				const currentUserId = MessengerParams.getUserId();
				if (existingItem.muteList.includes(currentUserId))
				{
					return false;
				}

				const muteList = [...existingItem.muteList, currentUserId];

				store.commit('update', {
					actionName: 'mute',
					data: {
						dialogId: payload.dialogId,
						fields: validate({ muteList }),
					},
				});

				return true;
			},

			/** @function dialoguesModel/unmute */
			unmute(store, payload)
			{
				const existingItem = store.state.collection[payload.dialogId];
				if (!existingItem)
				{
					return false;
				}

				const currentUserId = MessengerParams.getUserId();
				const muteList = existingItem.muteList.filter((item) => item !== currentUserId);

				store.commit('update', {
					actionName: 'unmute',
					data: {
						dialogId: payload.dialogId,
						fields: validate({ muteList }),
					},
				});

				return true;
			},

			/** @function dialoguesModel/addParticipants */
			addParticipants(store, payload)
			{
				const existingItem = store.state.collection[payload.dialogId];
				if (!existingItem)
				{
					return false;
				}

				const newParticipants = payload.participants;
				if (Type.isUndefined(newParticipants))
				{
					return false;
				}

				const validData = validate(
					{
						participants: newParticipants,
						lastLoadParticipantId: payload.lastLoadParticipantId,
						participantsCursor: payload.participantsCursor,
						hasNextPage: payload.hasNextPage,
					},
				);
				const uniqId = unique(validData.participants
					.filter((userId) => !existingItem.participants.includes(userId)));

				const newState = uniqId.length > 0
					? [...existingItem.participants, ...uniqId]
					: existingItem.participants;
				const userCounter = payload.userCounter || existingItem.userCounter;

				const fields = {
					participants: newState,
					userCounter,
					hasNextPage: Type.isBoolean(validData.hasNextPage)
						? validData.hasNextPage
						: existingItem.hasNextPage,
					lastLoadParticipantId: validData.lastLoadParticipantId || existingItem.lastLoadParticipantId,
					participantsCursor: Type.isUndefined(validData.participantsCursor)
						? existingItem.participantsCursor
						: validData.participantsCursor,
				};

				return store.commit('update', {
					actionName: 'addParticipants',
					data: {
						dialogId: payload.dialogId,
						fields,
					},
				});
			},

			/** @function dialoguesModel/removeParticipants */
			removeParticipants(store, payload)
			{
				const existingItem = store.state.collection[payload.dialogId];
				if (!existingItem)
				{
					return false;
				}

				const newParticipants = payload.participants;
				if (Type.isUndefined(newParticipants))
				{
					return false;
				}
				const validUsersId = validate({ participants: newParticipants });
				const newState = existingItem.participants.filter(
					(userId) => !validUsersId.participants.includes(userId),
				);
				const newStateManager = existingItem.managerList.filter(
					(userId) => !validUsersId.participants.includes(userId),
				);
				const userCounter = payload.userCounter || existingItem.userCounter;

				return store.commit('update', {
					actionName: 'removeParticipants',
					data: {
						removeData: validUsersId.participants,
						dialogId: payload.dialogId,
						fields: { participants: newState, userCounter, managerList: newStateManager },
					},
				});
			},

			/**
			 * @function dialoguesModel/clearHistory
			 * @param {{
			 *   dialogId: DialogId,
			 *   lastId: ?number,
			 *   hasMessagesAboveBorder: ?boolean,
			 * }} payload lastId is the border the history was cleared up to; without it the whole
			 * history is gone. hasMessagesAboveBorder is what the caller found out about the chat as a
			 * whole - the local database included, which the chat of the model can lag behind
			 */
			clearHistory: (store, payload) => {
				const existingItem = store.state.collection[payload.dialogId];
				if (!existingItem)
				{
					return;
				}

				const { lastId } = payload;
				// a message that arrived above the border stays: it keeps its place as the last message of
				// the chat, and the server keeps the unread state that starts above the border
				const hasMessagesAboveBorder = Type.isBoolean(payload.hasMessagesAboveBorder)
					? payload.hasMessagesAboveBorder
					: Type.isNumber(lastId) && existingItem.lastMessageId > lastId
				;

				const fields = {
					tariffRestrictions: {
						isHistoryLimitExceeded: false,
					},
				};

				if (!hasMessagesAboveBorder)
				{
					const { lastMessageViews: defaultLastMessageViews } = dialogDefaultElement;

					fields.counter = 0;
					fields.lastMessageId = 0;
					fields.lastMessageViews = defaultLastMessageViews;
				}

				store.commit('update', {
					actionName: 'clearHistory',
					data: {
						dialogId: payload.dialogId,
						fields,
					},
				});
			},

			/** @function dialoguesModel/clearLastMessageViews */
			clearLastMessageViews: (store, payload) => {
				const existingItem = store.state.collection[payload.dialogId];
				if (!existingItem)
				{
					return;
				}

				const {
					lastMessageViews: defaultLastMessageViews,
				} = dialogDefaultElement;

				store.commit('update', {
					actionName: 'clearLastMessageViews',
					data: {
						dialogId: payload.dialogId,
						fields: {
							lastMessageViews: defaultLastMessageViews,
						},
					},
				});
			},

			/** @function dialoguesModel/incrementLastMessageViews */
			incrementLastMessageViews: (store, payload) => {
				const existingItem = store.state.collection[payload.dialogId];
				if (!existingItem)
				{
					return;
				}

				const newCounter = existingItem.lastMessageViews.countOfViewers + 1;
				store.commit('update', {
					actionName: 'incrementLastMessageViews',
					data: {
						dialogId: payload.dialogId,
						fields: {
							lastMessageViews: {
								...existingItem.lastMessageViews,
								countOfViewers: newCounter,
							},
						},
					},
				});
			},

			/** @function dialoguesModel/setLastMessageViews */
			setLastMessageViews: (store, payload) => {
				const {
					dialogId,
					fields: {
						userId,
						userName,
						date,
						messageId,
						countOfViewers = 1,
					},
				} = payload;
				const existingItem = store.state.collection[dialogId];
				if (!existingItem)
				{
					return;
				}

				const newLastMessageViews = {
					countOfViewers,
					messageId,
					firstViewer: {
						userId,
						userName,
						date,
					},
				};
				store.commit('update', {
					actionName: 'setLastMessageViews',
					data: {
						dialogId,
						fields: {
							lastMessageViews: newLastMessageViews,
						},
					},
				});
			},

			/** @function dialoguesModel/clearAllCounters */
			clearAllCounters: (store, payload) => {
				const affectedDialogs = [];
				Object.keys(store.state.collection).forEach((dialogId) => {
					if (store.state.collection[dialogId].counter !== 0)
					{
						affectedDialogs.push(dialogId);
					}
				});

				store.commit('clearAllCounters', {
					actionName: 'clearAllCounters',
					data: {
						affectedDialogs,
					},
				});
			},
		},
		mutations: {
			/**
			 * @param state
			 * @param {MutationPayload<DialoguesSetStateData, DialoguesSetStateActions>} payload
			 */
			setState: (state, payload) => {
				logger.log('dialoguesModel: setState mutation', payload);

				const {
					collection,
				} = payload.data;

				state.collection = collection;
			},

			/**
			 * @param state
			 * @param {MutationPayload<DialoguesSetFromPushData, DialoguesSetFromPushActions>} payload
			 */
			setFromPush: (state, payload) => {
				logger.log('dialoguesModel: setFromPush mutation', payload);

				const { dialogList } = payload.data;

				for (const dialog of dialogList)
				{
					state.collection[dialog.dialogId] = mergeImmutable(
						dialogDefaultElement,
						state.collection[dialog.dialogId],
						dialog,
					);
				}
			},

			/**
			 * @param state
			 * @param {MutationPayload<DialoguesAddData, DialoguesAddActions>} payload
			 */
			add: (state, payload) => {
				logger.log('dialoguesModel: add mutation', payload);

				const {
					dialogId,
					fields,
				} = payload.data;

				state.collection[dialogId] = fields;
			},

			/**
			 * @param state
			 * @param {MutationPayload<DialoguesAddCollectionData, DialoguesAddActions>} payload
			 */
			addCollection: (state, payload) => {
				logger.log('dialoguesModel: addCollection mutation', payload);

				payload.data.addItems.forEach((item) => {
					const {
						dialogId,
						fields,
					} = item;

					state.collection[dialogId] = fields;
				});
			},

			/**
			 * @param state
			 * @param {MutationPayload<DialoguesUpdateData, DialoguesUpdateActions>} payload
			 */
			update: (state, payload) => {
				logger.log('dialoguesModel: update mutation', payload);
				const {
					dialogId,
					fields,
				} = payload.data;

				state.collection[dialogId] = mergeImmutable(state.collection[dialogId], fields);
			},

			/**
			 * @param state
			 * @param {MutationPayload<DialoguesUpdateCollectionData, DialoguesUpdateActions>} payload
			 */
			updateCollection: (state, payload) => {
				logger.log('dialoguesModel: updateCollection mutation', payload);

				payload.data.updateItems.forEach((item) => {
					const {
						dialogId,
						fields,
					} = item;

					state.collection[dialogId] = mergeImmutable(state.collection[dialogId], fields);
				});
			},

			/**
			 * @param state
			 * @param {MutationPayload<DialoguesDeleteData, DialoguesDeleteActions>} payload
			 */
			delete: (state, payload) => {
				logger.log('dialoguesModel: delete mutation', payload);

				const {
					dialogId,
				} = payload.data;

				delete state.collection[dialogId];
			},

			/**
			 * @param state
			 * @param {MutationPayload<DialoguesClearAllCountersData, DialoguesClearAllCountersActions>} payload
			 */
			clearAllCounters: (state, payload) => {
				logger.log('dialoguesModel: cleat all counters', payload);

				Object.keys(state.collection).forEach((dialogId) => {
					state.collection[dialogId] = {
						...state.collection[dialogId],
						counter: 0,
					};
				});
			},
		},
	};

	module.exports = { dialoguesModel };
});
