/**
 * @module im/messenger/provider/services/chat/comments
 */
jn.define('im/messenger/provider/services/chat/comments', (require, exports, module) => {
	const { RestMethod, DialogType } = require('im/messenger/const');
	const { runAction } = require('im/messenger/lib/rest');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');

	const logger = getLoggerWithContext('dialog--chat-service', 'CommentsService');

	/**
	 * readAll clears the discussions of a parent and nothing else - the backend reads its comment
	 * children only. A channel fathers no other kind of child, so its behaviour does not change;
	 * a project also fathers nested task chats and channels, whose unread must survive.
	 */
	const COMMENT_SCOPE = Object.freeze([DialogType.comment]);

	/**
	 * A caller that clears its own numbers has to tell a refusal from an answer that read nothing:
	 * the action is offered by the unread of the loaded rows, while the service leaves without
	 * asking the server when the counters of the children hold nothing at all.
	 */
	const ReadAllCommentsResult = Object.freeze({
		read: 'read',
		nothingToRead: 'nothingToRead',
		failed: 'failed',
	});

	/**
	 * @class CommentsService
	 */
	class CommentsService
	{
		constructor()
		{
			/** @type {MessengerCoreStore} */
			this.store = serviceLocator.get('core').getStore();
		}

		/**
		 * @param {DialogId} dialogId
		 * @param {?string} [source] - a CommentSubscriptionSource value, the surface the gesture came
		 *        from; see #withSource
		 */
		subscribe(dialogId, source = null)
		{
			const dialog = this.#getLoadedDialog(dialogId, 'subscribe');
			if (dialog)
			{
				this.store.dispatch('commentModel/subscribe', { messageId: dialog.parentMessageId });
			}

			return runAction(RestMethod.imV2ChatCommentSubscribe, {
				data: this.#withSource({ dialogId }, source),
			}).catch((error) => {
				// eslint-disable-next-line no-console
				logger.error('subscribe error', error);
			});
		}

		/**
		 * The model moves before the server answers, so a refusal has to be taken back here: the
		 * flag would otherwise outlive it and survive a restart. The error itself is not swallowed -
		 * the caller shows the refusal and keeps its confirmation for the success.
		 *
		 * @param {MessageId} postId
		 * @param {?string} [source] - a CommentSubscriptionSource value; see #withSource
		 * @return {Promise} rejects with the error of the server
		 */
		subscribeByPostId(postId, source = null)
		{
			this.store.dispatch('commentModel/subscribe', { messageId: postId });

			return runAction(RestMethod.imV2ChatCommentSubscribe, {
				data: this.#withSource({
					postId,
					createIfNotExists: 'Y',
					autoJoin: 'Y',
				}, source),
			}).catch((error) => {
				// eslint-disable-next-line no-console
				logger.error('subscribeByPostId error', error);
				this.store.dispatch('commentModel/unsubscribe', { messageId: postId });

				throw error;
			});
		}

		/**
		 * @param {DialogId} dialogId
		 * @param {?string} [source] - a CommentSubscriptionSource value; see #withSource
		 */
		unsubscribe(dialogId, source = null)
		{
			const dialog = this.#getLoadedDialog(dialogId, 'unsubscribe');
			if (dialog)
			{
				this.store.dispatch('commentModel/unsubscribe', { messageId: dialog.parentMessageId });
			}

			return runAction(RestMethod.imV2ChatCommentUnsubscribe, {
				data: this.#withSource({ dialogId }, source),
			}).catch((error) => {
				// eslint-disable-next-line no-console
				logger.error('unsubscribe error', error);
			});
		}

		/**
		 * @param {MessageId} postId
		 * @param {?string} [source] - a CommentSubscriptionSource value; see #withSource
		 */
		unsubscribeByPostId(postId, source = null)
		{
			this.store.dispatch('commentModel/unsubscribe', { messageId: postId });

			return runAction(RestMethod.imV2ChatCommentUnsubscribe, {
				data: this.#withSource({
					postId,
					createIfNotExists: 'Y',
					autoJoin: 'Y',
				}, source),
			}).catch((error) => {
				// eslint-disable-next-line no-console
				logger.error('unsubscribeByPostId error', error);
			});
		}

		/**
		 * The answer names the outcome and not only that the call is over: the method leaves without
		 * asking anything when the dialog is not loaded or the children hold no unread, and the
		 * request of its own may fail. A caller that clears its own numbers tells the three apart.
		 *
		 * @param {DialogId} dialogId
		 * @return {Promise<ReadAllCommentsResult[keyof ReadAllCommentsResult]>}
		 */
		readChannelComments(dialogId)
		{
			const dialog = this.#getLoadedDialog(dialogId, 'readChannelComments');
			if (!dialog)
			{
				return Promise.resolve(ReadAllCommentsResult.failed);
			}

			if (!this.#hasCommentsCounters(dialog.chatId))
			{
				return Promise.resolve(ReadAllCommentsResult.nothingToRead);
			}

			return runAction(RestMethod.imV2ChatCommentReadAll, {
				data: { dialogId },
			})
				.then(async () => {
					// The children are already at zero in the model, so a second pass over the active
					// ones would find nobody: exactly what was cleared in memory is written to the base.
					const clearedChatIds = await this.#readChannelCommentsLocal(dialog.chatId);

					await serviceLocator.get('counters-update-system')
						.persistReadByRecentSection(clearedChatIds);

					return ReadAllCommentsResult.read;
				}).catch((error) => {
					logger.error('readChannelComments error', error);

					return ReadAllCommentsResult.failed;
				});
		}

		/**
		 * Called after the answer, not before it: the counters live in the model only and are not
		 * written back on a refusal, so a clear ahead of time would put out the badge of the chat
		 * and leave the unread of the rows in place until the connection returns - and bring the
		 * already cleared numbers back on the next start.
		 *
		 * @param {number} chatId
		 * @return {Promise<Array<number>>} chatIds whose counters were really cleared in the model
		 */
		async #readChannelCommentsLocal(chatId)
		{
			let clearedChatIds = [];

			try
			{
				clearedChatIds = await serviceLocator.get('counters-update-system')
					.readChildrenInVuex(chatId, COMMENT_SCOPE);
			}
			catch (error)
			{
				logger.error('readChannelCommentsLocal error', error);
			}

			const currentChannelCounter = this.store.getters['commentModel/getChannelCounters'](chatId);
			if (currentChannelCounter === 0)
			{
				return clearedChatIds;
			}

			try
			{
				await this.store.dispatch('commentModel/deleteChannelCounters', { channelId: chatId });

				serviceLocator.get('tab-counters').updateDelayed();
			}
			catch (error)
			{
				logger.error('readChannelCommentsLocal old Messenger error', error);
			}

			return clearedChatIds;
		}

		/**
		 * The surface the subscription was asked from is known to the client alone - the server sees
		 * the request and not the button behind it - and the label of follow_comments /
		 * unfollow_comments is built out of it there. A caller that names no surface sends no
		 * parameter at all, and its event is reported the way it was before threads existed.
		 *
		 * @param {object} data
		 * @param {?string} source - a CommentSubscriptionSource value
		 * @return {object}
		 */
		#withSource(data, source)
		{
			return source ? { ...data, source } : data;
		}

		/**
		 * A discussion is entered from the plate of a chat that may not have been opened in this
		 * session, so the dialog is not always in the model: dereferencing it blindly turns a cold
		 * path into a crash.
		 *
		 * @param {DialogId} dialogId
		 * @param {string} context - caller name for logging
		 * @return {DialoguesModelState|undefined}
		 */
		#getLoadedDialog(dialogId, context)
		{
			const dialog = this.store.getters['dialoguesModel/getById'](dialogId);
			if (!dialog)
			{
				logger.warn(`CommentsService.${context}: dialog is not loaded`, dialogId);
			}

			return dialog;
		}

		#hasCommentsCounters(channelChatId)
		{
			const commentCounters = this.store.getters['counterModel/getNumberChildCounters'](channelChatId);

			return commentCounters > 0;
		}
	}

	module.exports = { CommentsService, ReadAllCommentsResult };
});
