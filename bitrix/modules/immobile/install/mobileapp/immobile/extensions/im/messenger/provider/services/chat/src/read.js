/**
 * @module im/messenger/provider/services/chat/read
 */
jn.define('im/messenger/provider/services/chat/read', (require, exports, module) => {
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { UuidManager } = require('im/messenger/lib/uuid-manager');
	const { LocalReadMessageAction } = require('im/messenger/lib/counters/update-system/action/read-message/local');
	const { getLogger } = require('im/messenger/lib/logger');
	const { ThreadLocalMarkStore } = require('im/messenger/lib/thread-local-mark');

	const logger = getLogger('read-service--chat');
	const READ_TIMEOUT = 300;

	/**
	 * @class ReadService
	 */
	class ReadService
	{
		#readLimitByChatId = new Map();
		#pausedReadsByChatId = new Map();
		#pendingReads = new Set();

		constructor()
		{
			/**
			 * @private
			 * @type{MessengerCoreStore}
			 */
			this.store = serviceLocator.get('core').getStore();

			/**
			 * @private
			 * @type {Record<number, Set<number>>}
			 */
			this.messagesToRead = {};
		}

		/**
		 * @param {number} chatId
		 * @param {string} messageId
		 */
		readMessage(chatId, messageId)
		{
			const pausedMessageIds = this.#pausedReadsByChatId.get(chatId);
			if (pausedMessageIds)
			{
				pausedMessageIds.add(Number(messageId));

				return;
			}

			if (Number(messageId) >= (this.#readLimitByChatId.get(chatId) ?? Infinity))
			{
				return;
			}

			if (!this.messagesToRead[chatId])
			{
				this.messagesToRead[chatId] = new Set();
			}
			this.messagesToRead[chatId].add(Number(messageId));

			clearTimeout(this.readTimeout);
			this.readTimeout = setTimeout(() => {
				Object.entries(this.messagesToRead).forEach(([queueChatId, messageIds]) => {
					// eslint-disable-next-line no-param-reassign
					queueChatId = Number(queueChatId);
					logger.warn('ReadService: readMessages', messageIds);
					if (messageIds.size === 0)
					{
						return;
					}

					const copiedMessageIds = [...messageIds];
					delete this.messagesToRead[queueChatId];
					const dialogModel = this.#getDialog(queueChatId);
					const unreadMessageList = this.#getUnreadMessageIdList(copiedMessageIds);

					const counterUpdate = serviceLocator.get('counters-update-system').dispatch(new LocalReadMessageAction({
						chatId: queueChatId,
						messageIdList: copiedMessageIds,
						lastReadId: dialogModel.lastReadId,
						unreadMessages: unreadMessageList,
						actionUuid: UuidManager.getInstance().getActionUuid(),
						lastMessageId: dialogModel.lastMessageId,
					}));
					const reading = Promise.all([
						counterUpdate,
						this.#markedMessagesAsRead(queueChatId, copiedMessageIds),
					]).catch((error) => {
						logger.error('ReadService.readMessage:', error);
					});
					this.#pendingReads.add(reading);
					void reading.finally(() => this.#pendingReads.delete(reading));
				});
			}, READ_TIMEOUT);
		}

		/**
		 * @param {number} chatId
		 * @param {number} messageId
		 * @return {(marked: boolean) => void}
		 */
		pauseReadingFrom(chatId, messageId)
		{
			const previousLimit = this.#readLimitByChatId.get(chatId);
			const pausedMessageIds = new Set(this.messagesToRead[chatId] ?? []);
			this.#pausedReadsByChatId.set(chatId, pausedMessageIds);
			delete this.messagesToRead[chatId];

			return (marked = false) => {
				if (this.#pausedReadsByChatId.get(chatId) !== pausedMessageIds)
				{
					return;
				}
				this.#pausedReadsByChatId.delete(chatId);

				if (marked)
				{
					this.#readLimitByChatId.set(chatId, messageId);
				}
				else if (previousLimit === undefined)
				{
					this.#readLimitByChatId.delete(chatId);
				}
				else
				{
					this.#readLimitByChatId.set(chatId, previousLimit);
				}

				if (!this.#getDialog(chatId))
				{
					return;
				}

				pausedMessageIds.forEach((id) => this.readMessage(chatId, id));
			};
		}

		/**
		 * @desc Drops the limit a mark left behind. The limit holds the automatic reading that the
		 * redraw of the mark itself starts, so it belongs to that one look at the feed and to nothing
		 * beyond it: a reader who left the marked replies and came back to them reads them as any
		 * other unread. Without this the mark of a thread outlives its own screen and no later
		 * reading takes the counter down (task 256909), while the pause of the mark itself, which
		 * task 256827 rests on, is untouched.
		 * @param {number} chatId
		 */
		resumeReading(chatId)
		{
			this.#readLimitByChatId.delete(chatId);
		}

		waitForPendingReads()
		{
			return Promise.all(this.#pendingReads);
		}

		/**
		 * @param {number} chatId
		 * @param {Array<number>} messageIds
		 * @returns {Promise<any>}
		 */
		#markedMessagesAsRead(chatId, messageIds)
		{
			const maxMessageId = Math.max(...messageIds);
			const dialog = this.store.getters['dialoguesModel/getByChatId'](chatId);
			const fields = {};
			if (maxMessageId > dialog.lastReadId)
			{
				fields.lastId = maxMessageId;
			}

			// the local mark stands for the unread the server created for it, so it ends where that
			// unread does - on the marked message being read out (CONTRACT-UNREAD-01)
			if (dialog.localMarkedId > 0 && maxMessageId >= dialog.localMarkedId)
			{
				fields.localMarkedId = 0;
				ThreadLocalMarkStore.forget(dialog.dialogId);
			}

			if (Object.keys(fields).length > 0)
			{
				this.store.dispatch('dialoguesModel/update', {
					dialogId: dialog.dialogId,
					fields,
				});
			}

			return this.store.dispatch('messagesModel/readMessages', {
				chatId,
				messageIds,
			});
		}

		/**
		 * @param {number} chatId
		 * @returns {?DialoguesModelState}
		 */
		#getDialog(chatId)
		{
			return  this.store.getters['dialoguesModel/getByChatId'](chatId);
		}

		/**
		 * @param {Array<number>} messageIdList
		 * @return {Array<number>}
		 */
		#getUnreadMessageIdList(messageIdList)
		{
			return this.store.getters['messagesModel/getListByIds'](messageIdList)
				.filter((message) => message.unread === true)
				.map((message) => message.id)
			;
		}
	}

	module.exports = {
		ReadService,
	};
});
