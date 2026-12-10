/**
 * @module im/messenger/db/model-writer/src/vuex/comment
 */
jn.define('im/messenger/db/model-writer/src/vuex/comment', (require, exports, module) => {
	const { Type } = require('type');

	const { Writer } = require('im/messenger/db/model-writer/vuex/writer');

	class CommentWriter extends Writer
	{
		initRouters()
		{
			super.initRouters();

			this.setRouter = this.setRouter.bind(this);
		}

		subscribeEvents()
		{
			// the deleteComments mutation is left out on purpose: it wipes the whole collection when
			// the chat is closed, so following it would clear the relations of every chat from the base
			this.storeManager
				.on('commentModel/setComments', this.setRouter)
				.on('commentModel/setCommentsWithCounters', this.setRouter)
				.on('commentModel/deleteComment', this.deleteRouter)
			;
		}

		unsubscribeEvents()
		{
			this.storeManager
				.off('commentModel/setComments', this.setRouter)
				.off('commentModel/setCommentsWithCounters', this.setRouter)
				.off('commentModel/deleteComment', this.deleteRouter)
			;
		}

		/**
		 * @param {MutationPayload<CommentsSetCommentsData, CommentsSetCommentsActions>} mutation.payload
		 */
		setRouter(mutation)
		{
			if (this.checkIsValidMutation(mutation) === false)
			{
				return;
			}

			const actionName = mutation?.payload?.actionName;
			const data = mutation?.payload?.data || {};
			// setCommentsFromSync and setFromLocalDatabase are left out: the first one is written by the
			// filler of the base itself, the second one only reads it back. Loader actions are runtime only
			const saveActions = [
				'setComments',
				'setCommentWithCounter',
				'setComment',
				'updateComment',
				'subscribe',
				'unsubscribe',
			];
			if (!saveActions.includes(actionName))
			{
				return;
			}

			const commentList = data.commentList;
			if (!Type.isArrayFilled(commentList))
			{
				return;
			}

			const commentChatIdList = data.commentList.map((commentInfo) => commentInfo.chatId);
			const relationCommentInfoList = this.store.getters['commentModel/getRelationCommentInfoByCommentChatIdList'](commentChatIdList);
			if (!Type.isArrayFilled(relationCommentInfoList))
			{
				return;
			}

			void this.repository.comment.saveFromModel(relationCommentInfoList);
		}

		/**
		 * @param {MutationPayload<CommentsDeleteCommentData, CommentsDeleteCommentActions>} mutation.payload
		 */
		deleteRouter(mutation)
		{
			if (this.checkIsValidMutation(mutation) === false)
			{
				return;
			}

			const commentChatId = mutation?.payload?.data?.commentChatId;
			if (!Type.isNumber(commentChatId) || commentChatId <= 0)
			{
				return;
			}

			void this.repository.comment.deleteByCommentChatId(commentChatId);
		}
	}

	module.exports = {
		CommentWriter,
	};
});
