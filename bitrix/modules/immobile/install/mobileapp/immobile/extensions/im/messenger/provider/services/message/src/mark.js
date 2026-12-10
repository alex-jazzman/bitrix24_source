/**
 * @module im/messenger/provider/services/message/mark
 */
jn.define('im/messenger/provider/services/message/mark', (require, exports, module) => {
	const { Type } = require('type');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { RestMethod } = require('im/messenger/const');
	const { runAction } = require('im/messenger/lib/rest');
	const { Logger } = require('im/messenger/lib/logger');
	const { ThreadLocalMarkStore } = require('im/messenger/lib/thread-local-mark');
	const { MessageRest } = require('im/messenger/provider/rest');

	/**
	 * @class MarkService
	 */
	class MarkService
	{
		#unreadQueue = Promise.resolve();

		constructor({ chatId, dialogId, dialogLocator = null })
		{
			this.chatId = chatId;
			this.dialogId = dialogId;
			this.dialogLocator = dialogLocator;
			this.store = serviceLocator.get('core').getStore();
		}

		clearMark()
		{
			const dialog = this.store.getters['dialoguesModel/getByChatId'](this.chatId);
			if (!dialog || dialog.markedId === 0)
			{
				return;
			}

			this.store.dispatch('dialoguesModel/update', {
				dialogId: this.dialogId,
				fields: { markedId: 0 },
			});

			runAction(RestMethod.imV2ChatRead, {
				data: {
					dialogId: this.dialogId,
					onlyRecent: 'Y',
				},
			}).catch((error) => {
				Logger.error('MarkService.clearMark server error:', error);
			});
		}

		async markMessage(messageId)
		{
			const dialog = this.store.getters['dialoguesModel/getByChatId'](this.chatId);
			if (!dialog)
			{
				return;
			}

			const previousMarkedId = dialog.markedId;
			await this.store.dispatch('dialoguesModel/update', {
				dialogId: this.dialogId,
				fields: {
					markedId: messageId,
				},
			});

			await this.store.dispatch('recentModel/update', [
				{
					id: this.dialogId,
					unread: true,
				},
			]);

			runAction(RestMethod.imV2ChatMessageMark, {
				data: { id: messageId },
			}).catch((error) => {
				Logger.error('MarkService.markMessage server error:', error);

				this.store.dispatch('dialoguesModel/update', {
					dialogId: this.dialogId,
					fields: {
						markedId: previousMarkedId,
					},
				});

				this.store.dispatch('recentModel/update', [
					{
						id: this.dialogId,
						unread: previousMarkedId > 0,
					},
				]);
			});
		}

		/**
		 * @desc The read-later gesture of a chat without a recent row (AC-029). `markedId` comes from
		 * the recent row a discussion has none of, so the server keeps its mark nowhere and answers
		 * with a zero: the plate of the feed is drawn from `localMarkedId`, the mark the client keeps
		 * itself (CONTRACT-UNREAD-01). It is written before the server answers, so the plate appears on
		 * the gesture, and taken back if the chat turns out to be refused.
		 * @param {MessageId} messageId
		 * @return {Promise}
		 */
		unreadFromMessage(messageId)
		{
			const operation = this.#unreadQueue.then(() => this.#unreadFromMessage(messageId));
			this.#unreadQueue = operation.catch(() => {});

			return operation;
		}

		async #unreadFromMessage(messageId)
		{
			const readService = this.dialogLocator?.get('chat-service')?.readService;
			const completeReadingPause = readService?.pauseReadingFrom(this.chatId, messageId);
			let marked = false;
			let previousLocalMarkedId = null;
			try
			{
				await readService?.waitForPendingReads();
				await serviceLocator.get('counters-update-system')?.waitForPendingReads(this.chatId);

				previousLocalMarkedId = this.#getLocalMarkedId();
				await this.#setLocalMark(messageId);

				await MessageRest.unread({ messageId });
				marked = true;

				const dialog = this.store.getters['dialoguesModel/getByChatId'](this.chatId);
				if (!dialog)
				{
					return;
				}

				const currentUserId = serviceLocator.get('core').getUserId();
				const changedMessageList = [];
				const messageList = this.store.getters['messagesModel/getByChatId'](this.chatId);
				messageList.filter((message) => Type.isNumber(message.id)).forEach((message) => {
					const unread = message.id >= messageId
						&& message.authorId > 0
						&& message.authorId !== currentUserId
						&& message.params?.IS_DELETED !== 'Y'
					;
					if (message.unread !== unread)
					{
						changedMessageList.push({ id: message.id, unread });
					}
				});

				// the batch commits even an empty result, so nothing to change means no call at all
				if (Type.isArrayFilled(changedMessageList))
				{
					// the writer of the local database recognizes the batch by this action name only
					await this.store.dispatch('messagesModel/updateList', {
						actionName: 'updateList',
						messageList: changedMessageList,
					});
				}

				await this.store.dispatch('dialoguesModel/update', {
					dialogId: this.dialogId,
					fields: { lastReadId: Math.max(messageId - 1, 0) },
				});
				completeReadingPause?.(true);
			}
			finally
			{
				if (!marked && previousLocalMarkedId !== null)
				{
					await this.#takeBackLocalMark(previousLocalMarkedId);
				}
				completeReadingPause?.(marked);
			}
		}

		/**
		 * @private
		 * @desc The plate of the feed outlives the mark itself - it stays for the look at the feed it
		 * belongs to even after the marked reply has been read out. A refused gesture is the one case
		 * where there was no mark at all, so it takes its own plate back.
		 * @param {number} previousLocalMarkedId
		 * @return {Promise}
		 */
		async #takeBackLocalMark(previousLocalMarkedId)
		{
			await this.#setLocalMark(previousLocalMarkedId);
			if (previousLocalMarkedId > 0)
			{
				return;
			}

			await this.dialogLocator?.get('message-renderer')?.removeMarkedSeparator()?.catch((error) => {
				Logger.error('MarkService: the plate of a refused mark stayed in the feed:', error);
			});
		}

		/**
		 * @private
		 * @return {number}
		 */
		#getLocalMarkedId()
		{
			return this.store.getters['dialoguesModel/getByChatId'](this.chatId)?.localMarkedId ?? 0;
		}

		/**
		 * @private
		 * @param {number} markedId
		 * @return {Promise}
		 */
		#setLocalMark(markedId)
		{
			// remembered as well, so a restart of the application finds the mark where the user left it
			ThreadLocalMarkStore.remember(this.dialogId, markedId);

			return this.store.dispatch('dialoguesModel/update', {
				dialogId: this.dialogId,
				fields: { localMarkedId: markedId },
			});
		}
	}

	module.exports = { MarkService };
});
