/*
eslint-disable consistent-return
 */
/**
 * @module im/messenger/db/model-writer/vuex/personal-pin-message
 */
jn.define('im/messenger/db/model-writer/vuex/personal-pin-message', (require, exports, module) => {
	const { Type } = require('type');
	const { DialogHelper } = require('im/messenger/lib/helper');
	const { Writer } = require('im/messenger/db/model-writer/vuex/writer');

	/**
	 * @class PersonalPinMessageWriter
	 * @desc Mirror of PinMessageWriter on the personal sub-model: the same action names carry the same
	 * meaning, and the rows go to the personal tables only.
	 */
	class PersonalPinMessageWriter extends Writer
	{
		subscribeEvents()
		{
			this.storeManager
				.on('messagesModel/personalPinModel/setChatCollection', this.addRouter)
				.on('messagesModel/personalPinModel/add', this.addRouter)
				.on('messagesModel/personalPinModel/addInOrder', this.addRouter)
				.on('messagesModel/personalPinModel/updatePin', this.addRouter)
				.on('messagesModel/personalPinModel/updateMessages', this.updateRouter)
				.on('messagesModel/personalPinModel/deleteByIdList', this.deleteRouter)
				.on('messagesModel/personalPinModel/delete', this.deleteRouter)
				.on('messagesModel/personalPinModel/deleteMessagesByIdList', this.deleteRouter)
			;
		}

		unsubscribeEvents()
		{
			this.storeManager
				.off('messagesModel/personalPinModel/setChatCollection', this.addRouter)
				.off('messagesModel/personalPinModel/add', this.addRouter)
				.off('messagesModel/personalPinModel/addInOrder', this.addRouter)
				.off('messagesModel/personalPinModel/updatePin', this.addRouter)
				.off('messagesModel/personalPinModel/updateMessages', this.updateRouter)
				.off('messagesModel/personalPinModel/deleteByIdList', this.deleteRouter)
				.off('messagesModel/personalPinModel/delete', this.deleteRouter)
				.off('messagesModel/personalPinModel/deleteMessagesByIdList', this.deleteRouter)
			;
		}

		/**
		 * @param {MutationPayload<
		 * PersonalPinSetChatCollectionData | PersonalPinUpdatePinData | PersonalPinAddData,
		 * PersonalPinSetChatCollectionActions | PersonalPinUpdatePinActions | PersonalPinAddActions
		 * >} mutation.payload
		 * @return {void}
		 */
		addRouter(mutation)
		{
			if (!this.checkIsValidMutation(mutation))
			{
				return;
			}

			const { payload } = mutation;
			switch (payload.actionName)
			{
				case 'setChatCollection': {
					return this.addPinList(payload.data);
				}

				case 'set': {
					return this.addPin(payload.data);
				}

				case 'add': {
					return this.addPin(payload.data);
				}

				default: { /* empty */ }
			}
		}

		/**
		 * @param {MutationPayload<PersonalPinUpdateMessagesData, PersonalPinUpdateMessagesActions>} mutation.payload
		 */
		updateRouter(mutation)
		{
			if (!this.checkIsValidMutation(mutation))
			{
				return;
			}

			const { payload } = mutation;

			this.updateMessages(payload.data);
		}

		/**
		 * @param {MutationPayload<
		 * PersonalPinDeleteData | PersonalPinDeleteMessagesByIdListData | PersonalPinDeleteByIdListData,
		 * PersonalPinDeleteActions | PersonalPinDeleteMessagesByIdListActions | PersonalPinDeleteByIdListActions
		 * >} mutation.payload
		 */
		deleteRouter(mutation)
		{
			if (!this.checkIsValidMutation(mutation))
			{
				return;
			}

			const { payload } = mutation;

			switch (payload.actionName)
			{
				case 'delete': {
					return this.deletePin(payload.data);
				}

				case 'deleteMessagesByIdList': {
					return this.deleteMessageList(payload.data);
				}

				case 'deleteByIdList': {
					return this.deletePinList(payload.data);
				}

				default: { /* empty */ }
			}
		}

		/**
		 * @param {PersonalPinSetChatCollectionData} pinData
		 * @return {void}
		 */
		addPinList(pinData)
		{
			const dialogHelper = DialogHelper.createByChatId(pinData.chatId);
			if (!dialogHelper?.isLocalStorageSupported)
			{
				return;
			}

			// an emptied set of a chat is an answer of the server and not an absence of one: without
			// the rows going away the next opening of the chat raises them from the base again
			if (!Type.isArrayFilled(pinData.pins))
			{
				this.repository.personalPinMessage.deleteByChatId(pinData.chatId);

				return;
			}

			// a filled set is an answer of the same kind: a mark taken off elsewhere is simply absent
			// from it, and a save on top would leave its row on the disk to be raised offline again.
			// Rows are taken off by a set that covered the whole chat alone - beyond a truncated one
			// the records are unknown, not gone - so an unsaid completeness keeps the plain save.
			const isWholeChatSet = pinData.hasNextPage === false;
			if (!isWholeChatSet)
			{
				this.repository.personalPinMessage.saveFromModel(pinData.pins, pinData.messages);

				return;
			}

			this.repository.personalPinMessage.replaceChatSet(pinData.chatId, pinData.pins, pinData.messages);
		}

		/**
		 * @param {PersonalPinUpdatePinData | PersonalPinAddData} pinData
		 * @return {void}
		 */
		addPin(pinData)
		{
			const pinModel = this.store
				.getters['messagesModel/personalPinModel/getPin'](pinData.chatId, pinData.pin.messageId);

			if (!Type.isNumber(pinModel?.id))
			{
				return;
			}

			const dialogHelper = DialogHelper.createByChatId(pinData.chatId);
			if (!dialogHelper?.isLocalStorageSupported)
			{
				return;
			}

			this.repository.personalPinMessage.saveFromModel([pinModel], [pinModel.message]);
		}

		/**
		 * The update list is not tied to one chat: it is collected from every message that actually
		 * changed. Local storage is a property of the chat, so the flag is asked for the chat of
		 * each message and only the copies of the supported chats are written.
		 *
		 * @param {PersonalPinUpdateMessagesData} updateMessageData
		 */
		updateMessages(updateMessageData)
		{
			const messageList = this.filterMessagesOfSupportedChats(updateMessageData.messageList);
			if (!Type.isArrayFilled(messageList))
			{
				return false;
			}

			return this.repository.personalPinMessage.updateMessages(messageList);
		}

		/**
		 * @param {Array<{id: number, fields: object}>} [messageList]
		 * @return {Array<{id: number, fields: object}>}
		 */
		filterMessagesOfSupportedChats(messageList)
		{
			const supportByChatId = new Map();

			return (messageList ?? []).filter((message) => {
				const chatId = this.getChatIdByMessageId(message.id);
				if (!Type.isNumber(chatId))
				{
					return false;
				}

				if (!supportByChatId.has(chatId))
				{
					supportByChatId.set(
						chatId,
						Boolean(DialogHelper.createByChatId(chatId)?.isLocalStorageSupported),
					);
				}

				return supportByChatId.get(chatId);
			});
		}

		/**
		 * @param {PersonalPinDeleteData} deletePinData
		 */
		deletePin(deletePinData)
		{
			this.repository.personalPinMessage.deleteByMessageIdList([deletePinData.messageId]);
		}

		/**
		 * @param {PersonalPinDeleteByIdListData} deletePinListData
		 */
		deletePinList(deletePinListData)
		{
			this.repository.personalPinMessage.deletePinsByIdList(deletePinListData.idList);
		}

		/**
		 * @param {PersonalPinDeleteMessagesByIdListData} deleteMessageListData
		 */
		deleteMessageList(deleteMessageListData)
		{
			this.repository.personalPinMessage.deleteByMessageIdList(deleteMessageListData.idList);
		}

		/**
		 * Unlike the shared set, the personal one commits the update list as it came, without a chatId
		 * of its own, so the chat is resolved by the message.
		 *
		 * @param {number} messageId
		 * @return {number|undefined}
		 */
		getChatIdByMessageId(messageId)
		{
			return this.store.getters['messagesModel/getById'](messageId)?.chatId;
		}
	}

	module.exports = { PersonalPinMessageWriter };
});
