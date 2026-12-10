/**
 * @module im/messenger/provider/services/message/service
 */
jn.define('im/messenger/provider/services/message/service', (require, exports, module) => {
	const { LoadService } = require('im/messenger/provider/services/message/load');
	const { ReactionService } = require('im/messenger/provider/services/message/reaction');
	const { StatusService } = require('im/messenger/provider/services/message/status');
	const { ActionService } = require('im/messenger/provider/services/message/action');
	const { RichService } = require('im/messenger/provider/services/message/rich');
	const { PinService } = require('im/messenger/provider/services/message/pin');
	const { PersonalPinService } = require('im/messenger/provider/services/message/personal-pin');

	/**
	 * @class MessageService
	 */
	class MessageService
	{
		constructor({ store, chatId, dialogId })
		{
			/** @type {MessengerCoreStore} */
			this.store = store;
			this.chatId = chatId;
			this.dialogId = dialogId;
			/** @type {LoadService} */
			this.loadService = null;
			/** @type {ReactionService} */
			this.reactionService = null;

			this.initServices();
		}

		static getMessageRequestLimit()
		{
			return LoadService.getMessageRequestLimit();
		}

		loadUnread()
		{
			return this.loadService.loadUnread();
		}

		loadHistory()
		{
			return this.loadService.loadHistory();
		}

		/**
		 * @param {number} messageId
		 * @return {Promise<{result: MessageRepositoryContext, isCompleteContext: boolean}>}
		 */
		loadLocalStorageContext(messageId)
		{
			return this.loadService.loadLocalStorageContext(messageId);
		}

		async loadLocalStorageContextWithPush(messageId)
		{
			return this.loadService.loadLocalStorageContextWithPush(messageId);
		}

		/**
		 * @description Enables flags that the current dialog has pages up and down
		 * @return {Promise<*>}
		 */
		enablePageNavigation()
		{
			return this.loadService.updatePageNavigationFields({
				hasPrevPage: true,
				hasNextPage: true,
			});
		}

		updateModelByLocalStorageContextResult(messageId)
		{
			return this.loadService.updateModelByLocalStorageContextResult(messageId);
		}

		loadContextAndRead(messageId)
		{
			return this.loadService.loadContextAndRead(messageId);
		}

		loadContextFromServer(messageId)
		{
			return this.loadService.loadContextFromServer(messageId);
		}

		abortLoadingContextFromServer()
		{
			Object.values(this.loadService.abortAction).forEach((abort) => abort?.());
		}

		/**
		 * @param commentChatId
		 * @return {Promise<{result: object, contextMessageId: number}>}
		 */
		loadContextByCommentChatId(commentChatId)
		{
			return this.loadService.loadContextByCommentChatId(commentChatId);
		}

		loadFirstPage()
		{
			return this.loadService.loadFirstPage();
		}

		updateModelByContextResult(result)
		{
			return this.loadService.updateModelByContextResult(result);
		}

		hasPreparedUnreadMessages()
		{
			return this.loadService.hasPreparedUnreadMessages();
		}

		hasPreparedHistoryMessages()
		{
			return this.loadService.hasPreparedHistoryMessages();
		}

		drawPreparedHistoryMessages()
		{
			return this.loadService.drawPreparedHistoryMessages();
		}

		drawPreparedUnreadMessages()
		{
			return this.loadService.drawPreparedUnreadMessages();
		}

		addReaction(reactionId, messageId)
		{
			return this.reactionService.add(reactionId, messageId);
		}

		removeReaction(reactionId, messageId)
		{
			return this.reactionService.remove(reactionId, messageId);
		}

		/**
		* @param {string} reactionId
		* @param {number} messageId
		* @param {object} options
		* @param {boolean} options.shouldAnimated
		* @param {boolean} options.isUpdateUi
		*/
		setReaction(reactionId, messageId, options)
		{
			return this.reactionService.set(reactionId, messageId, options);
		}

		deleteRichLink(messageId, attachId)
		{
			return this.richService.deleteRichLink(messageId, attachId);
		}

		/**
		 * @param {MessageId} messageId
		 * @param {string} text
		 * @param {DialogId} dialogId
		 * @return {Promise<MessageUpdateTextResult>}
		 */
		updateText(messageId, text, dialogId)
		{
			return this.actionService.updateText(messageId, text, dialogId);
		}

		delete(message, dialogId)
		{
			return this.actionService.delete(message, dialogId);
		}

		deleteByIdList(listId, dialogId)
		{
			return this.actionService.deleteByIdList(listId, dialogId);
		}

		openUsersReadMessageList(messageId)
		{
			this.statusService.openUsersReadMessageList(messageId);
		}

		createUsersReadCache()
		{
			this.statusService.createCache();
		}

		/**
		 * @param {number} messageId
		 * @return {Promise<boolean>}
		 * @throws {Array<RunActionError>} the server refusal, the caller presents it
		 */
		pinMessage(messageId)
		{
			return this.pinService.pinMessage(messageId);
		}

		/**
		 * @param {messageId} messageId
		 * @return {Promise<boolean>}
		 * @throws {Array<RunActionError>} the server refusal, the caller presents it
		 */
		unpinMessage(messageId)
		{
			return this.pinService.unpinMessage(messageId);
		}

		/**
		 * @param {number} messageId
		 * @return {Promise<boolean>}
		 * @throws {Array<RunActionError>} the server refusal, the caller presents it
		 */
		pinMessagePersonally(messageId)
		{
			return this.personalPinService.pinMessage(messageId);
		}

		/**
		 * @param {number} messageId
		 * @return {Promise<boolean>}
		 * @throws {Array<RunActionError>} the server refusal, the caller presents it
		 */
		unpinMessagePersonally(messageId)
		{
			return this.personalPinService.unpinMessage(messageId);
		}

		/**
		 * @private
		 */
		initServices()
		{
			this.loadService = new LoadService({
				chatId: this.chatId,
				dialogId: this.dialogId,
			});

			this.reactionService = new ReactionService({
				chatId: this.chatId,
			});

			this.statusService = new StatusService({
				store: this.store,
				chatId: this.chatId,
			});

			this.pinService = new PinService({
				chatId: this.chatId,
			});

			this.personalPinService = new PersonalPinService({
				chatId: this.chatId,
			});

			this.richService = new RichService();

			this.actionService = new ActionService();
		}
	}

	module.exports = {
		MessageService,
	};
});
