/* eslint-disable no-param-reassign */

/**
 * @module im/messenger/model/dialogues/copilot/model
 */
jn.define('im/messenger/model/dialogues/copilot/model', (require, exports, module) => {
	const { Type } = require('type');
	const { clone } = require('utils/object');
	const { merge } = require('utils/object');

	const { ModelUtils } = require('im/messenger/lib/utils');

	const { validate, prepareMergeProperty } = require('im/messenger/model/dialogues/copilot/validator');
	const {
		canApplyDefaultTitle, mergeChats, restoreTitleFlags, recordLocalTitleMutation,
	} = require('im/messenger/model/dialogues/copilot/title-state');
	const { copilotDefaultElement } = require('im/messenger/model/dialogues/copilot/default-element');
	const { MessageActionVoteValue } = require('im/messenger/const');

	const { LoggerManager } = require('im/messenger/lib/logger');
	const logger = LoggerManager.getInstance().getLogger('model--dialogues-copilot');

	/** @type {CopilotModel} */
	const copilotModel = {
		namespaced: true,
		state: () => ({
			collection: {},
		}),
		getters: {
			canApplyDefaultTitle: (state, getters) => (dialogId) => {
				return canApplyDefaultTitle(getters.getByDialogId(dialogId)?.chats?.[0]);
			},
			/**
			 * @function dialoguesModel/copilotModel/getByDialogId
			 * @return {?CopilotModelState}
			 */
			getByDialogId: (state) => (dialogId) => {
				if (!Type.isString(dialogId))
				{
					return null;
				}

				return Object.values(state.collection).find((item) => {
					return item.dialogId === dialogId;
				});
			},

			/**
			 * @function dialoguesModel/copilotModel/getMainRoleByDialogId
			 * @return {?object}
			 */
			getMainRoleByDialogId: (state) => (dialogId) => {
				if (!Type.isString(dialogId))
				{
					return null;
				}

				const copilotDataState = Object.values(state.collection).find((item) => {
					return item.dialogId === dialogId;
				});

				if (!copilotDataState || !copilotDataState.roles)
				{
					return null;
				}

				return copilotDataState.roles[copilotDataState.chats[0]?.role];
			},

			/**
			 * @function dialoguesModel/copilotModel/getDefaultRoleByDialogId
			 * @return {?object}
			 */
			getDefaultRoleByDialogId: (state) => (dialogId) => {
				if (!Type.isString(dialogId))
				{
					return null;
				}

				const copilotDataState = Object.values(state.collection).find((item) => {
					return item.dialogId === dialogId;
				});

				if (!copilotDataState || !copilotDataState.roles)
				{
					return null;
				}

				const roles = clone(copilotDataState.roles);

				return Object.values(roles).find((roleData) => {
					return roleData.default;
				});
			},

			/**
			 * @function dialoguesModel/copilotModel/getRoleByMessageId
			 * @return {?object}
			 */
			getRoleByMessageId: (state) => (dialogId, messageId) => {
				if (!Type.isString(dialogId) || Type.isUndefined(messageId))
				{
					return null;
				}

				const copilotDataState = Object.values(state.collection).find((item) => {
					return item.dialogId === dialogId;
				});

				if (Type.isUndefined(copilotDataState) || Type.isUndefined(copilotDataState.roles))
				{
					return null;
				}

				const messages = clone(copilotDataState.messages);
				const messageData = messages.find((message) => {
					return message?.id === messageId;
				});

				let role = {};
				if (messageData)
				{
					role = copilotDataState.roles[messageData.role];
				}
				else
				{
					role = copilotDataState.roles[copilotDataState.chats[0]?.role];
				}

				if (!role)
				{
					const roles = clone(copilotDataState.roles);
					role = Object.values(roles).find((roleData) => {
						return roleData.default;
					});
				}

				return role;
			},
			/**
			 * @function dialoguesModel/copilotModel/getVoteByMessageId
			 * @return {?Record<MessageVote, boolean>}
			 */
			getVoteByMessageId: (state, getters) => (dialogId, messageId) => {
				if (!Type.isString(dialogId) || Type.isNil(messageId))
				{
					return null;
				}

				const copilotDataState = getters.getByDialogId(dialogId);
				if (!copilotDataState || !copilotDataState.messages)
				{
					return null;
				}

				const messageData = copilotDataState.messages.find((message) => message?.id === messageId);

				return messageData?.vote || null;
			},
		},
		actions: {
			/** @function dialoguesModel/copilotModel/setFromSync */
			setFromSync: (store, copilotList) => {
				return store.dispatch('setCollection', { itemList: copilotList, actionName: 'setFromSync' });
			},

			/** @function dialoguesModel/copilotModel/setCollection */
			setCollection: (store, payload) => {
				const { itemList, actionName = 'setCollection' } = ModelUtils.normalizeItemListPayload(payload);

				const updateItems = [];
				const addItems = [];
				itemList.forEach((element) => {
					/** @type {CopilotModelState} */
					const existingItem = store.state.collection[element.dialogId];
					const validElement = validate(element);
					if (existingItem)
					{
						const validMergeElement = prepareMergeProperty(validElement, existingItem);
						updateItems.push(
							{
								dialogId: validElement.dialogId,
								fields: validMergeElement,
							},
						);
					}
					else
					{
						addItems.push(
							{
								dialogId: validElement.dialogId,
								fields: { ...copilotDefaultElement, ...validElement },
							},
						);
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

			/** @function dialoguesModel/copilotModel/update */
			update: (store, payload) => {
				const existingItem = store.state.collection[payload.dialogId];
				if (!existingItem)
				{
					return false;
				}

				const data = {
					dialogId: payload.dialogId,
					fields: payload.fields,
				};

				store.commit('update', {
					actionName: 'update',
					data,
				});

				return true;
			},

			/**
			 * @function dialoguesModel/copilotModel/updateTitleIsCustom
			 * @param store
			 * @param {{dialogId: DialogId, titleIsCustom: boolean}} payload
			 */
			updateTitleIsCustom: (store, payload) => {
				return store.dispatch('updateTitleFlags', {
					dialogId: payload.dialogId, titleIsCustom: Boolean(payload.titleIsCustom),
				});
			},

			/** @function dialoguesModel/copilotModel/updateTitleFlags */
			updateTitleFlags: (store, payload) => {
				if (!Type.isStringFilled(payload.dialogId))
				{
					return false;
				}
				const existing = store.state.collection[payload.dialogId];
				const flags = {};
				if (Type.isBoolean(payload.titleIsCustom))
				{
					flags.titleIsCustom = payload.titleIsCustom;
				}
				if (Type.isBoolean(payload.titleIsDefault))
				{
					flags.titleIsDefault = payload.titleIsDefault;
				}
				const chats = existing?.chats?.length > 0 ? existing.chats : [{ dialogId: payload.dialogId }];
				store.commit(existing ? 'update' : 'add', {
					actionName: 'updateTitleFlags',
					data: {
						dialogId: payload.dialogId,
						...(Type.isString(payload.confirmedTitle) ? {
							confirmedTitle: payload.confirmedTitle,
							titleIsAutomatic: payload.titleIsAutomatic === true,
						} : {}),
						fields: {
							...(!existing ? copilotDefaultElement : {}),
							dialogId: payload.dialogId,
							chats: chats.map((chat) => ({ ...chat, ...flags })),
						},
					},
				});
				if (Object.keys(flags).length > 0)
				{
					recordLocalTitleMutation(payload.dialogId);
				}

				return true;
			},

			/** @function dialoguesModel/copilotModel/restoreTitleFlags */
			restoreTitleFlags: (store, payload) => {
				const current = store.getters.getByDialogId(payload.dialogId);
				const chat = current?.chats?.find((item) => item.dialogId === payload.dialogId);
				const dialog = store.rootGetters['dialoguesModel/getById'](payload.dialogId);
				if (!chat || dialog?.name !== payload.expectedTitle
					|| chat.titleIsCustom !== true || chat.titleIsDefault !== false
					|| !Type.isBoolean(payload.titleIsCustom) || !Type.isBoolean(payload.titleIsDefault))
				{
					return false;
				}
				store.commit('update', {
					actionName: 'restoreTitleFlags',
					data: {
						dialogId: payload.dialogId,
						fields: { chats: current.chats.map((item) => item.dialogId === payload.dialogId
							? restoreTitleFlags(item, payload) : item) },
					},
				});
				recordLocalTitleMutation(payload.dialogId);

				return true;
			},

			/** @function dialoguesModel/copilotModel/updateRole */
			updateRole: (store, payload) => {
				const existingItem = store.state.collection[payload.dialogId];
				if (!existingItem)
				{
					return false;
				}

				const existingChats = existingItem.chats || [];
				const incomingChats = payload.fields.chats;

				const chatsByDialogId = new Map(existingChats.map((chat) => [chat.dialogId, chat]));
				if (Type.isArrayFilled(incomingChats))
				{
					incomingChats.forEach((incoming) => {
						const existing = chatsByDialogId.get(incoming.dialogId);
						chatsByDialogId.set(incoming.dialogId, { ...existing, ...incoming });
					});
				}

				const mergedChats = [...chatsByDialogId.values()];
				const mergedRoles = { ...existingItem.roles, ...payload.fields.roles };

				store.commit('update', {
					actionName: 'updateRole',
					data: {
						dialogId: payload.dialogId,
						fields: { chats: mergedChats, roles: mergedRoles },
					},
				});

				return true;
			},
			/**
			 * @function dialoguesModel/copilotModel/updateVote
			 * @param store
			 * @param {{dialogId: DialogId, messageId: number, vote: MessageVote, value: boolean}} payload
			 */
			updateVote: (store, payload) => {
				const { dialogId, messageId, vote, value } = payload;
				const existingItem = store.state.collection[dialogId];
				if (!Type.isArrayFilled(existingItem?.messages))
				{
					return false;
				}

				const messageIndex = existingItem.messages.findIndex((message) => message?.id === messageId);
				if (messageIndex === -1)
				{
					logger.warn('copilotModel: updateVote - message not found', dialogId, messageId);
					return false;
				}

				const updatedMessages = clone(existingItem.messages);
				const message = updatedMessages[messageIndex];
				const currentVote = message.vote || {};
				const updatedVote = value === true
					? { like: vote === MessageActionVoteValue.like, dislike: vote === MessageActionVoteValue.dislike }
					: { ...currentVote, [vote]: false };

				const hasActiveVote = Object.values(updatedVote).some((val) => val === true);

				const newVote = hasActiveVote ? updatedVote : null;
				merge(message, { vote: newVote });

				store.commit('setVote', {
					actionName: 'setVote',
					data: {
						dialogId,
						messageId,
						message,
					},
				});

				return true;
			},
		},
		mutations: {
			/**
			 * @param state
			 * @param {MutationPayload<CopilotUpdateData, CopilotUpdateActions>} payload
			 */
			update: (state, payload) => {
				logger.log('copilotModel: update mutation', payload);
				const {
					dialogId,
					fields,
				} = payload.data;

				state.collection[dialogId] = {
					...state.collection[dialogId], ...fields,
					chats: payload.actionName === 'restoreTitleFlags'
						? fields.chats : mergeChats(state.collection[dialogId]?.chats, fields.chats),
				};
			},

			/**
			 * @param state
			 * @param {MutationPayload<CopilotUpdateCollectionData, CopilotUpdateActions>} payload
			 */
			updateCollection: (state, payload) => {
				logger.log('copilotModel: updateCollection mutation', payload);

				payload.data.updateItems.forEach((item) => {
					const {
						dialogId,
						fields,
					} = item;

					state.collection[dialogId] = {
					...state.collection[dialogId], ...fields,
					chats: mergeChats(state.collection[dialogId]?.chats, fields.chats),
				};
				});
			},

			/**
			 * @param state
			 * @param {MutationPayload<CopilotAddData, CopilotAddActions>} payload
			 */
			add: (state, payload) => {
				logger.log('copilotModel: add mutation', payload);

				const {
					dialogId,
					fields,
				} = payload.data;

				state.collection[dialogId] = {
					...fields, chats: mergeChats(state.collection[dialogId]?.chats, fields.chats),
				};
			},

			/**
			 * @param state
			 * @param {MutationPayload<CopilotAddCollectionData, CopilotAddActions>} payload
			 */
			addCollection: (state, payload) => {
				logger.log('copilotModel: addCollection mutation', payload);

				payload.data.addItems.forEach((item) => {
					const {
						dialogId,
						fields,
					} = item;

					state.collection[dialogId] = {
					...fields, chats: mergeChats(state.collection[dialogId]?.chats, fields.chats),
				};
				});
			},
			/**
			 * @param state
			 * @param {MutationPayload<CopilotSetVoteData, CopilotSetVoteActions>} payload
			 */
			setVote: (state, payload) => {
				logger.log('copilotModel: setVote mutation', payload);
				const { dialogId, messageId } = payload.data;

				const messages = [...state.collection[dialogId].messages];
				state.collection[dialogId].messages = messages.map((message) => {
					if (message?.id === messageId)
					{
						return payload.data.message;
					}

					return message;
				});
			},
		},
	};

	module.exports = { copilotModel };
});
